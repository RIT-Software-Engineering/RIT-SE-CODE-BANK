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
    }
};

function cmtSiteUrl(path){
    const frontendPort = Number(process.env.PORT) || 3010;
    const baseUrl = (process.env.FRONTEND_URL || process.env.BASE_URL || `http://localhost:${frontendPort}`).replace(/\/$/, '');
    return `${baseUrl}/cmt/${path.replace(/^\/+/, '')}`;
}

export function getCtaFor(notif){
    const destination = CTA_DESTINATIONS[notif.event];

    if (!destination || !notif.courseId){
        return undefined;
    }
    return {
        url: cmtSiteUrl(destination.page(notif.courseId)),
        label: destination.label
    }
}
