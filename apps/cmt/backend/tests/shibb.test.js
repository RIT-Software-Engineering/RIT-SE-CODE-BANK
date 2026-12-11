import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import { verifiedShibbIdentity } from "../utils/shibbIdentity.js";
import makeShibbSessionRouter from "../routes/shibbSession.js";
import { backfillCmtAccess } from "../utils/cmtAccessBackfill.js";
import { seedDevelopmentUsers } from "../utils/seedUsers.js";
import authMiddleware from "../authMiddleware.js";

test("only the configured institutional verifier and allowlisted session cookies establish identity", async () => {
    let called = 0;
    const options = {endpoint: "https://institution.example/auth/me", cookieNames: ["sso_session"],
        fetchImpl: async (url, init) => {
            called++;
            assert.equal(url, "https://institution.example/auth/me");
            assert.equal(init.headers.Cookie, "sso_session=verified-session");
            assert.equal(init.redirect, "error");
            return Response.json({ok: true, user: {id: "not-stored", email: " STUDENT@RIT.EDU ",
                givenName: "not-stored", affiliations: ["instructor"]}});
        }};
    const request = {headers: {cookie: "cmt_id=not-forwarded; other=private; sso_session=verified-session",
        "x-authenticated-email": "prof@rit.edu"}, body: {user: {email: "prof@rit.edu"}}};
    assert.deepEqual(await verifiedShibbIdentity(request, options), {email: "student@rit.edu"});
    assert.equal(called, 1);
    await assert.rejects(verifiedShibbIdentity({headers: {"x-authenticated-email": "prof@rit.edu"}}, options), error => error.status === 401);
    assert.equal(called, 1);
    for (const endpoint of [undefined, "http://institution.example/me", "https://user:password@institution.example/me"])
        await assert.rejects(verifiedShibbIdentity(request, {...options, endpoint}), error => error.status === 503);
    await assert.rejects(verifiedShibbIdentity(request, {...options, cookieNames: ["cmt_id"]}), error => error.status === 503);
    for (const body of [{ok: false}, {ok: true, user: {}}, {ok: true, user: {email: "invalid"}}])
        await assert.rejects(verifiedShibbIdentity(request, {...options, fetchImpl: async () => Response.json(body)}), error => error.status === 502);
    await assert.rejects(verifiedShibbIdentity(request, {...options, fetchImpl: async () => new Response(null, {status: 401})}), error => error.status === 401);
    await assert.rejects(verifiedShibbIdentity(request, {...options, fetchImpl: async () => {throw new Error("private upstream details");}}),
        error => error.status === 502 && !error.message.includes("private"));
});

