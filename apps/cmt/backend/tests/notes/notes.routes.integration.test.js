import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import express from "express";
import { PrismaClient } from "../../prisma/generated/client/index.js";
import notesRouter from "../../routes/notes.js";

test("notes routes: validation and access", {skip: !process.argv.includes("--database")}, async t => {
    const prisma = new PrismaClient();
    const uid = randomUUID();
    const strangerUid = randomUUID();
    const courseIds = [];
    let server;

    const app = express();
    app.use(express.json());
    app.use((req, res, next) => {
        const user = req.get("x-test-user");
        if (user) req.user = {uid: user};
        next();
    });
    app.use("/notes", notesRouter);

    const call = async (method, path, body, user = uid) => {
        const response = await fetch(`http://127.0.0.1:${server.address().port}/notes${path}`, {
            method,
            headers: {"content-type": "application/json", ...(user ? {"x-test-user": user} : {})},
            body: body === undefined ? undefined : JSON.stringify(body),
        });
        return {status: response.status, body: await response.json().catch(() => null)};
    };

    const makeCourse = async (section, withExec = true) => {
        const course = await prisma.course.create({data: {
            professorId: uid, name: "Notes route fixture", classId: "TEST", color: "#0484c9", section,
            workflowId: randomUUID(), workflowStateId: randomUUID(),
            ...(withExec ? {execWorkflowId: randomUUID(), execWorkflowStateId: randomUUID()} : {}),
        }});
        courseIds.push(course.id);
        return course;
    };

    try {
        server = await new Promise(resolve => { const s = app.listen(0, () => resolve(s)); });
        await prisma.professor.create({data: {id: uid, fname: "Notes", lname: "Fixture", email: `${uid}@example.invalid`}});
        await prisma.professor.create({data: {id: strangerUid, fname: "Other", lname: "Person", email: `${strangerUid}@example.invalid`}});
        const course = await makeCourse("01");
        const noExec = await makeCourse("02", false);

        const post = (body, id = course.id, user) => call("POST", `/course/${id}`, body, user);
        const put = (body, id = course.id, user) => call("PUT", `/course/${id}/some-note`, body, user);
        const patch = (body, id = course.id, user) => call("PATCH", `/course/${id}/some-note`, body, user);

        // ---------- access, for every route ----------
        const routes = [
            ["GET", "/course/ID"], ["POST", "/course/ID"], ["PUT", "/course/ID/n"], ["PATCH", "/course/ID/n"],
            ["POST", "/course/ID/n/approve"], ["POST", "/course/ID/n/unapprove"],
        ];

        await t.test("every route refuses someone who is not logged in", async () => {
            for (const [method, path] of routes) {
                const body = method === "GET" ? undefined : {text: "x", status: "done"};
                const res = await call(method, path.replace("ID", `${course.id}`), body, null);
                assert.equal(res.status, 401, `${method} ${path}`);
            }
        });

        await t.test("every route says 'not found' for someone else's course", async () => {
            for (const [method, path] of routes) {
                const body = method === "GET" ? undefined : {text: "x", status: "done"};
                const res = await call(method, path.replace("ID", `${course.id}`), body, strangerUid);
                assert.equal(res.status, 404, `${method} ${path}`);
                assert.equal(res.body.error, "Course not found");
            }
        });

        await t.test("every route says 'not found' for a course that does not exist", async () => {
            for (const [method, path] of routes) {
                const body = method === "GET" ? undefined : {text: "x", status: "done"};
                const res = await call(method, path.replace("ID", String(999999999)), body);
                assert.equal(res.status, 404, `${method} ${path}`);
            }
        });

        await t.test("a course id that is not a number is a clean 400/404, never a 500", async () => {
            for (const [method, path] of routes) {
                const body = method === "GET" ? undefined : {text: "x", status: "done"};
                const res = await call(method, path.replace("ID", "abc"), body);
                assert.ok([400, 404].includes(res.status), `${method} ${path} gave ${res.status}`);
            }
        });

        await t.test("every route refuses a course with no execution workflow", async () => {
            for (const [method, path] of routes) {
                const body = method === "GET" ? undefined : {text: "x", status: "done"};
                const res = await call(method, path.replace("ID", String(noExec.id)), body);
                assert.equal(res.status, 400, `${method} ${path}`);
                assert.equal(res.body.error, "Course does not have an active workflow state");
            }
        });

        // ---------- POST: text ----------
        await t.test("POST: missing, blank or non-string text is refused", async () => {
            for (const text of [undefined, null, "", "   ", 5, {}, []]) {
                const res = await post({text});
                assert.equal(res.status, 400, JSON.stringify(text));
                assert.equal(res.body.error, "Missing text for note");
            }
        });

        await t.test("POST: a body with no JSON at all is refused, not a crash", async () => {
            const res = await post(undefined);
            assert.equal(res.status, 400);
        });

        await t.test("POST: text over 2000 characters is refused", async () => {
            const res = await post({text: "x".repeat(2001)});
            assert.equal(res.status, 400);
            assert.equal(res.body.error, "Text for note is too long");
        });

        // ---------- POST: due date ----------
        await t.test("POST: a due date in the wrong shape is refused", async () => {
            for (const dueAt of ["", "2999-01-01", "2999-01-01 09:00", "2999-01-01T09:00:00", 12345, {}]) {
                const res = await post({text: "x", dueAt});
                assert.equal(res.status, 400, JSON.stringify(dueAt));
                assert.equal(res.body.error, "Invalid due date format");
            }
        });

        await t.test("POST: a due date that is not a real day or time is a 400, not a 500", async () => {
            for (const dueAt of ["2999-02-30T10:00", "2999-13-01T10:00", "2999-01-01T09:99", "2999-01-01T25:00", "2999-99-99T99:99"]) {
                const res = await post({text: "x", dueAt});
                assert.equal(res.status, 400, dueAt);
                assert.equal(res.body.error, "Invalid due date format");
            }
        });

        await t.test("POST: a due date in the past is refused", async () => {
            const res = await post({text: "x", dueAt: "2000-01-01T09:00"});
            assert.equal(res.status, 400);
            assert.equal(res.body.error, "Due date cannot be in the past");
        });

        await t.test("POST: a text problem is reported before a due date problem", async () => {
            const res = await post({text: "  ", dueAt: "nonsense"});
            assert.equal(res.body.error, "Missing text for note");
        });

        // ---------- PATCH ----------
        await t.test("PATCH: an unknown status is refused", async () => {
            for (const status of [undefined, null, "", "deleted", "DONE", 5, ["done"]]) {
                const res = await patch({status});
                assert.equal(res.status, 400, JSON.stringify(status));
                assert.equal(res.body.error, "Invalid status");
            }
        });

        await t.test("PATCH: a request with no body is refused, not a crash", async () => {
            assert.equal((await patch(undefined)).status, 400);
        });

        // ---------- PUT ----------
        await t.test("PUT: nothing to update is refused", async () => {
            const res = await put({});
            assert.equal(res.status, 400);
            assert.equal(res.body.error, "Nothing to update");
        });

        await t.test("PUT: blank or non-string text is refused", async () => {
            for (const text of ["", "   ", 5, null, {}]) {
                const res = await put({text});
                assert.equal(res.status, 400, JSON.stringify(text));
                assert.equal(res.body.error, "Missing text for note");
            }
        });

        await t.test("PUT: text over 2000 characters is refused", async () => {
            const res = await put({text: "x".repeat(2001)});
            assert.equal(res.status, 400);
            assert.equal(res.body.error, "Text for note is too long");
        });
    } finally {
        server?.close();
        await prisma.course.deleteMany({where: {id: {in: courseIds}}});
        await prisma.professor.deleteMany({where: {id: {in: [uid, strangerUid]}}});
        await prisma.$disconnect();
    }
});