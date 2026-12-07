import jwt from "jsonwebtoken";
import { identityError } from "./cmtIdentity.js";

export function sessionCookieOptions() {
    return {httpOnly: true, secure: process.env.CMT_LOGIN_MODE === "shibb" || process.env.CMT_COOKIE_SECURE === "true",
        sameSite: "lax", path: "/"};
}

export function issueCmtSession(res, identity, {shibb = false} = {}) {
    const secret = process.env.JWT_SECRET || (shibb ? null : "dev-secret");
    if (!secret || (shibb && secret === "dev-secret")) throw identityError("A non-default JWT_SECRET is required for Shibboleth", 503);
    const maxAge = shibb ? 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;
    const token = jwt.sign({email: identity.email,
        ...(identity.uid && {uid: identity.uid})}, secret,
    {expiresIn: maxAge / 1000, algorithm: "HS256", issuer: "cmt", audience: "cmt"});
    const options = sessionCookieOptions();
    res.cookie("cmt_id", token, {...options, secure: shibb || options.secure, maxAge});
    return maxAge;
}
