import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import express from "express";
import { PrismaClient } from "../prisma/generated/client/index.js";
import makeInAppNoticeRouter from "../routes/inAppNotice.js";

test("in-app notice routes: ownership, read and hide", {skip: !process.argv.includes("--database")}, async t => {
    const prisma = new PrismaClient();
    const ownerId = randomUUID();
    const strangerId = randomUUID();
    const ownerEmail = `${ownerId}@example.invalid`;
    const strangerEmail = `${strangerId}@example.invalid`;
    let server;

    const app = express();
    app.use((req, _res, next) => {
        const email = req.get("x-test-user");
        if (email) req.user = {email, roles: ["instructor"]};
        next();
    });
    app.use("/notices", makeInAppNoticeRouter(prisma));

    const call = async (method, path, user = ownerEmail) => {
        const response = await fetch(`http://127.0.0.1:${server.address().port}/notices${path}`, {
            method, headers: user ? {"x-test-user": user} : {},
        });
        return {status: response.status, body: await response.json().catch(() => null)};
    };

    const minutesAgo = minutes => new Date(Date.now() - minutes * 60 * 1000);
    const makeNotice = (userId, fields = {}) => prisma.inAppNotice.create({data: {
        userId, courseId: 1, type: "confirmation", message: "Notice route fixture", link: "courses/1", ...fields,
    }});

    try {
        server = await new Promise(resolve => { const s = app.listen(0, () => resolve(s)); });
        await prisma.professor.create({data: {id: ownerId, fname: "Notice", lname: "Owner", email: ownerEmail}});
        await prisma.professor.create({data: {id: strangerId, fname: "Notice", lname: "Stranger", email: strangerEmail}});

        // owner: oldest unread, middle read, newest unread, plus one hidden. stranger: one unread.
        const oldest = await makeNotice(ownerId, {createdAt: minutesAgo(30)});
        const middle = await makeNotice(ownerId, {createdAt: minutesAgo(20), readAt: minutesAgo(10)});
        const newest = await makeNotice(ownerId, {createdAt: minutesAgo(5)});
        const hidden = await makeNotice(ownerId, {createdAt: minutesAgo(1), hiddenAt: minutesAgo(1)});
        const others = await makeNotice(strangerId);

        await t.test("every route refuses someone who is not logged in", async () => {
            for (const [method, path] of [["GET", "/"], ["PATCH", `/${oldest.id}/read`], ["PATCH", `/${oldest.id}/hide`], ["POST", "/read-all"]]) {
                assert.equal((await call(method, path, null)).status, 401, `${method} ${path}`);
            }
        });

        await t.test("list: newest first, only this user's, hidden left out, unread counted", async () => {
            const res = await call("GET", "/");
            assert.equal(res.status, 200);
            assert.deepEqual(res.body.notices.map(n => n.id), [newest.id, middle.id, oldest.id]);
            assert.equal(res.body.unreadCount, 2);
            assert.ok(!res.body.notices.some(n => n.id === hidden.id || n.id === others.id));
        });

        await t.test("list: limit is respected", async () => {
            const res = await call("GET", "/?limit=2");
            assert.deepEqual(res.body.notices.map(n => n.id), [newest.id, middle.id]);
        });

        await t.test("someone else's notice is 'not found' and is left untouched", async () => {
            for (const action of ["read", "hide"]) {
                const res = await call("PATCH", `/${oldest.id}/${action}`, strangerEmail);
                assert.equal(res.status, 404, action);
            }
            const row = await prisma.inAppNotice.findUnique({where: {id: oldest.id}});
            assert.equal(row.readAt, null);
            assert.equal(row.hiddenAt, null);
        });

        await t.test("a bad id is a 400, a missing id is a 404", async () => {
            assert.equal((await call("PATCH", "/abc/read")).status, 400);
            assert.equal((await call("PATCH", "/999999999/read")).status, 404);
        });

        await t.test("read: marks it read, lowers the unread count, and is safe to repeat", async () => {
            const first = await call("PATCH", `/${oldest.id}/read`);
            assert.equal(first.status, 200);
            assert.ok(first.body.notice.readAt);

            const again = await call("PATCH", `/${oldest.id}/read`);
            assert.equal(again.body.notice.readAt, first.body.notice.readAt);

            assert.equal((await call("GET", "/")).body.unreadCount, 1);
        });

        await t.test("hide: leaves the list but the row stays", async () => {
            const res = await call("PATCH", `/${middle.id}/hide`);
            assert.equal(res.status, 200);
            assert.ok(res.body.notice.hiddenAt);

            const list = await call("GET", "/");
            assert.ok(!list.body.notices.some(n => n.id === middle.id));
            assert.ok(await prisma.inAppNotice.findUnique({where: {id: middle.id}}));
        });

        await t.test("read-all: only this user's visible unread notices", async () => {
            const res = await call("POST", "/read-all");
            assert.equal(res.status, 200);
            assert.equal(res.body.updated, 1);

            assert.equal((await call("GET", "/")).body.unreadCount, 0);
            assert.equal((await prisma.inAppNotice.findUnique({where: {id: hidden.id}})).readAt, null);
            assert.equal((await prisma.inAppNotice.findUnique({where: {id: others.id}})).readAt, null);
        });
    } finally {
        await prisma.inAppNotice.deleteMany({where: {userId: {in: [ownerId, strangerId]}}});
        await prisma.professor.deleteMany({where: {id: {in: [ownerId, strangerId]}}});
        await prisma.$disconnect();
        if (server) await new Promise(resolve => server.close(resolve));
    }
});