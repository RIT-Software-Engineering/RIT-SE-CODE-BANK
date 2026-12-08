import express from "express";
import { publicCmtUser, resolveCmtUser } from "../utils/cmtIdentity.js";
import { verifiedShibbIdentity } from "../utils/shibbIdentity.js";
import { issueCmtSession, sessionCookieOptions } from "../utils/cmtSession.js";

export function requireLoginOrigin(req, res, next) {
    const expected = process.env.CMT_PUBLIC_ORIGIN;
    if (!expected || req.get("origin") !== expected)
        return res.status(403).json({error: "Invalid login origin"});
    next();
}

export default function makeShibbSessionRouter(prisma, {verifyIdentity = verifiedShibbIdentity} = {}) {
    const router = express.Router();
    router.use((_req, res, next) => {res.set("Cache-Control", "private, no-store"); next();});
    router.post("/shibb/session", (req, res, next) => {
        if (process.env.CMT_LOGIN_MODE !== "shibb") return res.status(404).json({error: "Shibboleth login is disabled"});
        requireLoginOrigin(req, res, next);
    }, async (req, res) => {
        try {
            const identity = await verifyIdentity(req);
            const user = await resolveCmtUser(prisma, identity);
            const expiresInMs = issueCmtSession(res, user, {shibb: true});
            res.json({user: {...publicCmtUser(user), expiresInMs}});
        } catch (error) {
            res.clearCookie("cmt_id", sessionCookieOptions());
            res.status(error.status || 500).json({error: error.userFacingMessage || "Unable to sign in to CMT"});
        }
    });
    return router;
}
