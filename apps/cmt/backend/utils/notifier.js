import {dispatchTemplated} from './notifications.js'
import {PrismaClient} from '../prisma/generated/client/index.js'
import {workflowsFetch} from '../../shared-utilities/cmtFetch.js';
import courseNow from './courseClock.js';
import { actionCodeForEvent, eventsForCode, getActionState, isStarted } from './courseExecution.js';
import { withCta } from './notificationLinks.js';
import { toPlainText } from './plainText.js';
import { noticeFor } from './inAppNotices.js';

const prisma = new PrismaClient();
const SEND_BEFORE_START = ['note_reminder'];

export function sendIf(started, event){
    return started || SEND_BEFORE_START.includes(event);
}

/**
 * Creates a new notification field in the database
 * 
 * @param {*} courseId 
 * @param {*} details - the information surrounding the notification
 */
export async function addNotification(courseId, details){
    return await prisma.notification.create({
        data: {
            courseId: parseInt(courseId),
            event: details.event,
            triggerId: details.triggerId,
            context: details.context, // shape depends on template. maybe have a check in the future to ensure it matches the expected format
            note: details.note,
            recipients: details.recipients,
            sendAt: details.sendAt,
            status: details.status
        }
    })
}

/**
 * Updates an existing notification
 * 
 * @param {*} id - notification id
 * @param {*} changed_details - the updated information for the notification
 */
export async function updateNotification(id, changed_details){
    await prisma.notification.updateMany({
        where: {id, status: {in: ['SCHEDULED', 'FAILED']}},
        data: {
            context: changed_details.context,
            note: changed_details.note,
            recipients: changed_details.recipients,
            sendAt: changed_details.sendAt
        }
    })
}

/**
 * Sets a notification to cancelled
 * 
 * @param {*} id 
 */
export async function deleteNotification(id){
    const row = await prisma.notification.findUnique({
        where: {id}, select: {courseId:true, event:true}
    })

    const result = await prisma.notification.updateMany({
        where: {id, status: {in: ['SCHEDULED', 'FAILED']}},
        data: {status: 'CANCELLED'}
    })

    if (!row) return;
    const course = await prisma.course.findUnique({
        where: {id: row.courseId}
    })

    try{
        await syncActionState(course, actionCodeForEvent[row.event]);
    } catch (error){
        console.error('Failed to update action:', error.message, error.cause);
    }

    return result.count === 1;
}

// Returns the students enrolled in a course
export async function getNotifRecipients(courseId){
    const students = await prisma.tBEnrollment.findMany({
        where: {courseId: Number(courseId)},
        select: {email: true, studentProfile: {select: {email: true}}},
        orderBy: {id: 'asc'}
    });

    const seen = new Set();
    const recipients = [];
    for (const row of students){
        const email = (row.studentProfile?.email ?? row.email)?.trim().toLowerCase();
        if (!email || seen.has(email)) continue;
        seen.add(email);
        recipients.push({email, uid: email.split('@')[0], role: 'student'});
    }
    return recipients;
}

// Returns the reminder date for a given holiday. Currently hardcoded to be 7 days before the holiday.
export function getReminderDate(holiday){
    const reminder_date = new Date(holiday.date.getTime());
    // TODO: update this to a more acceptable reminder date or accommodate professor preference
    reminder_date.setDate(reminder_date.getDate() - 7); 
    return reminder_date;
}

// Schedules holiday reminders for a given course.
export async function scheduleHolidayReminders(course){
    const courseName = courseLabel(course);
    for (const holiday of course.holidays){
        const exists = await prisma.notification.findFirst({
            where: {courseId: course.id, triggerId: holiday.id, event: 'holiday'}
        })
        if (exists) continue;

        await addNotification(course.id, {
            event: 'holiday',
            triggerId: holiday.id,
            context: {
                subject: `${courseName}: Holiday Reminder`,
                courseName: courseName,
                holidayName: holiday.name,
                date: holiday.date.toISOString().split('T')[0],
                endDate: holiday.endDate ? holiday.endDate.toISOString().split('T')[0] : null
            },
            recipients: await getNotifRecipients(course.id),
            sendAt: getReminderDate(holiday)
        })
    }
    try{
        await syncActionState(course, 'SEND_HOLIDAY_NOTICE');
    } catch (error){
        console.error('Failed to update action:', error.message, error.cause);
    }
}

