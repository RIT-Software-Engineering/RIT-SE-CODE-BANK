// TODO: once students have their own course view, send students to their 
// view of the course page (and the downloaded course page once hosted)

const SCHEDULE_CTA = {
    label: 'View schedule',
    page: courseId => `courses/${courseId}#sessions`
};

const CTA_DESTINATIONS = {
    holiday: SCHEDULE_CTA,
    holiday_update: SCHEDULE_CTA,
    class_cancelled: SCHEDULE_CTA,
    content_moved: SCHEDULE_CTA,
    material_changed: {
        label: 'View materials',
        page: courseId => `courses/${courseId}#materials`
    },
    course_started: {
        label: 'View course',
        page: courseId => `courses/${courseId}`
    },
    note_reminder: {
        label: 'View notes',
        page: courseId => `courses/${courseId}#notes`
    }
};

// Constructs the full URL for a given path on the CMT site.
function cmtSiteUrl(path){
    const frontendPort = Number(process.env.PORT) || 3010;
    const baseUrl = (process.env.FRONTEND_URL || process.env.BASE_URL || `http://localhost:${frontendPort}`).replace(/\/+$/, '');
    return `${baseUrl}/cmt/${path.replace(/^\/+/, '')}`;
}

// Adds a CTA link to the base context for a notification.
export function withCta(baseContext, notif){
    const cta = getCtaFor(notif);
    return cta ? {...baseContext, cta} : baseContext;
}

// Returns the CTA link (url and label) for a notification.
export function getCtaFor(notif){
    const destination = CTA_DESTINATIONS[notif?.event];

    if (!destination || !notif.courseId){
        return undefined;
    }

    const url = cmtSiteUrl(destination.page(notif.courseId));

    if (!/^https?:\/\//.test(url)) {
        console.warn(`Skipping link: BASE_URL must start with http:// or https:// (got: ${url})`);
        return undefined;
    }

    return {url: url, label: destination.label}
}

// Returns the path for the CTA link associated with a notification instead of the full URL.
export function getCtaPath(notif){
    const destination = CTA_DESTINATIONS[notif?.event];

    if (!destination || !notif.courseId){
        return undefined;
    }
    return destination.page(notif.courseId);
}
