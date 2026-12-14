import express from "express";

import { PrismaClient } from '../prisma/generated/client/index.js'
import { workflowsFetch } from "@se-code-bank/cmt-shared-utilities"
import { notifyOfHoliday, hasStarted, updateNotification, getReminderDate, deleteNotification, validateSendDate, scheduleHolidayReminders } from "../utils/notifier.js";
import courseNow, { latestNotifyTime } from "../utils/courseClock.js";
import { authorizeActionState, authorizeSection } from "../utils/sectionPermissions.js";

const prisma = new PrismaClient();

const router = express.Router();
const readGuard = authorizeSection(prisma, "viewTeaching", "courseId");
const courseGuard = authorizeSection(prisma, "editMaterials", "courseId");
const newHolidayGuard = authorizeSection(prisma, "editMaterials", req => req.body.id);
const holidayGuard = authorizeSection(prisma, "editMaterials", async req => {
    const holiday = await prisma.holiday.findUnique({where: {id: Number(req.params.holidayId)}});
    return holiday?.courseId;
});

export default router

// if end date comes before start date, return an error message.
function validateHolidayDates(startDate, endDate){
    if (!startDate || !endDate) return null;
    if (new Date(endDate) < new Date(startDate)){
        return "End date cannot be before start date";
    }
    return null;
}

async function addReminder(course, holiday){
    if (getReminderDate(holiday) <= courseNow()) return;
    
    try{
        await scheduleHolidayReminders({...course, holidays: [holiday]});
    } catch(error){
        console.error('Failed to schedule holiday reminder:', error.message);
    }
}

/** GET /api/cmt/holidays/:courseId
 * Gets all the holidays for a course, including the holiday name, start date, and end date
 * When successful, returns an array of holidays for the course
 */
router.get("/:courseId", readGuard, async(req, res) => {
    const { courseId } = req.params;
    const holidays = await prisma.holiday.findMany({
        where: {courseId: parseInt(courseId)}
    });
    
    res.json({
        holidays: holidays,
    })
});

/** POST /api/cmt/holidays/
 * Makes a new holiday in the DB and returns an object of the format:
 * ```
 * {
 *  holiday: CMT holiday object
 *  change: Type of holiday change ('add' | 'update')
 *  notifyPrompt: Boolean of whether the notify prompt should be displayed
 * }
 * ```
 */
router.post("/", newHolidayGuard, async (req, res) => {
    const { name, date, endDate, id, notify, sendAt } = req.body;
    const dateError = validateHolidayDates(date, endDate);

    if (dateError) return res.status(400).json({error: {userFacingMessage: dateError}});

    const course = await prisma.course.findUnique({
        where: {id: parseInt(id)}
    })
    const started = await hasStarted(course);

    if (started && notify === 'later'){
        const check = validateSendDate(sendAt, latestNotifyTime(new Date(date)));
        if (check.error){
            return res.status(400).json({error: {userFacingMessage: check.error}});
        }
    }

    const holiday = await prisma.holiday.create({
        data: {
            name: name,
            date: new Date(date),
            endDate: endDate ? new Date(endDate) : null,
            course: {connect: {id: parseInt(id)}}
        }
    });

    if (started){
        await addReminder(course, holiday);
    }

    res.json({ holiday, change: 'add', notifyPrompt: started })
});

/**
 * POST /api/cmt/holidays/:holidayId/notify
 * Create notification for the specific holiday, which can be sent now or later
 */
router.post('/:holidayId/notify', holidayGuard, async (req, res) => {
    const {holidayId} = req.params;
    const {change, notify, sendAt} = req.body;
    let notified = null;
    let when = null;
    const holiday = await prisma.holiday.findUnique({
        where: {id: parseInt(holidayId)},
        include: {course: true}
    })

    if (!holiday){
        return res.status(404).json({success: false, message: "Holiday not found"});
    }

    if (!await hasStarted(holiday.course)){
        return res.status(400).json({success: false});
    }

    if (notify !== 'now' && notify !== 'later'){
        return res.json({success: true})
    }

    const event = (change === 'add') ? 'holiday' : 'holiday_update'

    if (notify === 'later'){
        const check = validateSendDate(sendAt, latestNotifyTime(holiday.date));
        if (check.error){
            return res.status(400).json({error: {userFacingMessage: check.error}});
        }
        when = check.whenToSend;
    }

    try{
        notified = await notifyOfHoliday(req.user, holiday, event, holiday?.course, when);
        return res.json({success: true, notified: when ? null : notified, scheduled: when != null});
    } catch(error){
        console.error('Notification failed:', error.message, error.cause);
        return res.json({success: true, notified: false});
    }
});