// Send notifications now if the course has started
export async function sendNow(user, course, details){
    const started = await hasStarted(course);
    const isSendable = sendIf(started, details.event);
    const notifRow = await addNotification(course.id, {
        ...details,
        sendAt: courseNow(),
        status: isSendable ? 'PROCESSING' : 'SCHEDULED'
    });

    if (!isSendable) return false;

    const result = await deliverNotification(notifRow, user.uid, course);
    return result.status === 'SENT';
}

// Send or schedule a notification based on the specified time
export async function sendOrSchedule(user, course, details, when){
    if (!when) return await sendNow(user, course, details);

    await addNotification(course.id, {...details, sendAt: when});
    try{
        await syncActionState(course, actionCodeForEvent[details.event]);
    }catch(error){
        console.error('Failed to update action:', error.message);
    }

    return 'scheduled';
}

// Notify users about a holiday event (either upcoming or updated)
export async function notifyOfHoliday(user, holiday, event, course, when=null){
    const courseName = courseLabel(course);
    const context = {
        subject: event === 'holiday' ? `${courseName}: Holiday Notice` : `${courseName}: Holiday Updated`,
        courseName: courseName,
        holidayName: holiday.name,
        date: holiday.date.toISOString().split('T')[0],
        endDate: holiday.endDate ? holiday.endDate.toISOString().split('T')[0] : null  
    }
    const recipients = await getNotifRecipients(course.id);

    return await sendOrSchedule(user, course, {
        event, triggerId: holiday.id, context, recipients
    }, when);
}

// Notify users about a class cancellation
export async function notifyOfCancellation(user, session, when=null){
    const onCancelledDate = session.date ? `on ${session.date}` : '';
    const courseName = courseLabel(session.course);
    const context = {
        subject: `${courseName}: Class Cancelled ${onCancelledDate}`,
        courseName: courseName,
        date: session.date ?? null
    }
    const recipients = await getNotifRecipients(session.course.id);

    return await sendOrSchedule(user, session.course, {
        event: 'class_cancelled', triggerId: session.id, context, recipients
    }, when);
}

// Notify users about a content block being moved in the schedule
export async function notifyOfMovedBlock(user, block, from, to, course, when=null){
    const courseName = courseLabel(course);
    const context = {
        subject: `${courseName}: Content Moved in the Schedule`,
        courseName: courseName,
        blockName: block.name,
        from: from.sessionNum,
        fromDate: from.date,
        to: to.sessionNum,
        toDate: to.date,
    }
    const recipients = await getNotifRecipients(course.id);

    return await sendOrSchedule(user, course, {
        event: 'content_moved', triggerId: block.id, context, recipients
    }, when);
}

// Notify users about the start of a course
export async function notifyOfCourseStart(user, course){
    const courseName = courseLabel(course);
    const context = {
        subject: `${courseName}: Welcome to the Course`,
        courseName,
        startDate: course.startDate ?? null
    }

    return await sendOrSchedule(user, course, {
        event: 'course_started', triggerId: course.id, context, recipients: await getNotifRecipients(course.id)
    });
}

// Notify users about a change in course material
export async function notifyOfMaterialChange(user, course, change, item){
    const courseName = courseLabel(course);
    const itemType = item.isSyllabus ? 'Syllabus' : 'Course Material';
    const changeLabel = change.charAt(0).toUpperCase() + change.slice(1);
    const context = {
        subject: `${courseName}: ${itemType} ${changeLabel}`,
        courseName,
        changeText: change,
        itemLabel: toPlainText(item.label ?? item.name),
        sessionNum: item.sessionNum ?? null,
        isSyllabus: Boolean(item.isSyllabus)
    }
    const itemId = typeof item.id === 'number' ? item.id : null;

    return await sendOrSchedule(user, course, {
        event: 'material_changed', triggerId: itemId, context, recipients: await getNotifRecipients(course.id)
    });
}

