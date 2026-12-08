import express from "express";
import { publicCmtUser, resolveCmtUser } from "../utils/cmtIdentity.js";
import { sessionCookieOptions } from "../utils/cmtSession.js";

export default function makeAuthRouter(prisma, {allowedOrigins = []} = {}) {
    const router = express.Router();
    router.use((_req, res, next) => {
        res.set("Cache-Control", "private, no-store");
        next();
    });
    router.get("/me", async (req, res) => {
        try {
            const user = req.cmtUser || await resolveCmtUser(prisma, req.user);
            res.json({user: publicCmtUser(user)});
        } catch (error) {
            const status = error.status || 500;
            res.status(status).json({error: error.userFacingMessage || "Unable to verify session"});
        }
    });
    router.post("/logout", (req, res) => {
        const origin = req.get("origin");
        const permitted = process.env.CMT_LOGIN_MODE === "shibb" ? [process.env.CMT_PUBLIC_ORIGIN] : allowedOrigins;
        if (!origin || !permitted.includes(origin)) return res.status(403).json({error: "Invalid logout origin"});
        res.clearCookie("cmt_id", sessionCookieOptions());
        res.status(204).end();
    });
    return router;
}
