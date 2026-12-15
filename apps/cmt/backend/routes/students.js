import express from "express";
import { studentError, studentForUser } from "../utils/students.js";

export default function makeStudentRouter(prisma) {
    const router = express.Router();
    router.use((_req, res, next) => {
        res.set("Cache-Control", "private, no-store");
        next();
    });
    router.use(async (req, _res, next) => {
        try {
            req.studentProfile = await studentForUser(prisma, req.user);
            next();
        } catch (error) { next(error); }
    });

    router.get("/me", (req, res) => res.json({student: req.studentProfile}));

    router.get("/me/courses", async (req, res) => {
        const enrollments = await prisma.tBEnrollment.findMany({
            where: {studentProfileId: req.studentProfile.id, course: {active: true, isTemplate: false}},
            select: {id: true, course: {select: {
                id: true, name: true, classId: true, section: true, season: true, year: true, offeringId: true, communityId: true
            }}}, orderBy: {id: "asc"}
        });
        res.json({enrollments: enrollments.map(({id, course: {communityId, ...course}}) =>
            ({id, course: {...course, hasCommunity: communityId !== null}}))});
    });

    // Schedule for one of the student's own active enrollments. Unenrolled, inactive and
    // template courses all return the same 404 so course existence is not disclosed.
    router.get("/me/courses/:courseId/schedule", async (req, res) => {
        const courseId = Number(req.params.courseId);
        const enrollment = Number.isInteger(courseId) && courseId > 0 && await prisma.tBEnrollment.findFirst({
            where: {studentProfileId: req.studentProfile.id, courseId, course: {active: true, isTemplate: false}},
            select: {course: {select: {id: true, name: true, classId: true, section: true, season: true, year: true, days: true, startDate: true, communityId: true}}}
        });
        if (!enrollment) throw studentError("Course not found", 404);
        const sessions = await prisma.session.findMany({
            where: {courseId}, orderBy: {sessionNum: "asc"},
            select: {id: true, sessionNum: true, date: true, teachingWeek: true, canceled: true,
                blocks: {orderBy: [{position: "asc"}, {id: "asc"}], select: {id: true, name: true}},
                material: {where: {active: true, type: {not: "Personal Notes"}},
                    select: {id: true, blockId: true, type: true, label: true, body: true}}}
        });
        const {communityId, ...course} = enrollment.course;
        res.json({course: {...course, hasCommunity: communityId !== null}, sessions});
    });

    router.get("/me/teams", async (req, res) => {
        const memberships = await prisma.tBMember.findMany({
            where: {
                enrollment: {studentProfileId: req.studentProfile.id, course: {active: true, isTemplate: false}},
                tbteam: {teamSet: {status: "PUBLISHED", course: {active: true, isTemplate: false}}}
            },
            select: {
                id: true, role: true, enrollment: {select: {id: true, courseId: true}},
                tbteam: {select: {id: true, name: true, teamSet: {select: {id: true, name: true, courseId: true}}}}
            }, orderBy: {id: "asc"}
        });
        res.json({memberships: memberships.filter(item => item.enrollment.courseId === item.tbteam.teamSet.courseId)});
    });

    router.use((error, _req, res, next) => {
        if (res.headersSent) return next(error);
        console.error("Student request failed:", error.code || error.status || "unexpected error");
        const status = error.status || 500;
        res.status(status).json({error: status < 500 ? error.userFacingMessage : "Unable to load student information"});
    });
    return router;
}