// Writes an in-app notice for a given notification, user, and type
async function writeNotice(notif, userId, type){
    try{
        const notice = noticeFor(notif, type);
        if (!notice) return;

        await prisma.inAppNotice.create({
            data: {userId, courseId: notif.courseId, type, notificationId: notif.id, ...notice}
        });
    } catch(error){
        if (error.code === 'P2002') return; // Prisma's code for "unique rule violated". it means the notice already exists
        console.error('Failed to write in-app notice:', error.message);
    }
}

// Returns whether the course has started
export async function hasStarted(course){
    if (!course?.execWorkflowStateId) return false;
    const state = await workflowsFetch('GET', `states/workflow/${course?.execWorkflowStateId}`);
    return isStarted(state);
}

// Returns a human-readable label for the course
export function courseLabel(course){
    return course.section ? `${course.classId}-${course.section}` : course.classId;
}

// Synchronizes the action state for a given course and code
export async function syncActionState(course, code){
    if (!code) return;
    const actionState = await getActionState(course, code);

    if (!actionState || actionState.stateType === 'completed') return;

    const rows = await prisma.notification.findMany({
        where: {courseId: course.id, event: {in: eventsForCode(code)}},
        select: {status: true}
    })

    const anySent = rows.some(row => row.status === 'SENT');
    const anyWaiting = rows.some(row => ['SCHEDULED', 'PROCESSING', 'FAILED'].includes(row.status));

    const expectedState = anySent ? 'completed' : anyWaiting ? 'inProgress' : 'notStarted';

    if (expectedState !== actionState.stateType){
        await workflowsFetch('POST', `states/handleSubmit`, {actionStateId: actionState.id, stateType: expectedState});
    }
}

// Claims a notification for processing, ensuring it is only claimed once
export async function claimNotification(notifId, from='SCHEDULED'){
    const result = await prisma.notification.updateMany({
        where: {id: notifId, status: from},
        data: {status: 'PROCESSING'}
    });
    return result.count === 1;
}

// Delivers a notification to a specific user for a given course
export async function deliverNotification(notif, userId, course){
    const entries = notif.event === 'note_reminder' ? [].concat(notif.recipients ?? []) : await getNotifRecipients(course.id);

    await writeNotice(notif, userId, 'reminder');
    
    const baseContext = (notif.context && typeof notif.context === 'object') 
        ? {...notif.context, note: notif.note} : notif.note 
        ? {note: notif.note} : undefined;
    
    const context = withCta(baseContext, notif);

    function toRecipient(entry, userId){
        const recipient = typeof entry === 'string' ? {email: entry} : entry;
        return {...recipient, uid: recipient.uid ?? recipient.email?.split('@')[0] ?? userId, role: recipient.role ?? 'student'};
    }

    for (const entry of entries){
        const recipient = toRecipient(entry, userId);
        const delivery = await prisma.notificationRecipient.upsert({
            where: {notificationId_userId: {notificationId: notif.id, userId: recipient.uid}},
            create: {notificationId: notif.id, userId: recipient.uid, role: recipient.role ?? 'student'},
            update: {},
        });

        if (delivery.status === 'SENT' || delivery.status === 'CANCELLED') continue;

        try{
            await dispatchTemplated(recipient.uid, {
                event: notif.event,
                context, 
                role: recipient.role,
                subject: notif.context?.subject,
                userEmail: recipient.email
            });
        } catch(error){
            // student opted out
            const optedOut = error.status == 422;
            if (!optedOut){
                console.error('Failed to send notification:', error.message, error.cause);
            }
            await prisma.notificationRecipient.update({
                where: {id: delivery.id}, 
                data: {status: optedOut ? 'CANCELLED' : 'FAILED', lastError: optedOut ? null : error.message}
            });
            continue;
        }

        await prisma.notificationRecipient.update({
            where: {id: delivery.id}, 
            data: {status: 'SENT', sentAt: new Date(), lastError: null}
        });
    }

    const deliveries = await prisma.notificationRecipient.findMany({
        where: {notificationId: notif.id},
        select: {status: true}
    });
    const count = (state) => deliveries.filter(delivery => delivery.status === state).length;
    const failed = count('FAILED');
    const sent = count('SENT');
    const skipped = count('CANCELLED');

    const status = failed > 0  || entries.length === 0 ? 'FAILED' : 'SENT';

    await prisma.notification.update({
        where: {id: notif.id}, data: {status: status}
    });

    const type = status === 'SENT' ? 'confirmation' : 'failure';
    await writeNotice(notif, userId, type);

    try{
        await syncActionState(course, actionCodeForEvent[notif.event]);
    } catch(error){
        console.error('Failed to update action:', error.message, error.cause);
    }

    return {id: notif.id, status, sent, skipped, failed};
}

