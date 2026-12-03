import express from "express";
import { resolveSectionIdentity } from "../utils/sectionPermissions.js";

const NOTICES_LIST_LIMIT = 50;
const MAX_LIMIT = 50; // Maximum allowed limit for fetching notices

export default function makeInAppNoticeRouter(prisma) {
    const router = express.Router();

    // Determines who the notices belong to. Only professors for now, but adding later roles requires changing this step
    router.use(async (req, res, next) => {
        if (!req.user){
            return res.status(401).json({success: false, error: "Not authenticated"});
        }

        const identity = await resolveSectionIdentity(prisma, req.user);
        if (!identity.professorId){
            return res.status(403).json({success: false, error: "In-app notices are currently only available to instructors"});
        }

        req.noticeUserId = identity.professorId;
        next();
    });

    // Finds a notice for a specific user. A 404 means it doesn't exist or belongs to someone else
    async function findNotice(req, res) {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) {
            res.status(400).json({success: false, error: "Invalid notice id"});
            return null;
        }

        const notice = await prisma.inAppNotice.findFirst({where: {id, userId: req.noticeUserId}});
        if (!notice) {
            res.status(404).json({success: false, error: "Notice not found"});
            return null;
        }
        return notice;
    }

    // GET /api/cmt/in-app-notices?limit=50
    router.get("/", async (req, res) => {
        const requested = Number(req.query.limit);
        const limit = Number.isInteger(requested) && requested > 0 ? Math.min(requested, MAX_LIMIT) : NOTICES_LIST_LIMIT;
        const visible = {userId: req.noticeUserId, hiddenAt: null};

        const [notices, unreadCount] = await Promise.all([
            prisma.inAppNotice.findMany({where: visible, orderBy: [{createdAt: "desc"}, {id: "desc"}], take: limit}),
            prisma.inAppNotice.count({where: {...visible, readAt: null}}),
        ]);
        res.json({success: true, notices, unreadCount});
    });

    // PATCH /api/cmt/in-app-notices/:id/read
    router.patch("/:id/read", async (req, res) => {
        const notice = await findNotice(req, res);
        if (!notice) return;

        const updated = notice.readAt ? notice : await prisma.inAppNotice.update({
            where: {id: notice.id}, data: {readAt: new Date()}
        });
        res.json({success: true, notice: updated});
    });

    // PATCH /api/cmt/in-app-notices/:id/hide
    router.patch("/:id/hide", async (req, res) => {
        const notice = await findNotice(req, res);
        if (!notice) return;

        const updated = notice.hiddenAt ? notice : await prisma.inAppNotice.update({
            where: {id: notice.id}, data: {hiddenAt: new Date()}
        });
        res.json({success: true, notice: updated});
    });

    // POST /api/cmt/in-app-notices/read-all
    router.post("/read-all", async (req, res) => {
        const result = await prisma.inAppNotice.updateMany({
            where: {userId: req.noticeUserId, hiddenAt: null, readAt: null},
            data: {readAt: new Date()},
        });
        res.json({success: true, updated: result.count});
    });

    return router;
}