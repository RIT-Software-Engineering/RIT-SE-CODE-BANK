import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import authMiddleware from "../authMiddleware.js";
import makeAuthRouter from "../routes/auth.js";
import { databaseAuthorization } from "../utils/cmtIdentity.js";

export function identityFixture() {
    const students = new Map([["student@rit.edu", {id: "student-id", email: "student@rit.edu", fname: "Student", lname: "Fixture"}]]);
    const professors = new Map([["prof@rit.edu", {id: "prof-id", email: "prof@rit.edu", fname: "Professor", lname: "Fixture", canCreateCourses: true}]]);
    const state = {students, professors, owner: null, instructor: null, ta: null, enrolled: null};
    const prisma = {
        professor: {findMany: async ({where}) => professors.has(where.email) ? [professors.get(where.email)] : []},
        student: {findUnique: async ({where}) => students.get(where.email) || null},
        sectionInstructor: {findFirst: async ({where}) => where.professorId === state.instructor ? {id: 2} : null},
        sectionTA: {findFirst: async ({where}) => where.studentProfileId === state.ta ? {id: 3} : null},
        tBEnrollment: {findFirst: async ({where}) => where.studentProfileId === state.enrolled ? {id: 4} : null},
        course: {findFirst: async ({where}) => {
            if (where.professorId) return where.professorId === state.owner ? {id: 1} : null;
            return where.OR.some(clause => clause.professorId === state.owner && state.owner ||
                clause.instructors?.some.professorId === state.instructor && state.instructor ||
                clause.teachingAssistants?.some.studentProfileId === state.ta && state.ta) ? {id: 1} : null;
        }}
    };
    return {prisma, state};
}

test("CMT session roles come from the database, independently of token claims", async t => {
    const {prisma, state} = identityFixture();
    const app = express();
    app.use(authMiddleware, databaseAuthorization(prisma));
    app.use("/api/cmt/auth", makeAuthRouter(prisma, {allowedOrigins: ["http://localhost:3010"]}));
    app.get("/api/health", (_req, res) => res.json({status: "OK"}));
    const server = app.listen(0, "127.0.0.1");
    await new Promise(resolve => server.once("listening", resolve));
    const base = "http://127.0.0.1:" + server.address().port + "/api/cmt/auth";
    const token = (identity, options) => jwt.sign(identity, process.env.JWT_SECRET || "dev-secret", options);
    const request = (identity, options, headers = {}) => fetch(base + "/me?email=prof@rit.edu&roles=instructor", {
        headers: {...headers, ...(identity && {cookie: "cmt_id=" + token(identity, options)})}
    });
    try {
        await t.test("missing, expired, invalid and header-only identities fail closed", async () => {
            assert.equal((await request(null, null, {"X-Authenticated-Email": "prof@rit.edu"})).status, 401);
            assert.equal((await request({email: "student@rit.edu"}, {expiresIn: -1})).status, 401);
            assert.equal((await fetch(base + "/me", {headers: {cookie: "cmt_id=invalid"}})).status, 401);
            assert.equal((await request({email: "unknown@rit.edu", roles: ["professor"]})).status, 403);
        });
        await t.test("email-only identities resolve existing profiles without creating or renaming them", async () => {
            const response = await request({email: "  STUDENT@RIT.EDU ", givenName: "Untrusted name", studentProfileId: "forged"}, {expiresIn: "1h"});
            assert.equal(response.status, 200);
            assert.equal(response.headers.get("cache-control"), "private, no-store");
            const {user} = await response.json();
            assert.equal(user.email, "student@rit.edu");
            assert.equal(user.name, "Student Fixture");
            assert.equal(user.studentProfileId, "student-id");
            assert.deepEqual(user.roles, ["student"]);
            assert.equal(user.canCreateCourses, false);
            assert.ok(user.expiresInMs > 3500000 && user.expiresInMs <= 3600000);
            assert.equal(state.students.size, 1);
            assert.equal(user.affiliations, undefined);
        });
        await t.test("faculty eligibility exists before a course and ignores JWT role downgrades", async () => {
            const {user} = await (await request({email: "prof@rit.edu", roles: ["student"]})).json();
            assert.equal(user.canCreateCourses, true);
            assert.equal(user.hasInstructorAccess, true);
            assert.equal(user.hasTeachingAccess, false);
            assert.deepEqual(user.roles, ["instructor"]);
        });
        await t.test("a legacy professor record and forged claims do not grant authoring", async () => {
            state.professors.set("student@rit.edu", {id: "legacy-id", email: "student@rit.edu", canCreateCourses: false});
            const {user} = await (await request({email: "student@rit.edu", roles: ["instructor"], canCreateCourses: true})).json();
            assert.equal(user.canCreateCourses, false);
            assert.equal(user.hasInstructorAccess, false);
            assert.deepEqual(user.roles, ["student"]);
        });
        await t.test("TA and instructor assignments update with the same cookie", async () => {
            const headers = {cookie: "cmt_id=" + token({email: "student@rit.edu"})};
            state.ta = state.enrolled = "student-id";
            let user = (await (await fetch(base + "/me", {headers})).json()).user;
            assert.deepEqual(user.roles, ["student", "ta"]);
            assert.equal(user.hasTeachingAccess, true);
            assert.equal(user.hasEnrollment, true);
            state.instructor = "legacy-id";
            user = (await (await fetch(base + "/me", {headers})).json()).user;
            assert.equal(user.hasInstructorAccess, true);
            assert.equal(user.canCreateCourses, false);
            state.ta = state.instructor = null;
            user = (await (await fetch(base + "/me", {headers})).json()).user;
            assert.equal(user.hasTeachingAccess, false);
            assert.equal(user.hasInstructorAccess, false);
            assert.equal(user.hasEnrollment, true);
        });
        await t.test("course ownership remains valid when course creation is revoked", async () => {
            state.owner = "prof-id";
            state.professors.get("prof@rit.edu").canCreateCourses = false;
            const {user} = await (await request({email: "prof@rit.edu"})).json();
            assert.equal(user.canCreateCourses, false);
            assert.equal(user.hasInstructorAccess, true);
            state.owner = null;
            assert.equal((await request({email: "prof@rit.edu"})).status, 403);
            assert.equal((await fetch("http://127.0.0.1:" + server.address().port + "/api/health", {
                headers: {cookie: "cmt_id=" + token({email: "prof@rit.edu"})}
            })).status, 200);
        });
        await t.test("logout is available to revoked users and checks origin", async () => {
            const headers = {cookie: "cmt_id=" + token({email: "prof@rit.edu"})};
            assert.equal((await fetch(base + "/logout", {method: "POST", headers})).status, 403);
            const response = await fetch(base + "/logout", {method: "POST", headers: {...headers, origin: "http://localhost:3010"}});
            assert.equal(response.status, 204);
            assert.match(response.headers.get("set-cookie"), /HttpOnly/);
            assert.match(response.headers.get("set-cookie"), /Expires=Thu, 01 Jan 1970/);
        });
        await t.test("database errors do not expose internal details", async () => {
            prisma.student.findUnique = async () => {throw new Error("private information");};
            const response = await request({email: "student@rit.edu"});
            assert.equal(response.status, 500);
            assert.deepEqual(await response.json(), {error: "Unable to verify session"});
        });
    } finally {await new Promise(resolve => server.close(resolve));}
});
