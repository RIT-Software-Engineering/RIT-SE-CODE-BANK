// Shared setup for the holiday database tests: stand-in Workflows and notification servers, a small app around the router under test, and throwaway rows.
import { randomUUID } from "node:crypto";
import express from "express";
import { PrismaClient } from "../../prisma/generated/client/index.js";

const listen = app => new Promise(resolve => { const server = app.listen(0, () => resolve(server)); });
const urlOf = server => `http://127.0.0.1:${server.address().port}`;

/**
 * @param {string} routerPath path of the router, relative to this file
 * @returns 
 */
export async function startHarness(routerPath) {
    const prisma = new PrismaClient();
    const uid = randomUUID();
    const strangerUid = randomUUID();
    const courseIds = [];
    const submittedActions = [];
    const emailsToSend = [];

    const workflows = express();
    workflows.use(express.json());
    workflows.get("/states/workflow/:id", (req, res) => {
        const {id} = req.params;
        if (id.startsWith("checklist-")) {
            return res.json({baseActionState: {id: "root", children: [{id: id.replace("checklist-", "step-")}]}});
        }

        res.json({baseActionState: {children: [{
            id: "start-step",
            stateType: id.startsWith("started") ? "completed" : "notStarted",
            action: {metadata: [{key: "code", value: JSON.stringify("START_COURSE")}]},
        }]}});
    });
    workflows.post("/states/handleSubmit", (req, res) => { submittedActions.push(req.body); res.json({}); });

    const notifications = express();
    notifications.use(express.json());
    notifications.post("/notifications/dispatch/:appId", (req, res) => { emailsToSend.push(req.body); res.json({success: true}); });

    const workflowsServer = await listen(workflows);
    const notificationServer = await listen(notifications);

    process.env.WORKFLOWS_API_URL = urlOf(workflowsServer);
    process.env.NOTIFICATION_SERVICE_URL = urlOf(notificationServer);
    process.env.NOTIFICATION_API_EXTENSION = "/notifications";
    const {default: router} = await import(routerPath);

    const app = express();
    app.use(express.json());
    app.use((req, res, next) => {
        const id = req.get("x-test-user");
        if (id) req.user = {uid: id, email: `${id}@example.invalid`, roles: ["instructor"]};
        next();
    });
    app.use("/api", router);
    app.use((error, req, res, next) => {
        res.status(error.status || 500).json({error: {userFacingMessage: error.userFacingMessage || error.message}});
    });
    const server = await listen(app);

    for (const id of [uid, strangerUid]) {
        await prisma.professor.create({data: {id, fname: "Holiday", lname: "Fixture", email: `${id}@example.invalid`}});
    }

    const call = async (method, path, body, user = uid) => {
        const response = await fetch(`${urlOf(server)}/api${path}`, {
            method,
            headers: {"content-type": "application/json", ...(user ? {"x-test-user": user} : {})},
            body: body === undefined ? undefined : JSON.stringify(body),
        });
        return {status: response.status, body: await response.json().catch(() => null)};
    };

    const makeCourse = async ({started = false, ...data} = {}) => {
        const course = await prisma.course.create({data: {
            professorId: uid, name: "Holiday fixture", classId: "TEST", color: "#0484c9", section: "01",
            workflowId: randomUUID(), workflowStateId: `checklist-${randomUUID()}`,
            execWorkflowId: randomUUID(), execWorkflowStateId: `${started ? "started" : "waiting"}-${randomUUID()}`,
            ...data,
        }});
        courseIds.push(course.id);
        return course;
    };

    const stop = async () => {
        for (const running of [server, workflowsServer, notificationServer]) {
            running.closeAllConnections();
            running.close();
        }
        const mine = {courseId: {in: courseIds}};
        await prisma.inAppNotice.deleteMany({where: mine});
        await prisma.notification.deleteMany({where: mine});
        await prisma.holiday.deleteMany({where: mine});
        await prisma.session.deleteMany({where: mine});
        await prisma.course.deleteMany({where: {id: {in: courseIds}}});
        await prisma.professor.deleteMany({where: {id: {in: [uid, strangerUid]}}});
        await prisma.$disconnect();
    };

    return {prisma, uid, strangerUid, call, makeCourse, submittedActions, emailsToSend, stop};
}