// Validates the send date for a notification
// dates shouldn't be too late and must be in the future
export function validateSendDate(sendAt, latest){
    const whenToSend = new Date(sendAt);
    const latestDate = latest ? new Date(latest) : null;

    if (latestDate && latestDate <= courseNow()){
        return {error: 'It is too late to schedule this. Use "notify now" instead'};
    }
    if (isNaN(whenToSend.getTime())){
        return {error: 'Invalid send time'};
    }

    if (whenToSend <= courseNow()){
        return {error: 'Send time must be in the future'};
    }
    if (latestDate && whenToSend > latestDate){
        return {error: 'Send time must be by 8:00pm Eastern time the day before'};
    }

    return {whenToSend};
}

// Finds notifications that are due for sending based on the current time
export async function findDueNotifications(courseId, now=courseNow()){
    return await prisma.notification.findMany({
        where: {courseId, status: 'SCHEDULED', sendAt: {lte: now}},
        orderBy: {sendAt: 'asc'}
    });
}

// Sends all notifications that are due for a specific course at the current time
export async function sendDueNotifications(userId, courseId, now=courseNow()){
    courseId = parseInt(courseId);
    const course = await prisma.course.findUnique({where: {id: courseId}})
    if (!course) return [];
    const started = await hasStarted(course);
    const notifs = (await findDueNotifications(courseId, now)).filter(notif => sendIf(started, notif.event));
    
    const notifStatuses = [];
    for (const notif of notifs){
        if (!await claimNotification(notif.id)) continue;
        notifStatuses.push(await deliverNotification(notif, userId, course));
    }
    return notifStatuses;
}

// Sends all due notifications for all courses at the current time
export async function runDueNotifications(){
    const now = courseNow()
    const rows = await prisma.notification.findMany({
        where: {status: 'SCHEDULED', sendAt: {lte:now}},
        select: {courseId: true},
        distinct: ['courseId']
    })

    for (const row of rows){
        const course = await prisma.course.findUnique({where: {id: row.courseId}});
        
        if (!course) continue;
        try{
            await sendDueNotifications(course.professorId, row.courseId, now);
        } catch(error){
            console.log('Failed to send due notifications for course:', row.courseId, error.message);
            continue;
        }
    }
}

// Sets a notification back to 'SCHEDULED' if it is stuck in 'PROCESSING'
export async function resetStuckNotifications(){
    const result = await prisma.notification.updateMany({
        where: {status: 'PROCESSING'}, data: {status: 'SCHEDULED'}
    });

    if (result.count > 0){
        console.log(`Reset ${result.count} stuck notifications.`)
    }
}

// Retries sending a notification that previously failed    
export async function retryNotification(user, course, notifId){
    if (!await claimNotification(notifId, 'FAILED')) return null;

    const notif = await prisma.notification.findUnique({
        where: {id: notifId}
    });
    const result = await deliverNotification(notif, user.uid, course);
    
    return result.status === 'SENT';
}

export async function previewNotifications(courseId, until, now=courseNow()){
    const notifs = await findDueNotifications(courseId, until);

    return{
        dueNow: notifs.filter(notif => notif.sendAt <= now),
        upcoming: notifs.filter(notif => notif.sendAt > now)
    }
}