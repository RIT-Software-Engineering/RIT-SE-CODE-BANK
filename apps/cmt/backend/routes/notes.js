import express from 'express'
import { PrismaClient } from '../prisma/generated/client/index.js';
import { createNote, editNote, listNotes, setNoteStatus } from '../utils/notes.js';
import { approveReminder, cancelReminder, dueToInstant, reminderStatuses, updateReminder } from '../utils/noteReminders.js';
import courseNow from '../utils/courseClock.js';
import { buildTarget } from '../utils/noteTargets.js';

const MAX_NOTE_LENGTH = 2000;
const DUE_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const isPast = dueAt => dueToInstant(dueAt) < courseNow();
const PAST_ERROR = "Due date cannot be in the past";

const router = express.Router();
export default router;

const prisma = new PrismaClient();

// Require that a user is logged in (authMiddleware should set req.user)
function requireUser(req, res) {
    if (!req.user) {
        res.status(401).json({error: "Not authenticated" });
        return null;
    }
    return req.user;
}

async function requireCourse(req, res) {
    const user = requireUser(req, res);
    if (!user) return null;
    const { courseId } = req.params;

    if (!courseId) {
        res.status(400).json({error: "Missing course ID"});
        return null;
    }

    const course = await prisma.course.findFirst({
        where: { id: parseInt(courseId), professorId: user.uid},
    });

    if (!course) {
        res.status(404).json({error: "Course not found"});
        return null;
    }

    if (!course.execWorkflowStateId){
        res.status(400).json({error: "Course does not have an active workflow state"});
        return null;
    }
    return { course, user };
}

/** 
 * GET api/cmt/course/:courseId
 * List all notes for a specific course
 */
router.get('/course/:courseId', async (req, res) => {
    const { archive } = req.query;
    const result = await requireCourse(req, res);
    if (!result) return;
    const { course, user } = result;

    const notes = await listNotes(course.execWorkflowStateId, user.uid, archive === '1');
    const statuses = await reminderStatuses(course.id);

    res.json({
        notes: notes.map(note => ({
            ...note,
            reminderStatus: statuses[note.id] && statuses[note.id] !== 'CANCELLED' ? statuses[note.id] : null,
        })),
    });
});

/**
 * POST api/cmt/course/:courseId
 * Create a new note for a specific course
 */
router.post('/course/:courseId', async (req, res) => {
    const result = await requireCourse(req, res);
    if (!result) return;
    const { course, user } = result;
    const {dueAt, target: targetInput} = req.body ?? {};
    const { text } = typeof req.body?.text === 'string' ? { text: req.body.text.trim() } : { text: '' };

    if (!text) {
        return res.status(400).json({error: "Missing text for note"});
    }
    if (text.length > MAX_NOTE_LENGTH) {
        return res.status(400).json({error: "Text for note is too long"});
    }

    if (dueAt != null && !DUE_DATE_PATTERN.test(dueAt)) {
        return res.status(400).json({error: "Invalid due date format"});
    }
    if (dueAt && isPast(dueAt)){
        return res.status(400).json({error: PAST_ERROR});
    }

    let target = null;
    if (targetInput != null) {
        const builtTarget = await buildTarget(course.id, targetInput);
        if (builtTarget.error) {
            return res.status(400).json({error: builtTarget.error});
        }
        target = builtTarget.target;
    }

    const note = await createNote(course, user.uid, text, dueAt ?? null, target);

    res.status(201).json({note});
});

async function findMyNote(course, user, stateId) {
    const notes = await listNotes(course.execWorkflowStateId, user.uid, true);
    return notes.find(note => note.id === stateId) ?? null;
}

/**
 * POST api/cmt/course/:courseId/:stateId/approve
 * Approve a reminder for a note
 */
router.post('/course/:courseId/:stateId/approve', async (req, res) => {
    const result = await requireCourse(req, res);
    if (!result) return;
    const { course, user } = result;

    const note = await findMyNote(course, user, req.params.stateId);
    if (!note) return res.status(404).json({error: "Note not found"});

    const outcome = await approveReminder(course, user, note);
    if (outcome.error) return res.status(400).json({error: outcome.error});
    res.json({ approved: true });
});

/**
 * POST api/cmt/course/:courseId/:stateId/unapprove
 * Unapprove a reminder for a note
 */
router.post('/course/:courseId/:stateId/unapprove', async (req, res) => {
    const result = await requireCourse(req, res);
    if (!result) return;
    const { course, user } = result;

    const note = await findMyNote(course, user, req.params.stateId);
    if (!note) return res.status(404).json({error: "Note not found"});

    await cancelReminder(course.id, note.id);
    res.json({ approved: false });
});

/**
 * PATCH api/cmt/course/:courseId/:stateId
 * Update the status of a specific note for a specific course
 */
router.patch('/course/:courseId/:stateId', async (req, res) => {
    const result = await requireCourse(req, res);
    if (!result) return;
    const { course, user } = result;
    const { status } = req.body ?? {};
    const { stateId } = req.params;

    if (!['open', 'done', 'archived'].includes(status)) {
        return res.status(400).json({error: "Invalid status"});
    }

    const note = await setNoteStatus(course.execWorkflowStateId, user.uid, stateId, status);

    if (!note) {
        return res.status(404).json({error: "Note not found"});
    }

    if (status !== 'open') {
        await cancelReminder(course.id, note.id);
    }

    res.json({ note });
})

/**
 * PUT api/cmt/course/:courseId/:stateId
 * Update the text and/or due date of a note for a course
 */
router.put('/course/:courseId/:stateId', async (req, res) => {
    const result = await requireCourse(req, res);
    if (!result) return;
    const { course, user } = result;
    const { text, dueAt, target: targetInput } = req.body ?? {};

    if (text === undefined && dueAt === undefined && targetInput === undefined) {
        return res.status(400).json({error: "Nothing to update"});
    }

    let cleanText;
    if (text !== undefined) {
        cleanText = typeof text === 'string' ? text.trim() : '';
        if (!cleanText) return res.status(400).json({error: "Missing text for note"});
        if (cleanText.length > MAX_NOTE_LENGTH) return res.status(400).json({error: "Text for note is too long"});
    }
    
    if (dueAt != null && !DUE_DATE_PATTERN.test(dueAt)) {
        return res.status(400).json({error: "Invalid due date format"});
    }
    if (dueAt != null) {
        const existing = await findMyNote(course, user, req.params.stateId);

        if (!existing){
            return res.status(404).json({error: "Note not found"});
        }
        if (dueAt !== existing.dueAt && isPast(dueAt)){
            return res.status(400).json({error: PAST_ERROR});
        }
    }

    let target;
    if (targetInput !== undefined) {
        const builtTarget = await buildTarget(course.id, targetInput);
        if (builtTarget.error) {
            return res.status(400).json({error: builtTarget.error});
        }
        target = builtTarget.target;
    }

    const note = await editNote(course.execWorkflowStateId, user.uid, req.params.stateId, {text: cleanText, dueAt, target});
    if (!note) return res.status(404).json({error: "Note not found"});

    await updateReminder(course, note);
    res.json({ note });
});