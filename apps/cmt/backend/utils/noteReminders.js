import { PrismaClient } from '../prisma/generated/client/index.js';
import { campusInstant } from './courseClock.js';
import { addNotification, courseLabel, deleteNotification, validateSendDate } from './notifier.js';

const prisma = new PrismaClient();

export function dueToInstant(dueAt) {
    const [day, time] = dueAt.split('T');
    const [hour, minute] = time.split(':').map(Number);
    return new Date(campusInstant(day, hour).getTime() + minute * 60_000);
}

function findRow(courseId, noteId) {
    return prisma.notification.findFirst({
        where: {courseId, event: 'note_reminder', context: {path: '$.noteId', equals: noteId}},
        orderBy: {id: 'desc'},
    });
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

    const courseName = courseLabel(course);
    const oneLine = note.text.replace(/\s+/g, ' ').trim();
    const chars = Array.from(oneLine);
    const preview = chars.length > 20 ? chars.slice(0, 20).join('').trimEnd() + "..." : oneLine;

    await addNotification(course.id, {
        event: 'note_reminder',
        triggerId: null,
        context: {
            subject: `${courseName}: Reminder - ${preview}`,
            courseName,
            noteId: note.id,
            noteText: note.text,
            dueLabel: check.whenToSend.toLocaleString('en-US', {
                timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
            }) + ' ET',
        },
        recipients: [{email: professor.email, uid: user.uid}],
        sendAt: check.whenToSend,
    });
    return {ok: true};
}

export async function cancelReminder(courseId, noteId) {
    const row = await findRow(courseId, noteId);
    return row ? await deleteNotification(row.id) : false;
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
