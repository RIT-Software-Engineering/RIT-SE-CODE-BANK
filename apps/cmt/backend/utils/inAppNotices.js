import { toPlainText } from './plainText.js';
import { getCtaPath } from './notificationLinks.js';

const MAX_MESSAGE_LENGTH = 500;

// Builds two types of in-app notices (confirmation and failure messages) for a given event
function sendOutcome(describe){
    return {
        confirmation: context => `The emails about ${describe(context)} were sent.`,
        failure: context => `The emails about ${describe(context)} failed to send.`,
    };
}

const IN_APP_NOTICES = {
    holiday: {
        professor: sendOutcome(context => `the ${context.holidayName} holiday (${context.date})`),
    },
    holiday_update: {
        professor: sendOutcome(context => `the change to the ${context.holidayName} holiday`),
    },
    class_cancelled: {
        professor: sendOutcome(context => context.date ? `the class cancelled on ${context.date}` : 'the cancelled class'),
    },
    content_moved: {
        professor: sendOutcome(context => `moving the "${context.blockName}" content block`),
    },
    material_changed: {
        professor: sendOutcome(context => `changing ${context.itemLabel}`),
    },
    note_reminder: {
        professor: {
            reminder: context => `Reminder: ${context.noteText}`,
        },
    },
};

// Build the notice message and link for a given notification and type
export function noticeFor(notif, type){
    const makeText = IN_APP_NOTICES[notif.event]?.professor?.[type];
    if (!makeText) return null;

    const context = (notif.context && typeof notif.context === 'object') ? notif.context : {};
    const message = Array.from(toPlainText(makeText(context))).slice(0, MAX_MESSAGE_LENGTH).join('');

    const link = getCtaPath(notif);
    if (!link){
        console.warn(`No link for in-app notice (event: ${notif.event}); notice skipped.`);
        return null;
    }
    return { message, link };
}