test("SSO login ignores submitted identities, rejects CSRF and issues an identity-only secure cookie", async () => {
    const previous = {mode: process.env.CMT_LOGIN_MODE, origin: process.env.CMT_PUBLIC_ORIGIN, secret: process.env.JWT_SECRET};
    process.env.CMT_LOGIN_MODE = "shibb";
    process.env.CMT_PUBLIC_ORIGIN = "https://cmt.example";
    process.env.JWT_SECRET = "fixture-secret-used-only-for-this-test";
    let email = "student@rit.edu";
    let verifications = 0;
    const prisma = {
        professor: {findMany: async () => []},
        student: {findUnique: async ({where}) => where.email === "student@rit.edu" ? {id: "student-id", fname: "Student", email: where.email} : null},
        sectionTA: {findFirst: async () => null}, tBEnrollment: {findFirst: async () => null}, course: {findFirst: async () => null}
    };
    const app = express();
    app.use(express.json());
    app.use("/auth", makeShibbSessionRouter(prisma, {verifyIdentity: async () => {verifications++; return {email};}}));
    const server = app.listen(0, "127.0.0.1");
    await new Promise(resolve => server.once("listening", resolve));
    const url = "http://127.0.0.1:" + server.address().port + "/auth/shibb/session";
    const request = origin => fetch(url, {method: "POST", headers: {"Content-Type": "application/json", ...(origin && {origin})},
        body: JSON.stringify({email: "prof@rit.edu", roles: ["instructor"], canCreateCourses: true})});
    try {
        assert.equal((await request()).status, 403);
        assert.equal((await request("https://attacker.example")).status, 403);
        assert.equal(verifications, 0);
        const response = await request("https://cmt.example");
        assert.equal(response.status, 200);
        assert.deepEqual((await response.json()).user.roles, ["student"]);
        const cookie = response.headers.get("set-cookie");
        assert.match(cookie, /HttpOnly/);
        assert.match(cookie, /Secure/);
        assert.match(cookie, /SameSite=Lax/);
        const claims = jwt.verify(cookie.split(";")[0].slice("cmt_id=".length), process.env.JWT_SECRET, {issuer: "cmt", audience: "cmt"});
        assert.equal(claims.email, "student@rit.edu");
        assert.equal(claims.roles, undefined);
        assert.equal(claims.canCreateCourses, undefined);
        const unsignedSession = {headers: {cookie: "cmt_id=" + jwt.sign({email: "student@rit.edu"}, process.env.JWT_SECRET)}};
        authMiddleware(unsignedSession, {}, () => {});
        assert.equal(unsignedSession.user, null);
        process.env.JWT_SECRET = "dev-secret";
        assert.equal((await request("https://cmt.example")).status, 503);
        process.env.JWT_SECRET = "fixture-secret-used-only-for-this-test";
        email = "unknown@rit.edu";
        assert.equal((await request("https://cmt.example")).status, 403);
        process.env.CMT_LOGIN_MODE = "dev";
        assert.equal((await request("https://cmt.example")).status, 404);
    } finally {
        await new Promise(resolve => server.close(resolve));
        for (const [key, value] of [["CMT_LOGIN_MODE", previous.mode], ["CMT_PUBLIC_ORIGIN", previous.origin], ["JWT_SECRET", previous.secret]])
            if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
});

test("access backfill previews changes, refuses ambiguous profiles, and grants only explicit emails", async () => {
    const rows = {professor: [{id: "prof-id", email: " PROF@RIT.EDU "}], student: [{id: "student-id", email: "student@rit.edu"}]};
    const writes = [];
    const prisma = Object.fromEntries(Object.entries(rows).map(([model, entries]) => [model, {
        findMany: async () => entries,
        update: async args => {writes.push({model, ...args});}
    }]));
    prisma.$transaction = async callback => callback(prisma);
    const preview = await backfillCmtAccess(prisma, {normalize: true, grantEmails: ["prof@rit.edu"]});
    assert.equal(writes.length, 0);
    assert.deepEqual(preview.grants, ["prof-id"]);
    assert.equal(preview.normalizations.length, 1);
    assert.ok(!JSON.stringify(preview).includes("@rit.edu"));
    await backfillCmtAccess(prisma, {apply: true, normalize: true, grantEmails: ["prof@rit.edu"]});
    assert.equal(writes.length, 2);
    assert.equal(writes[1].data.canCreateCourses, true);
    writes.length = 0;
    rows.professor.push({id: "duplicate", email: "prof@rit.edu"});
    await assert.rejects(backfillCmtAccess(prisma, {apply: true, normalize: true, grantEmails: ["prof@rit.edu"]}), error => error.status === 409);
    assert.equal(writes.length, 0);
});

test("development seeding applies dev-users.json course-creation permission to new and existing rows", async () => {
    const calls = [];
    const prisma = {professor: {upsert: async args => {calls.push(args);}}};
    const fixture = {uid: "fixture", email: "PROF@RIT.EDU", roles: ["instructor"], givenName: "Professor", sn: "Fixture"};
    await seedDevelopmentUsers(prisma, [fixture, {...fixture, canCreateCourses: false}]);
    assert.equal(calls[0].create.canCreateCourses, true);
    assert.equal(calls[0].update.canCreateCourses, true);
    assert.equal(calls[0].where.email, "prof@rit.edu");
    assert.equal(calls[1].create.canCreateCourses, false);
    assert.equal(calls[1].update.canCreateCourses, false);
});