/**
 * PUT /api/cmt/holidays/course/:courseId
 * Creates a new holiday for a course through the holiday action
 */
router.put("/course/:courseId", courseGuard, async (req, res) => {
    const { courseId } = req.params;
    const { holidayName, date, endDate } = req.body;
    const { asid: actionStateId } = req.query;
    const dateError = validateHolidayDates(date, endDate);

    if (dateError) return res.status(400).json({error: {userFacingMessage: dateError}});
    if (actionStateId) await authorizeActionState(prisma, req.user, actionStateId, courseId, workflowsFetch);

    const holiday = await prisma.holiday.create({
        data: {
            name: holidayName, 
            date: new Date(date),
            endDate: endDate ? new Date(endDate) : null, 
            course: {connect: {id: parseInt(courseId)}}
        }
    })

    const course = await prisma.course.findUnique({where: {id: parseInt(courseId)}});
    if (await hasStarted(course)){
        await addReminder(course, holiday);
    }

    if (actionStateId){
        await workflowsFetch('POST', '/states/handleSubmit', {actionStateId, stateType: 'completed'})
    }

    res.sendStatus(200)
})

/** PUT /api/cmt/holidays/:holidayId
 * Updates holiday in the DB and returns an object of the format:
 * ```
 * {
 *  holiday: Updated CMT holiday object
 *  change: Type of holiday change ('add' | 'update')
 *  notifyPrompt: Boolean of whether the notify prompt should be displayed
 * }
 * ```
 */ 
router.put("/:holidayId", holidayGuard, async (req, res) => {
    const {holidayId} = req.params;
    const {name, date, endDate, notify, sendAt} = req.body;
    const dateError = validateHolidayDates(date, endDate);

    if (dateError) return res.status(400).json({error: {userFacingMessage: dateError}});
    
    const existing = await prisma.holiday.findUnique({
        where: {id: Number(holidayId)},
        include: {course: true}
    });
    if (!existing){
        return res.status(404).json({message: 'Holiday not found'});
    }
    
    const started = await hasStarted(existing.course)
    const shouldReplace = notify === 'now' || notify === 'later'

    if (started && notify === 'later'){
        const check = validateSendDate(sendAt, latestNotifyTime(new Date(date)));
        if (check.error){
            return res.status(400).json({error: {userFacingMessage: check.error}});
        }
    }

    const updatedHoliday = await prisma.holiday.update({
        where: {id: Number(holidayId)},
        data: {
            name: name,
            date: date ? new Date(date) : null,
            endDate: endDate ? new Date(endDate) : null
        },
    });

    const pendingNotices = await prisma.notification.findMany({
        where: {courseId: existing.courseId, triggerId: existing.id, event: {in: ['holiday', 'holiday_update']}, status: {in: ['SCHEDULED', 'FAILED']}},
    });
    const oldSendAt = getReminderDate(existing).getTime();
    const cutoffDate = latestNotifyTime(updatedHoliday.date);

    for (const notice of pendingNotices){
        const isAutomaticReminder = notice.event === 'holiday' && notice.sendAt.getTime() === oldSendAt;
        
        if (shouldReplace && (!isAutomaticReminder || notice.status === 'FAILED')){
            await deleteNotification(notice.id);
            continue;
        }

        await updateNotification(notice.id, {
            context: {.../** @type {Record<string, unknown>} */ (notice.context), 
                holidayName: updatedHoliday.name, 
                date: updatedHoliday.date.toISOString().split('T')[0], 
                endDate: updatedHoliday.endDate ? updatedHoliday.endDate.toISOString().split('T')[0] : null
            },
            sendAt: isAutomaticReminder ? getReminderDate(updatedHoliday)
                : (notice.sendAt < cutoffDate ? notice.sendAt : cutoffDate)
        });
    }

    if (started){
        await addReminder(existing.course, updatedHoliday);
    }
    
    res.json({ holiday: updatedHoliday, change: 'update', notifyPrompt: started})
});

/** DELETE /api/cmt/holidays/:courseId/:holidayId
 * Deletes a holiday from the DB and returns it so we can update the UI
 */ 
router.delete("/:holidayId", holidayGuard, async (req, res) => {
    const {holidayId} = req.params;
    const holiday = await prisma.holiday.delete({
        where: {id: parseInt(holidayId)}
    });

    const pendingNotice = await prisma.notification.findMany({
        where: {courseId: holiday.courseId, triggerId: holiday.id, event: {in: ['holiday', 'holiday_update']}, status: 'SCHEDULED'}
    })

    for (const notice of pendingNotice){
        await deleteNotification(notice.id);
    }

    res.json({ holiday })
});