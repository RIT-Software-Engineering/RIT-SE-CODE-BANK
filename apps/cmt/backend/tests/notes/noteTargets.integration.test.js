import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { PrismaClient } from "../../prisma/generated/client/index.js";
import { buildTarget } from "../../utils/noteTargets.js";

const NOT_FOUND = {error: "That item was not found in this course"};

test("note targets against the database", {skip: !process.argv.includes("--database")}, async t => {
    const prisma = new PrismaClient();
    const uid = randomUUID();
    const courseIds = [];

    const makeCourse = async section => {
        const course = await prisma.course.create({data: {
            professorId: uid, name: "Target fixture", classId: "TEST", color: "#0484c9", section,
            workflowId: randomUUID(), workflowStateId: randomUUID(),
        }});
        courseIds.push(course.id);
        return course;
    };
    const makeMaterial = (sessionId, data) => prisma.sessionMaterial.create({
        data: {type: "Topic/Lecture", label: "Intro to Git", sessionId, sessionNum: 2, ...data},
    });

    try {
        await prisma.professor.create({data: {id: uid, fname: "Target", lname: "Fixture", email: `${uid}@example.invalid`}});
        const courseA = await makeCourse("01");
        const courseB = await makeCourse("02");

        const holiday = await prisma.holiday.create({data: {name: "Thanksgiving", date: new Date("2026-11-26T00:00:00Z"), courseId: courseA.id}});
        const session = await prisma.session.create({data: {sessionNum: 3, courseId: courseA.id}});
        const material = await makeMaterial(session.id);

        const otherHoliday = await prisma.holiday.create({data: {name: "Other", date: new Date("2026-11-26T00:00:00Z"), courseId: courseB.id}});
        const otherSession = await prisma.session.create({data: {sessionNum: 1, courseId: courseB.id}});
        const otherMaterial = await makeMaterial(otherSession.id);

        // ---------- labels ----------
        await t.test("a holiday is labelled with its name", async () => {
            assert.deepEqual(await buildTarget(courseA.id, {type: "holiday", id: holiday.id}),
                {target: {type: "holiday", id: holiday.id, label: "Thanksgiving"}});
        });

        await t.test("a session is labelled with its number", async () => {
            assert.deepEqual(await buildTarget(courseA.id, {type: "session", id: session.id}),
                {target: {type: "session", id: session.id, label: "Session 3"}});
        });

        await t.test("a material is labelled with its type and label", async () => {
            assert.deepEqual(await buildTarget(courseA.id, {type: "material", id: material.id}),
                {target: {type: "material", id: material.id, label: "Topic/Lecture: Intro to Git"}});
        });

        await t.test("rich text in a label is reduced to plain text", async () => {
            const rich = await prisma.holiday.create({data: {name: "<b>Spring</b>   Break", date: new Date("2027-03-01T00:00:00Z"), courseId: courseA.id}});
            assert.equal((await buildTarget(courseA.id, {type: "holiday", id: rich.id})).target.label, "Spring Break");

            const withTags = await makeMaterial(session.id, {label: "<p>Intro to <b>Git</b></p>"});
            assert.equal((await buildTarget(courseA.id, {type: "material", id: withTags.id})).target.label, "Topic/Lecture: Intro to Git");
        });

        await t.test("a very long label is cut to 60 characters plus an ellipsis", async () => {
            const long = await makeMaterial(session.id, {label: "x".repeat(100)});
            const {target} = await buildTarget(courseA.id, {type: "material", id: long.id});
            assert.equal(target.label, "Topic/Lecture: " + "x".repeat(45) + "...");
        });

        await t.test("a label sent by the browser is ignored", async () => {
            const {target} = await buildTarget(courseA.id, {type: "holiday", id: holiday.id, label: "Fake"});
            assert.equal(target.label, "Thanksgiving");
        });

        // ---------- rejections ----------
        await t.test("an item from another course is rejected for every type", async () => {
            assert.deepEqual(await buildTarget(courseA.id, {type: "holiday", id: otherHoliday.id}), NOT_FOUND);
            assert.deepEqual(await buildTarget(courseA.id, {type: "session", id: otherSession.id}), NOT_FOUND);
            assert.deepEqual(await buildTarget(courseA.id, {type: "material", id: otherMaterial.id}), NOT_FOUND);
        });

        await t.test("an id that does not exist is rejected for every type", async () => {
            for (const type of ["holiday", "session", "material"]) {
                assert.deepEqual(await buildTarget(courseA.id, {type, id: 999999999}), NOT_FOUND);
            }
        });

        await t.test("an inactive (removed) material cannot be a target", async () => {
            const inactive = await makeMaterial(session.id, {active: false});
            assert.deepEqual(await buildTarget(courseA.id, {type: "material", id: inactive.id}), NOT_FOUND);
        });

        await t.test("the right id with the wrong type is rejected", async () => {
            const result = await buildTarget(courseA.id, {type: "session", id: holiday.id});
            if (holiday.id !== session.id) assert.deepEqual(result, NOT_FOUND);
        });

        await t.test("a huge id is a clean 'not found', not a crash", async () => {
            for (const type of ["holiday", "session", "material"]) {
                assert.deepEqual(await buildTarget(courseA.id, {type, id: 99999999999}), NOT_FOUND);
                assert.deepEqual(await buildTarget(courseA.id, {type, id: Number.MAX_SAFE_INTEGER}), NOT_FOUND);
            }
        });

        await t.test("a label is cut at exactly 60 characters and not before", async () => {
            const exact = await makeMaterial(session.id, {label: "y".repeat(45)});
            const over = await makeMaterial(session.id, {label: "y".repeat(46)});
            assert.equal((await buildTarget(courseA.id, {type: "material", id: exact.id})).target.label, "Topic/Lecture: " + "y".repeat(45));
            assert.equal((await buildTarget(courseA.id, {type: "material", id: over.id})).target.label, "Topic/Lecture: " + "y".repeat(45) + "...");
        });

        await t.test("a material in a canceled session can still be a target", async () => {
            const canceled = await prisma.session.create({data: {sessionNum: 9, courseId: courseA.id, canceled: true}});
            const inCanceled = await makeMaterial(canceled.id);
            assert.ok((await buildTarget(courseA.id, {type: "material", id: inCanceled.id})).target);
        });

        await t.test("a deleted item stops matching", async () => {
            const gone = await prisma.holiday.create({data: {name: "Gone soon", date: new Date("2027-02-01T00:00:00Z"), courseId: courseA.id}});
            assert.ok((await buildTarget(courseA.id, {type: "holiday", id: gone.id})).target);
            await prisma.holiday.delete({where: {id: gone.id}});
            assert.deepEqual(await buildTarget(courseA.id, {type: "holiday", id: gone.id}), NOT_FOUND);
        });

        await t.test("the result has exactly type, id and label", async () => {
            const {target} = await buildTarget(courseA.id, {type: "holiday", id: holiday.id, extra: "ignored"});
            assert.deepEqual(Object.keys(target).sort(), ["id", "label", "type"]);
        });
    } finally {
        await prisma.sessionMaterial.deleteMany({where: {session: {courseId: {in: courseIds}}}});
        await prisma.session.deleteMany({where: {courseId: {in: courseIds}}});
        await prisma.holiday.deleteMany({where: {courseId: {in: courseIds}}});
        await prisma.course.deleteMany({where: {id: {in: courseIds}}});
        await prisma.professor.deleteMany({where: {id: uid}});
        await prisma.$disconnect();
    }
});