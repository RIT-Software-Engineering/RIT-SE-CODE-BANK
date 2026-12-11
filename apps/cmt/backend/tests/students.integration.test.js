import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import { PrismaClient } from "../prisma/generated/client/index.js";
import authMiddleware from "../authMiddleware.js";
import { databaseAuthorization } from "../utils/cmtIdentity.js";
import requireInstructor from "../middleware/requireInstructor.js";
import makeStudentRouter from "../routes/students.js";
import makeAuthRouter from "../routes/auth.js";
import makeTeamBuilderRouter from "../routes/teamBuilder.js";
import { backfillStudents } from "../utils/studentBackfill.js";
import { seedDevelopmentUsers } from "../utils/seedUsers.js";

test("minimal student profiles, roster compatibility, authenticated access and backfill", {
    skip: !process.argv.includes("--database")
}, async t => {
    const prisma = new PrismaClient();
    const uid = randomUUID();
    const otherUid = randomUUID();
    const email = `student-${uid}@rit.edu`;
    const otherEmail = `other-${uid}@rit.edu`;
    const taEmail = `ta-${uid}@rit.edu`;
    const partialEmail = `partial-${uid}@rit.edu`;
    const backfillEmail = `backfill-${uid}@rit.edu`;
    const conflictEmail = `conflict-${uid}@rit.edu`;
    const legacyEmailA = `legacy-a-${uid}@rit.edu`;
    const legacyEmailB = `legacy-b-${uid}@rit.edu`;
    const studentEmails = [email, otherEmail, taEmail, partialEmail, backfillEmail, conflictEmail, legacyEmailA, legacyEmailB];
    let server;
    const cookie = user => `cmt_id=${jwt.sign(user, process.env.JWT_SECRET || "dev-secret")}`;
    const instructor = {uid, email: `prof-${uid}@rit.edu`, roles: ["instructor"]};
    const student = {uid: `student-${uid}`, email, givenName: "Student", sn: "Fixture", roles: ["student"]};
    try {
        for (const user of [instructor, {uid: otherUid, email: `prof-${otherUid}@rit.edu`}]) {
            await prisma.professor.create({data: {id: user.uid, email: user.email, fname: "Instructor", lname: "Fixture", canCreateCourses: true}});
        }
        await prisma.student.createMany({data: [
            {email, fname: "Student", lname: "Fixture"},
            {email: otherEmail}, {email: taEmail, fname: "TA", lname: "Fixture"}
        ]});
        const courses = [];
        for (let index = 0; index < 5; index++) courses.push(await prisma.course.create({data: {
            professorId: index === 4 ? otherUid : uid, name: "Student integration fixture", classId: "TEST", color: "#0484c9",
            section: String(index + 1), workflowId: randomUUID(), workflowStateId: randomUUID()
        }}));
        const [courseA, courseB, courseC, courseD, otherCourse] = courses;
        const legacy = await prisma.tBEnrollment.create({data: {
            courseId: courseA.id, studentId: "legacy-fixture-id", email: email.toUpperCase(), firstName: "Student", lastName: "Fixture"
        }});
        const published = await prisma.tBTeamSet.create({data: {
            name: "Published fixture", courseId: courseA.id, createdByProfessorId: uid, status: "PUBLISHED",
            teams: {create: {name: "Team 1", members: {create: {enrollmentId: legacy.id, role: "Member"}}}}
        }});
        const membership = await prisma.tBMember.findFirst({where: {enrollmentId: legacy.id}});
        const app = express();
        app.use(express.json());
        app.use(authMiddleware);
        app.use(databaseAuthorization(prisma));
        app.use("/api/cmt/auth", makeAuthRouter(prisma));
        app.use("/api/cmt/students", makeStudentRouter(prisma));
        app.use("/api/cmt/team-builder", requireInstructor, makeTeamBuilderRouter(prisma));
        for (const route of ["course", "session", "resources", "workflow"])
            app.use(`/api/cmt/${route}`, requireInstructor, (_req, res) => res.json({instructorOnly: true}));
        app.use((error, _req, res, next) => {void next; res.status(error.status || 500).json({error: error.userFacingMessage || "Request failed"});});
        server = app.listen(0, "127.0.0.1");
        await new Promise(resolve => server.once("listening", resolve));
        const base = `http://127.0.0.1:${server.address().port}/api/cmt`;
        const request = (url, user = student, options = {}) => fetch(`${base}${url}`, {
            ...options, headers: {...options.headers, ...(user && {cookie: cookie(user)})}
        });
        const upload = (courseId, csv, user = instructor) => {
            const body = new FormData();
            body.append("file", new Blob([csv], {type: "text/csv"}), "roster.csv");
            return request(`/team-builder/courses/${courseId}/roster`, user, {method: "POST", body});
        };

        await t.test("session lookup reuses the canonical profile without creating enrollments", async () => {
            const count = await prisma.tBEnrollment.count({where: {courseId: {in: courses.map(course => course.id)}}});
            const response = await request("/auth/me?studentProfileId=not-trusted");
            assert.equal(response.status, 200);
            assert.equal(response.headers.get("cache-control"), "private, no-store");
            const body = await response.json();
            const profile = await prisma.student.findUnique({where: {email}});
            assert.equal(body.user.studentProfileId, profile.id);
            assert.equal(await prisma.tBEnrollment.count({where: {courseId: {in: courses.map(course => course.id)}}}), count);
            assert.equal((await request("/auth/me", instructor)).status, 200);
        });

        await t.test("simultaneous session lookups reuse the pre-provisioned student profile", async () => {
            const ta = {...student, email: taEmail, uid: `ta-${uid}`, roles: ["ta"]};
            const responses = await Promise.all(Array.from({length: 8}, () => request("/auth/me", ta)));
            assert.ok(responses.every(response => response.status === 200));
            const bodies = await Promise.all(responses.map(response => response.json()));
            assert.equal(new Set(bodies.map(body => body.user.studentProfileId)).size, 1);
            assert.equal(await prisma.student.count({where: {email: taEmail}}), 1);
        });

        await t.test("email-based imports preserve legacy enrollment/team IDs and do not collect new university IDs", async () => {
            const csv = `\uFEFFemail,firstName,lastName,studentId\n${email.toUpperCase()},Student,Fixture,DO-NOT-STORE`;
            for (let index = 0; index < 2; index++) {
                const response = await upload(courseA.id, csv);
                assert.equal(response.status, 200);
                assert.equal((await response.json()).roster[0].id, legacy.id);
            }
            assert.equal((await upload(courseB.id, csv)).status, 200);
            const profile = await prisma.student.findUnique({where: {email}});
            assert.deepEqual(Object.keys(profile).sort(), ["email", "fname", "id", "lname"]);
            assert.notEqual(profile.id, student.uid);
            const rows = await prisma.tBEnrollment.findMany({where: {studentProfileId: profile.id}});
            assert.equal(rows.length, 2);
            assert.equal(rows.find(row => row.courseId === courseA.id).studentId, "legacy-fixture-id");
            assert.equal(rows.find(row => row.courseId === courseB.id).studentId, null);
            assert.equal((await prisma.tBMember.findUnique({where: {id: membership.id}})).enrollmentId, legacy.id);
        });

        await t.test("instructors can list a course's enrolled students, and only those fields", async () => {
            const response = await request(`/team-builder/courses/${courseB.id}/students`, instructor);
            assert.equal(response.status, 200);
            const {students} = await response.json();
            assert.deepEqual(students.map(row => row.email), [email]);
            assert.deepEqual(Object.keys(students[0]).sort(), ["email", "firstName", "id", "lastName"]);
            assert.equal((await request(`/team-builder/courses/${otherCourse.id}/students`, instructor)).status, 403);
            assert.equal((await request("/team-builder/courses/abc/students", instructor)).status, 400);
            assert.equal((await request(`/team-builder/courses/${courseB.id}/students`, student)).status, 403);
        });

        await t.test("existing team generation and publication work with email-only enrollments", async () => {
            const response = await request(`/team-builder/courses/${courseB.id}/teamsets`, instructor, {
                method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({name: "Email-only fixture", teamSize: 4})
            });
            assert.equal(response.status, 200);
            const teamSet = await response.json();
            assert.equal(teamSet.teams[0].members[0].enrollment.email, email);
            assert.equal(teamSet.teams[0].members[0].enrollment.studentId, null);
            assert.equal((await request(`/team-builder/teamsets/${teamSet.id}/publish`, instructor, {method: "PATCH"})).status, 200);
            assert.equal((await (await request("/students/me/teams")).json()).memberships.length, 2);
            assert.equal((await request(`/team-builder/teamsets/${teamSet.id}/unpublish`, instructor, {method: "PATCH"})).status, 200);
        });

        await t.test("invalid emails and conflicting names roll back the entire import", async () => {
            assert.equal((await upload(courseB.id, "studentId,firstName\nunused,Student")).status, 400);
            assert.equal((await upload(courseB.id, "email\nexternal@example.invalid")).status, 400);
            const conflict = await upload(courseB.id, `email,firstName\n${partialEmail},Temporary\n${email},Conflicting`);
            assert.equal(conflict.status, 409);
            assert.equal(await prisma.student.findUnique({where: {email: partialEmail}}), null);
            assert.equal((await upload(otherCourse.id, `email\n${email}`)).status, 403);
            assert.equal((await upload(courseA.id, `email\n${otherEmail}`, student)).status, 403);
        });

        await t.test("self endpoints expose only the signed-in student's enrolled sections and published teams", async () => {
            assert.equal((await request("/students/me", null)).status, 401);
            assert.equal((await request("/students/me", instructor)).status, 403);
            const self = await (await request(`/students/me?email=${otherEmail}`)).json();
            assert.equal(self.student.email, email);
            assert.equal((await request("/students/me/courses")).headers.get("cache-control"), "private, no-store");
            assert.deepEqual(Object.keys(self.student).sort(), ["email", "fname", "id", "lname"]);
            const enrolled = await (await request("/students/me/courses")).json();
            assert.deepEqual(enrolled.enrollments.map(row => row.course.id).sort((a, b) => a - b), [courseA.id, courseB.id]);
            assert.ok(enrolled.enrollments.every(row => !Object.hasOwn(row.course, "workflowStateId")));
            assert.equal((await (await request("/students/me/teams")).json()).memberships.length, 1);
            await prisma.tBTeamSet.update({where: {id: published.id}, data: {status: "DRAFT"}});
            assert.equal((await (await request("/students/me/teams")).json()).memberships.length, 0);
            await prisma.tBTeamSet.update({where: {id: published.id}, data: {status: "PUBLISHED"}});
            await prisma.tBTeamSet.update({where: {id: published.id}, data: {status: "ARCHIVED"}});
            assert.equal((await (await request("/students/me/teams")).json()).memberships.length, 0);
            await prisma.tBTeamSet.update({where: {id: published.id}, data: {status: "PUBLISHED"}});
            await prisma.course.update({where: {id: courseA.id}, data: {active: false}});
            assert.equal((await (await request("/students/me/teams")).json()).memberships.length, 0);
            assert.equal((await (await request("/students/me/courses")).json()).enrollments.length, 1);
            await prisma.course.update({where: {id: courseA.id}, data: {active: true}});
            await prisma.course.update({where: {id: courseA.id}, data: {isTemplate: true}});
            assert.equal((await (await request("/students/me/teams")).json()).memberships.length, 0);
            assert.equal((await (await request("/students/me/courses")).json()).enrollments.length, 1);
            await prisma.course.update({where: {id: courseA.id}, data: {isTemplate: false}});
            const other = {...student, uid: otherUid, email: otherEmail};
            assert.deepEqual((await (await request("/students/me/courses", other)).json()).enrollments, []);
            assert.deepEqual((await (await request("/students/me/teams", other)).json()).memberships, []);
        });

        await t.test("MyCourses exports enroll students who then see only their course's published schedule", async () => {
            const courseE = await prisma.course.create({data: {
                professorId: uid, name: "Schedule fixture", classId: "SWEN-SCHED", color: "#0484c9", section: "9",
                days: "MWF", startDate: "2026-08-24", workflowId: randomUUID(), workflowStateId: randomUUID()
            }});
            const later = await prisma.session.create({data: {courseId: courseE.id, sessionNum: 2, date: "2026-08-26", canceled: true}});
            const first = await prisma.session.create({data: {courseId: courseE.id, sessionNum: 1, date: "2026-08-24", teachingWeek: 1}});
            const block = await prisma.sessionBlock.create({data: {sessionId: first.id, name: "Intro lecture", status: "COMPLETED"}});
            await prisma.sessionMaterial.createMany({data: [
                {sessionId: first.id, sessionNum: 1, blockId: block.id, type: "Slides", label: "Week 1 slides"},
                {sessionId: first.id, sessionNum: 1, type: "Personal Notes", label: "PRIVATE instructor note"},
                {sessionId: first.id, sessionNum: 1, type: "Reading", label: "Retired reading", active: false}
            ]});

            const csv = "﻿Name,Pronouns,UserName,Email,Role,LastAccessed\n" +
                `"Fixture, Student",they/them,sf0001,${email.toUpperCase()},Student,2026-12-01\n` +
                `"Owner, Prof",,po0001,prof-${uid}@rit.edu,Instructor,\n`;
            const response = await upload(courseE.id, csv);
            assert.equal(response.status, 200);
            const result = await response.json();
            assert.equal(result.count, 1);
            assert.equal(result.skipped, 1);
            assert.ok(!JSON.stringify(await prisma.student.findUnique({where: {email}})).includes("they/them"));

            const enrolled = await (await request("/students/me/courses")).json();
            assert.ok(enrolled.enrollments.some(row => row.course.id === courseE.id));
            const scheduleResponse = await request(`/students/me/courses/${courseE.id}/schedule`);
            assert.equal(scheduleResponse.status, 200);
            assert.equal(scheduleResponse.headers.get("cache-control"), "private, no-store");
            const schedule = await scheduleResponse.json();
            assert.equal(schedule.course.classId, "SWEN-SCHED");
            assert.equal(schedule.course.days, "MWF");
            assert.deepEqual(schedule.sessions.map(session => session.id), [first.id, later.id]);
            assert.equal(schedule.sessions[1].canceled, true);
            assert.deepEqual(schedule.sessions[0].blocks, [{id: block.id, name: "Intro lecture"}]);
            assert.deepEqual(schedule.sessions[0].material.map(item => item.label), ["Week 1 slides"]);
            assert.ok(!JSON.stringify(schedule).includes("PRIVATE"));

            for (const url of [`/students/me/courses/${otherCourse.id}/schedule`, "/students/me/courses/not-a-number/schedule"])
                assert.equal((await request(url)).status, 404);
            assert.equal((await request(`/students/me/courses/${courseE.id}/schedule`, {...student, uid: otherUid, email: otherEmail})).status, 404);
            for (const data of [{active: false}, {isTemplate: true}]) {
                await prisma.course.update({where: {id: courseE.id}, data});
                assert.equal((await request(`/students/me/courses/${courseE.id}/schedule`)).status, 404);
                await prisma.course.update({where: {id: courseE.id}, data: {active: true, isTemplate: false}});
            }
        });

        await t.test("student/TA sessions cannot reach instructor APIs even with a legacy Professor row", async () => {
            await prisma.professor.create({data: {id: student.uid, email, fname: "Old", lname: "Fixture"}});
            for (const url of ["/course", "/session", "/resources", "/workflow", "/team-builder"]) {
                assert.equal((await request(url)).status, 403);
                assert.equal((await request(url, null)).status, 401);
                assert.equal((await request(url, instructor)).status, 200);
            }
            const ta = {...student, uid: `ta-${uid}`, email: taEmail, roles: ["ta"]};
            assert.equal((await request("/students/me", ta)).status, 200);
            assert.equal((await request("/course", ta)).status, 403);
        });

        await t.test("backfill previews, preserves existing links, and reports conflicting records without identity data", async () => {
            const safe = [];
            for (const course of [courseC, courseD]) safe.push(await prisma.tBEnrollment.create({data: {
                courseId: course.id, email: backfillEmail, firstName: "Backfill", lastName: "Fixture"
            }}));
            for (const [index, course] of [courseC, courseD].entries()) await prisma.tBEnrollment.create({data: {
                courseId: course.id, email: conflictEmail, firstName: index ? "Different" : "Original"
            }});
            await prisma.tBEnrollment.create({data: {courseId: courseC.id, studentId: `missing-${uid}`}});
            for (const [index, course] of [courseC, courseD].entries()) await prisma.tBEnrollment.create({data: {
                courseId: course.id, email: index ? legacyEmailB : legacyEmailA, studentId: `ambiguous-${uid}`
            }});
            const enrollmentIds = (await prisma.tBEnrollment.findMany({
                where: {courseId: {in: courses.map(course => course.id)}}, select: {id: true}
            })).map(row => row.id);
            const before = await prisma.student.count();
            const preview = await backfillStudents(prisma, {enrollmentIds});
            assert.equal(await prisma.student.count(), before);
            assert.ok(preview.wouldLink >= 2);
            assert.ok(preview.issues.length >= 3);
            const report = await backfillStudents(prisma, {apply: true, enrollmentIds});
            assert.ok(report.linked >= 2);
            const linked = await prisma.tBEnrollment.findMany({where: {id: {in: safe.map(row => row.id)}}});
            assert.ok(linked.every(row => row.studentProfileId === linked[0].studentProfileId && row.studentProfileId));
            assert.equal(await prisma.student.findUnique({where: {email: conflictEmail}}), null);
            assert.equal(await prisma.student.findUnique({where: {email: legacyEmailA}}), null);
            const again = await backfillStudents(prisma, {apply: true, enrollmentIds});
            assert.equal(again.linked, 0);
            assert.ok(!JSON.stringify(report).includes(email));
            assert.ok(!JSON.stringify(report).includes(`ambiguous-${uid}`));
        });

        await t.test("role-aware seeding is repeatable and never adds student/TA Professor records", async () => {
            const users = [
                {...instructor, givenName: "Instructor", sn: "Fixture"},
                {...student, uid: `seed-student-${uid}`},
                {uid: `seed-ta-${uid}`, email: taEmail, givenName: "TA", sn: "Fixture", roles: ["ta"]}
            ];
            // A pre-migration dev row defaulted to false; dev-users.json is authoritative and restores it.
            await prisma.professor.update({where: {id: uid}, data: {canCreateCourses: false}});
            await seedDevelopmentUsers(prisma, users);
            await seedDevelopmentUsers(prisma, users);
            assert.equal((await prisma.professor.findUnique({where: {id: uid}})).canCreateCourses, true);
            await seedDevelopmentUsers(prisma, [{...users[0], canCreateCourses: false}]);
            assert.equal((await prisma.professor.findUnique({where: {id: uid}})).canCreateCourses, false);
            await seedDevelopmentUsers(prisma, [users[0]]);
            assert.equal(await prisma.professor.count({where: {id: {in: users.slice(1).map(user => user.uid)}}}), 0);
            assert.equal(await prisma.student.count({where: {email: {in: [email, taEmail]}}}), 2);
        });

        await t.test("removed enrollments revoke access and sibling sections are never inferred", async () => {
            const offering = await prisma.courseOffering.create({data: {name: "Student fixture offering", classId: "TEST", professorId: uid}});
            await prisma.course.updateMany({where: {id: {in: [courseA.id, courseC.id]}}, data: {offeringId: offering.id}});
            const enrolled = await (await request("/students/me/courses")).json();
            assert.ok(!enrolled.enrollments.some(row => [courseC.id, courseD.id, otherCourse.id].includes(row.course.id)));
            await prisma.tBMember.deleteMany({where: {enrollment: {courseId: courseA.id, studentProfile: {email}}}});
            await prisma.tBEnrollment.deleteMany({where: {courseId: courseA.id, studentProfile: {email}}});
            assert.ok(!(await (await request("/students/me/courses")).json()).enrollments.some(row => row.course.id === courseA.id));
            assert.equal((await (await request("/students/me/teams")).json()).memberships.length, 0);
        });
    } finally {
        if (server) await new Promise(resolve => server.close(resolve));
        const fixtureIds = [uid, otherUid, `student-${uid}`];
        const courses = await prisma.course.findMany({where: {professorId: {in: fixtureIds}}, select: {id: true}});
        const ids = courses.map(row => row.id);
        await prisma.tBMember.deleteMany({where: {enrollment: {courseId: {in: ids}}}});
        await prisma.tBTeam.deleteMany({where: {teamSet: {courseId: {in: ids}}}});
        await prisma.tBTeamSet.deleteMany({where: {courseId: {in: ids}}});
        await prisma.tBEnrollment.deleteMany({where: {courseId: {in: ids}}});
        await prisma.sessionMaterial.deleteMany({where: {session: {courseId: {in: ids}}}});
        await prisma.sessionBlock.deleteMany({where: {session: {courseId: {in: ids}}}});
        await prisma.session.deleteMany({where: {courseId: {in: ids}}});
        await prisma.course.deleteMany({where: {id: {in: ids}}});
        await prisma.courseOffering.deleteMany({where: {professorId: {in: fixtureIds}}});
        await prisma.professor.deleteMany({where: {id: {in: fixtureIds}}});
        await prisma.student.deleteMany({where: {email: {in: studentEmails}}});
        await prisma.$disconnect();
    }
});
