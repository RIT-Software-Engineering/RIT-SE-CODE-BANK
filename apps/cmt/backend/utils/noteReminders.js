import { PrismaClient } from '../prisma/generated/client/index.js';
import courseNow, { campusInstant } from './courseClock.js';
import { addNotification, courseLabel, deleteNotification, updateNotification, validateSendDate } from './notifier.js';

const prisma = new PrismaClient();

const DUE_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

function isRealDateTime(dueAt) {
    const [day, time] = dueAt.split('T');
    const [hour, minute] = time.split(':').map(Number);
    if (hour > 23 || minute > 59) return false;

    const parsed = new Date(`${day}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === day;
}

export function dueToInstant(dueAt) {
    const [day, time] = dueAt.split('T');
    const [hour, minute] = time.split(':').map(Number);
    return new Date(campusInstant(day, hour).getTime() + minute * 60_000);
}

export function validateDueAt(dueAt, existingDueAt = null) {
    if (dueAt == null) return null;
    if (typeof dueAt !== 'string' || !DUE_DATE_PATTERN.test(dueAt) || !isRealDateTime(dueAt)) {
        return 'Invalid due date format';
    }
    if (dueAt !== existingDueAt && dueToInstant(dueAt) < courseNow()) return 'Due date cannot be in the past';
    return null;
}

function findRow(courseId, noteId) {
    return prisma.notification.findFirst({
        where: {courseId, event: 'note_reminder', context: {path: '$.noteId', equals: noteId}},
        orderBy: {id: 'desc'},
    });
}

export function buildReminderContext(course, note, whenToSend){
    const courseName = courseLabel(course);
    const oneLine = note.text.replace(/\s+/g, ' ').trim();
    const chars = Array.from(oneLine);
    const preview = chars.length > 20 ? chars.slice(0, 20).join('').trimEnd() + "..." : oneLine;

    return {
        subject: `${courseName}: Reminder - ${preview}`,
        courseName,
        noteId: note.id,
        noteText: note.text,
        dueLabel: whenToSend.toLocaleString('en-US', {
            timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
        }) + ' ET',
    };
}

export async function approveReminder(course, user, note) {
    if (!note.dueAt) return {error: 'Only reminders can be emailed.'};

    const check = validateSendDate(dueToInstant(note.dueAt));
    if (check.error) return {error: check.error};

    const existing = await findRow(course.id, note.id);
    if (existing && ['SCHEDULED', 'PROCESSING', 'SENT'].includes(existing.status)) {
        return {error: 'This reminder is already approved.'};
    }

    const professor = await prisma.professor.findUnique({ where: { id: user.uid } });
    if (!professor?.email) return {error: 'There is no email address on file for you.'};

    const context = buildReminderContext(course, note, check.whenToSend);

    await addNotification(course.id, {
        event: 'note_reminder',
        triggerId: null,
        context: context,
        recipients: [{email: professor.email, uid: user.uid, role: 'professor'}],
        sendAt: check.whenToSend,
    });
    return {ok: true};
}

export async function cancelReminder(courseId, noteId) {
    const row = await findRow(courseId, noteId);
    return row ? await deleteNotification(row.id) : false;
}

export async function updateReminder(course, note){
    const reminder = await findRow(course.id, note.id);
    if (!reminder || (reminder.status !== 'SCHEDULED' && reminder.status !== 'FAILED')) return;

    if (!note.dueAt){
        await deleteNotification(reminder.id);
        return;
    }

    const whenToSend = dueToInstant(note.dueAt);
    await updateNotification(reminder.id, {
        context: buildReminderContext(course, note, whenToSend),
        sendAt: whenToSend,
    })
}

export async function reminderStatuses(courseId) {
    const rows = await prisma.notification.findMany({
        where: {courseId, event: 'note_reminder'},
        orderBy: {id: 'asc'},
        select: {status: true, context: true},
    });
    const statuses = {};
    for (const row of rows){
        statuses[row.context?.noteId] = row.status;
    }
    return statuses;
}
