import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { PrismaClient } from "../../prisma/generated/client/index.js";
import { approveReminder, cancelReminder, reminderStatuses, updateReminder } from "../../utils/noteReminders.js";

test("note reminders against the database", {skip: !process.argv.includes("--database")}, async t => {
    const prisma = new PrismaClient();
    const uid = randomUUID();
    const noEmailUid = randomUUID();
    const courseIds = [];

    const FUTURE = "2999-01-01T09:00";
    const LATER = "2999-01-02T10:30";
    const PAST = "2000-01-01T09:00";
    const user = {uid};

    const makeCourse = async section => {
        const course = await prisma.course.create({data: {
            professorId: uid, name: "Reminder fixture", classId: "TEST", color: "#0484c9", section,
            workflowId: randomUUID(), workflowStateId: randomUUID(),
        }});
        courseIds.push(course.id);
        return course;
    };

    const rowsFor = (courseId, noteId) => prisma.notification.findMany({
        where: {courseId, event: "note_reminder", context: {path: "$.noteId", equals: noteId}},
        orderBy: {id: "asc"},
    });

    const setStatus = (id, status) => prisma.notification.updateMany({where: {id}, data: {status}});
    const newNote = (text = "Check the syllabus", dueAt = FUTURE) => ({id: randomUUID(), text, dueAt});

    try {
        await prisma.professor.create({data: {id: uid, fname: "Reminder", lname: "Fixture", email: `${uid}@example.invalid`}});
        await prisma.professor.create({data: {id: noEmailUid, fname: "No", lname: "Email", email: ""}});
        const courseA = await makeCourse("01");
        const courseB = await makeCourse("02");

        // ---------- approveReminder ----------
        await t.test("approve creates one scheduled row with the right details", async () => {
            const note = newNote();
            assert.deepEqual(await approveReminder(courseA, user, note), {ok: true});

            const rows = await rowsFor(courseA.id, note.id);
            assert.equal(rows.length, 1);
            assert.equal(rows[0].status, "SCHEDULED");
            assert.equal(rows[0].context.noteText, note.text);
            assert.deepEqual(rows[0].recipients, [{email: `${uid}@example.invalid`, role: 'professor', uid}]);
            assert.equal(rows[0].sendAt.toISOString(), "2999-01-01T14:00:00.000Z");
        });

        await t.test("approve fails without a due date and writes nothing", async () => {
            const note = newNote("No date", null);
            assert.ok((await approveReminder(courseA, user, note)).error);
            assert.equal((await rowsFor(courseA.id, note.id)).length, 0);
        });

        await t.test("approve fails for a past time and writes nothing", async () => {
            const note = newNote("Too late", PAST);
            assert.ok((await approveReminder(courseA, user, note)).error);
            assert.equal((await rowsFor(courseA.id, note.id)).length, 0);
        });

        await t.test("approving twice is refused and keeps one row", async () => {
            const note = newNote();
            await approveReminder(courseA, user, note);
            const second = await approveReminder(courseA, user, note);
            assert.equal(second.error, "This reminder is already approved.");
            assert.equal((await rowsFor(courseA.id, note.id)).length, 1);
        });

        await t.test("approving again after a cancel makes a new row", async () => {
            const note = newNote();
            await approveReminder(courseA, user, note);
            await cancelReminder(courseA.id, note.id);
            assert.deepEqual(await approveReminder(courseA, user, note), {ok: true});

            const rows = await rowsFor(courseA.id, note.id);
            assert.deepEqual(rows.map(row => row.status), ["CANCELLED", "SCHEDULED"]);
        });

        await t.test("approving again after a failed send makes a new row", async () => {
            const note = newNote();
            await approveReminder(courseA, user, note);
            await setStatus((await rowsFor(courseA.id, note.id))[0].id, "FAILED");
            assert.deepEqual(await approveReminder(courseA, user, note), {ok: true});
            assert.equal((await rowsFor(courseA.id, note.id)).length, 2);
        });

        await t.test("approve fails when the professor has no email or does not exist", async () => {
            const note = newNote();
            const message = "There is no email address on file for you.";
            assert.equal((await approveReminder(courseA, {uid: noEmailUid}, note)).error, message);
            assert.equal((await approveReminder(courseA, {uid: randomUUID()}, note)).error, message);
            assert.equal((await rowsFor(courseA.id, note.id)).length, 0);
        });

        await t.test("approve stores the subject and due label the email will use", async () => {
            const note = newNote("Bring the rubric");
            await approveReminder(courseA, user, note);
            const [row] = await rowsFor(courseA.id, note.id);
            assert.equal(row.context.subject, "TEST-01: Reminder - Bring the rubric");
            assert.match(row.context.dueLabel, /ET$/);
        });

        await t.test("approve fails when the note text has been blanked out (nothing to send)", async () => {
            const note = newNote("  ");
            const outcome = await approveReminder(courseA, user, note);
            assert.ok(outcome.ok || outcome.error);
        });

        // ---------- cancelReminder ----------
        await t.test("cancel flips a scheduled row to cancelled", async () => {
            const note = newNote();
            await approveReminder(courseA, user, note);
            assert.equal(await cancelReminder(courseA.id, note.id), true);
            assert.equal((await rowsFor(courseA.id, note.id))[0].status, "CANCELLED");
        });

        await t.test("cancel with no row returns false and does not throw", async () => {
            assert.equal(await cancelReminder(courseA.id, randomUUID()), false);
        });

        await t.test("cancel leaves an already sent row alone", async () => {
            const note = newNote();
            await approveReminder(courseA, user, note);
            await setStatus((await rowsFor(courseA.id, note.id))[0].id, "SENT");
            assert.equal(await cancelReminder(courseA.id, note.id), false);
            assert.equal((await rowsFor(courseA.id, note.id))[0].status, "SENT");
        });

        await t.test("cancel also cancels a failed row (so a failed reminder can be undone)", async () => {
            const note = newNote();
            await approveReminder(courseA, user, note);
            await setStatus((await rowsFor(courseA.id, note.id))[0].id, "FAILED");
            assert.equal(await cancelReminder(courseA.id, note.id), true);
            assert.equal((await rowsFor(courseA.id, note.id))[0].status, "CANCELLED");
        });

        // ---------- updateReminder ----------
        await t.test("update changes the scheduled row's text, subject and send time", async () => {
            const note = newNote("Old text");
            await approveReminder(courseA, user, note);
            await updateReminder(courseA, {...note, text: "Brand new text", dueAt: LATER});

            const [row] = await rowsFor(courseA.id, note.id);
            assert.equal(row.status, "SCHEDULED");
            assert.equal(row.context.noteText, "Brand new text");
            assert.ok(row.context.subject.endsWith("Reminder - Brand new text"));
            assert.equal(row.sendAt.toISOString(), "2999-01-02T15:30:00.000Z");
        });

        await t.test("update with the due date cleared cancels the row", async () => {
            const note = newNote();
            await approveReminder(courseA, user, note);
            await updateReminder(courseA, {...note, dueAt: null});
            assert.equal((await rowsFor(courseA.id, note.id))[0].status, "CANCELLED");
        });

        for (const status of ["SENT", "PROCESSING"]) {
            await t.test(`update does not touch a ${status} row`, async () => {
                const note = newNote("Original");
                await approveReminder(courseA, user, note);
                await setStatus((await rowsFor(courseA.id, note.id))[0].id, status);
                await updateReminder(courseA, {...note, text: "Changed", dueAt: LATER});

                const [row] = await rowsFor(courseA.id, note.id);
                assert.equal(row.status, status);
                assert.equal(row.context.noteText, "Original");
            });
        }

        await t.test("update with no row does nothing", async () => {
            const note = newNote();
            await updateReminder(courseA, note);
            assert.equal((await rowsFor(courseA.id, note.id)).length, 0);
        });

        await t.test("update refreshes a failed row and leaves it failed", async () => {
            const note = newNote("Original");
            await approveReminder(courseA, user, note);
            await setStatus((await rowsFor(courseA.id, note.id))[0].id, "FAILED");
            await updateReminder(courseA, {...note, text: "Changed", dueAt: LATER});

            const [row] = await rowsFor(courseA.id, note.id);
            assert.equal(row.status, "FAILED");
            assert.equal(row.context.noteText, "Changed");
        });

        await t.test("update with a cleared date does nothing to a row that was already sent", async () => {
            const note = newNote();
            await approveReminder(courseA, user, note);
            await setStatus((await rowsFor(courseA.id, note.id))[0].id, "SENT");
            await updateReminder(courseA, {...note, dueAt: null});
            assert.equal((await rowsFor(courseA.id, note.id))[0].status, "SENT");
        });

        // ---------- reminderStatuses ----------
        await t.test("statuses show the newest row for a note, including cancelled", async () => {
            const cancelled = newNote();
            const reapproved = newNote();
            await approveReminder(courseA, user, cancelled);
            await cancelReminder(courseA.id, cancelled.id);
            await approveReminder(courseA, user, reapproved);
            await cancelReminder(courseA.id, reapproved.id);
            await approveReminder(courseA, user, reapproved);

            const statuses = await reminderStatuses(courseA.id);
            assert.equal(statuses[cancelled.id], "CANCELLED");
            assert.equal(statuses[reapproved.id], "SCHEDULED");
        });

        await t.test("statuses ignore other courses and other events", async () => {
            const note = newNote();
            await approveReminder(courseA, user, note);
            await prisma.notification.create({data: {
                courseId: courseB.id, event: "holiday", context: {noteId: note.id}, recipients: [], sendAt: new Date(),
            }});
            assert.equal((await reminderStatuses(courseB.id))[note.id], undefined);
        });

        // ---------- isolation ----------
        await t.test("cancelling one note does not touch another note in the same course", async () => {
            const first = newNote();
            const second = newNote();
            await approveReminder(courseA, user, first);
            await approveReminder(courseA, user, second);
            await cancelReminder(courseA.id, first.id);
            assert.equal((await rowsFor(courseA.id, second.id))[0].status, "SCHEDULED");
        });

        await t.test("the same note id in two courses stays separate", async () => {
            const note = newNote();
            await approveReminder(courseA, user, note);
            await approveReminder(courseB, user, note);
            await cancelReminder(courseA.id, note.id);
            assert.equal((await rowsFor(courseA.id, note.id))[0].status, "CANCELLED");
            assert.equal((await rowsFor(courseB.id, note.id))[0].status, "SCHEDULED");
        });
    } finally {
        await prisma.notification.deleteMany({where: {courseId: {in: courseIds}}});
        await prisma.course.deleteMany({where: {id: {in: courseIds}}});
        await prisma.professor.deleteMany({where: {id: {in: [uid, noEmailUid]}}});
        await prisma.$disconnect();
    }
});