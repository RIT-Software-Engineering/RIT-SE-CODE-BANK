// The holiday routes against the database.
// Usage (from apps/cmt/backend):
//   npx dotenv -e ../.env -- node tests/holidays/holidays.routes.integration.test.js --database
// Workflows and notification calls go to stand-in servers, so nothing is emailed.
// Holidays are dated 2099 so a running dev server never finds their reminders due.
import assert from "node:assert/strict";
import test from "node:test";
import { startHarness } from "./fixtures.js";

const at = day => `${day}T00:00:00.000Z`;

test("holiday routes", {skip: !process.argv.includes("--database")}, async t => {
    const h = await startHarness("../../routes/holidays.js");
    const {prisma, call} = h;

    const rows = holidayId => prisma.notification.findMany({where: {triggerId: holidayId, event: {in: ["holiday", "holiday_update"]}}, orderBy: {id: "asc"}});
    const holidaysOf = course => prisma.holiday.findMany({where: {courseId: course.id}});
    const add = async (course, extra = {}) => call("POST", "/", {
        name: "Break", date: at("2099-06-20"), endDate: null, id: course.id, notify: "none", ...extra,
    });
    const edit = (holidayId, extra = {}) => call("PUT", `/${holidayId}`, {
        name: "Break", date: at("2099-06-20"), endDate: null, notify: "none", ...extra,
    });
    const schedule = (holidayId, change, sendAt) => call("POST", `/${holidayId}/notify`, {change, notify: "later", sendAt});

    try {
        // ---------- access ----------
        await t.test("every route refuses someone who is not logged in", async () => {
            const course = await h.makeCourse();
            const {body} = await add(course);
            for (const [method, path] of [["GET", `/${course.id}`], ["POST", "/"], ["PUT", `/${body.holiday.id}`],
                    ["DELETE", `/${body.holiday.id}`], ["PUT", `/course/${course.id}`], ["POST", `/${body.holiday.id}/notify`]]) {
                const res = await call(method, path, method === "GET" ? undefined : {id: course.id}, null);
                assert.equal(res.status, 401, `${method} ${path}`);
            }
        });

        await t.test("every route refuses another professor and changes nothing", async () => {
            const course = await h.makeCourse({started: true});
            const {body} = await add(course);
            const id = body.holiday.id;
            const attack = {id: course.id, name: "Taken", holidayName: "Taken", date: at("2099-07-01")};
            for (const [method, path] of [["GET", `/${course.id}`], ["POST", "/"], ["PUT", `/${id}`],
                    ["DELETE", `/${id}`], ["PUT", `/course/${course.id}`], ["POST", `/${id}/notify`]]) {
                const res = await call(method, path, method === "GET" ? undefined : attack, h.strangerUid);
                assert.equal(res.status, 403, `${method} ${path}`);
            }
            assert.deepEqual((await holidaysOf(course)).map(holiday => holiday.name), ["Break"]);
        });

        await t.test("a holiday that does not exist is a 404", async () => {
            assert.equal((await edit(999999999)).status, 404);
            assert.equal((await call("DELETE", "/999999999")).status, 404);
        });

        // ---------- add ----------
        await t.test("add on an unstarted course saves it with no reminder", async () => {
            const course = await h.makeCourse();
            const res = await add(course);
            assert.equal(res.status, 200);
            assert.equal(res.body.notifyPrompt, false);
            assert.equal((await rows(res.body.holiday.id)).length, 0);
        });

        await t.test("add on a started course schedules one reminder 7 days before", async () => {
            const course = await h.makeCourse({started: true});
            const res = await add(course);
            assert.equal(res.body.notifyPrompt, true);
            const [reminder, ...others] = await rows(res.body.holiday.id);
            assert.equal(others.length, 0);
            assert.equal(reminder.status, "SCHEDULED");
            assert.equal(reminder.sendAt.toISOString(), at("2099-06-13"));
        });

        await t.test("add less than 7 days away schedules no reminder", async () => {
            const course = await h.makeCourse({started: true});
            const soon = new Date(Date.now() + 3 * 86400000).toISOString();
            const res = await add(course, {date: soon});
            assert.equal(res.status, 200);
            assert.equal((await rows(res.body.holiday.id)).length, 0);
        });

        await t.test("an end date before the start date is refused", async () => {
            const course = await h.makeCourse();
            const res = await add(course, {endDate: at("2099-06-19")});
            assert.equal(res.status, 400);
            assert.equal((await holidaysOf(course)).length, 0);
        });

        await t.test("a bad send time saves nothing", async () => {
            const course = await h.makeCourse({started: true});
            const res = await add(course, {notify: "later", sendAt: "2000-01-01T00:00:00.000Z"});
            assert.equal(res.status, 400);
            assert.equal(res.body.error.userFacingMessage, "Send time must be in the future");
            assert.equal((await holidaysOf(course)).length, 0);
        });

        // ---------- the checklist step ----------
        await t.test("the first holiday marks the step done and gets a reminder", async () => {
            const course = await h.makeCourse({started: true});
            const step = course.workflowStateId.replace("checklist-", "step-");
            const res = await call("PUT", `/course/${course.id}?asid=${step}`, {holidayName: "First", date: at("2099-06-20")});
            assert.equal(res.status, 200);
            const [holiday] = await holidaysOf(course);
            assert.equal((await rows(holiday.id)).length, 1);
            assert.ok(h.submittedActions.some(call => call.actionStateId === step && call.stateType === "completed"));
        });

        await t.test("a checklist step from somewhere else is refused", async () => {
            const course = await h.makeCourse();
            const res = await call("PUT", `/course/${course.id}?asid=not-my-step`, {holidayName: "First", date: at("2099-06-20")});
            assert.equal(res.status, 404);
            assert.equal((await holidaysOf(course)).length, 0);
        });

        // ---------- notify ----------
        await t.test("notify is refused on an unstarted course", async () => {
            const {body} = await add(await h.makeCourse());
            assert.equal((await schedule(body.holiday.id, "add", "2099-06-15T12:00:00.000Z")).status, 400);
        });

        await t.test("notify later schedules the right kind of message", async () => {
            const {body} = await add(await h.makeCourse({started: true}));
            const res = await schedule(body.holiday.id, "update", "2099-06-15T12:00:00.000Z");
            assert.equal(res.body.scheduled, true);
            const added = (await rows(body.holiday.id)).at(-1);
            assert.equal(added.event, "holiday_update");
            assert.equal(added.sendAt.toISOString(), "2099-06-15T12:00:00.000Z");
        });

        await t.test("notify now sends straight away", async () => {
            const {body} = await add(await h.makeCourse({started: true}));
            const before = h.emailsToSend.length;
            const res = await call("POST", `/${body.holiday.id}/notify`, {change: "add", notify: "now"});
            assert.equal(res.body.notified, true);
            assert.ok(h.emailsToSend.length > before);
        });

        // ---------- edit ----------
        await t.test("edit moves the automatic reminder and updates its details", async () => {
            const {body} = await add(await h.makeCourse({started: true}));
            const res = await edit(body.holiday.id, {name: "Long weekend", date: at("2099-07-20")});
            assert.equal(res.body.notifyPrompt, true);
            const [reminder, ...others] = await rows(body.holiday.id);
            assert.equal(others.length, 0);
            assert.equal(reminder.sendAt.toISOString(), at("2099-07-13"));
            assert.equal(reminder.context.holidayName, "Long weekend");
            assert.equal(reminder.context.date, "2099-07-20");
        });

        await t.test("edit without notifying keeps the professor's send time", async () => {
            const {body} = await add(await h.makeCourse({started: true}));
            await schedule(body.holiday.id, "update", "2099-06-15T12:00:00.000Z");
            await edit(body.holiday.id, {name: "Renamed"});
            const chosen = (await rows(body.holiday.id)).find(row => row.event === "holiday_update");
            assert.equal(chosen.status, "SCHEDULED");
            assert.equal(chosen.sendAt.toISOString(), "2099-06-15T12:00:00.000Z");
            assert.equal(chosen.context.holidayName, "Renamed");
        });

        await t.test("a send time that is now too late is pulled back to the cutoff", async () => {
            const {body} = await add(await h.makeCourse({started: true}));
            await schedule(body.holiday.id, "update", "2099-06-15T12:00:00.000Z");
            await edit(body.holiday.id, {date: at("2099-06-10")});
            const chosen = (await rows(body.holiday.id)).find(row => row.event === "holiday_update");
            assert.equal(chosen.sendAt.toISOString(), at("2099-06-10")); // 8pm Eastern on June 9
        });

        await t.test("a new notify choice replaces the old one and keeps the automatic reminder", async () => {
            const {body} = await add(await h.makeCourse({started: true}));
            await schedule(body.holiday.id, "update", "2099-06-15T12:00:00.000Z");
            await edit(body.holiday.id, {notify: "now"});
            assert.deepEqual((await rows(body.holiday.id)).map(row => [row.event, row.status]),
                [["holiday", "SCHEDULED"], ["holiday_update", "CANCELLED"]]);
        });

        await t.test("a failed message is cleared when a new choice replaces it", async () => {
            const {body} = await add(await h.makeCourse({started: true}));
            await schedule(body.holiday.id, "update", "2099-06-15T12:00:00.000Z");
            const failed = (await rows(body.holiday.id)).at(-1);
            await prisma.notification.update({where: {id: failed.id}, data: {status: "FAILED"}});
            await edit(body.holiday.id, {notify: "now"});
            assert.equal((await rows(body.holiday.id)).at(-1).status, "CANCELLED");
        });

        await t.test("edit with a bad send time changes nothing", async () => {
            const {body} = await add(await h.makeCourse({started: true}));
            const res = await edit(body.holiday.id, {name: "Nope", notify: "later", sendAt: "2000-01-01T00:00:00.000Z"});
            assert.equal(res.status, 400);
            assert.equal((await prisma.holiday.findUnique({where: {id: body.holiday.id}})).name, "Break");
        });

        // ---------- delete ----------
        await t.test("delete removes the holiday, cancels waiting messages and leaves sent ones", async () => {
            const course = await h.makeCourse({started: true});
            const {body} = await add(course);
            await call("POST", `/${body.holiday.id}/notify`, {change: "add", notify: "now"});
            assert.equal((await call("DELETE", `/${body.holiday.id}`)).status, 200);
            assert.equal((await holidaysOf(course)).length, 0);
            assert.deepEqual((await rows(body.holiday.id)).map(row => row.status), ["CANCELLED", "SENT"]);
        });
    } finally {
        await h.stop();
    }
});
