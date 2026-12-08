import { addActionStateContext, addCallbackContext, scaffoldBaseContexts } from "@se-code-bank/workflows-ecosystem"
import { actionCodeForEvent } from "../courseExecution.js"

export function CMTActionToActionWithContexts(action, actionStates, courseId, userId) {
    const baseActionsWithContexts = scaffoldBaseContexts(action)
    const actionsWithActionStateContexts = actionStates ? addActionStateContext(baseActionsWithContexts, actionStates) : baseActionsWithContexts
    const actionsWithCallbackContexts = (courseId && userId) ? addCallbackContext(actionsWithActionStateContexts, actionStates, CMTDetermineCallbackFactory(courseId, userId)) : actionsWithActionStateContexts

    return actionsWithCallbackContexts
}

/**
 * @param {number|string} courseId the CMT course ID for building callback URLs
 * @param {string} userId the user ID for building callback URLs
 * @returns callback URL string
 */
function CMTDetermineCallbackFactory(courseId, userId) {
    return (code, asid) => {
        if (code === 'COURSE_SECTION') {
            return `course/${courseId}?uid=${userId}&asid=${asid}`
        } if (code === 'NUMBER_STUDENTS') {
            return `course/${courseId}?uid=${userId}&asid=${asid}`
        } if (code === 'COURSE_SEMESTER') {
            return `course/${courseId}?uid=${userId}&asid=${asid}`
        } if (code.includes('CHECKMARK') || code.includes("SESSION_")) {
            return `workflow/editCheckmarkAction?courseId=${courseId}&uid=${userId}&asid=${asid}`
        } if (code === "PUBLISH_TEMPLATE") {
            return `workflow/publishCourseTemplate?courseId=${courseId}&asid=${asid}`
        } if (code === 'COURSE_DAYS') {
            return `course/${courseId}?uid=${userId}&asid=${asid}`
        } if (code === 'COURSE_SYLLABUS') {
            return `resources/syllabus/${courseId}?uid=${userId}&asid=${asid}`
        } if (code === 'COURSE_START_DATE') {
            return `course/${courseId}?uid=${userId}&asid=${asid}`
        } if (code === 'COURSE_HOLIDAYS') {
            return `holidays/course/${courseId}?uid=${userId}&asid=${asid}`
        } if (code === 'START_COURSE') {
            return `course/${courseId}/start`
        } if (Object.values(actionCodeForEvent).includes(code)){
            return 
        } if (code.startsWith('TEAM_')) {
            return
        }
        
        throw Error('Unrecognized action metadata code ' + code)
    }
}
