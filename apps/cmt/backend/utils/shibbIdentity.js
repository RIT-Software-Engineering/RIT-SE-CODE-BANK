import { identityEmail, identityError } from "./cmtIdentity.js";

// JSON posted by a browser and identity headers are deliberately not authentication.
// The configured service must verify the allowlisted institutional session cookies.
export async function verifiedShibbIdentity(req, {
    endpoint = process.env.CMT_SHIBB_ME_URL,
    cookieNames = (process.env.CMT_SHIBB_COOKIE_NAMES || "").split(",").map(name => name.trim()).filter(Boolean),
    fetchImpl = fetch,
    allowHttpLoopback = false
} = {}) {
    let url;
    try { url = new URL(endpoint); } catch { throw identityError("Shibboleth verification is not configured", 503); }
    if ((url.protocol !== "https:" && !(allowHttpLoopback && url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname))) ||
        url.username || url.password || url.hash || !cookieNames.length || cookieNames.includes("cmt_id") ||
        cookieNames.some(name => !/^[A-Za-z0-9._-]+$/.test(name)))
        throw identityError("Shibboleth verification is not configured", 503);
    const allowed = new Set(cookieNames);
    const cookies = (req.headers.cookie || "").split(";").map(value => value.trim())
        .filter(value => value.indexOf("=") > 0 && allowed.has(value.slice(0, value.indexOf("="))));
    if (!cookies.length) throw identityError("Not authenticated", 401);
    let response;
    try {
        response = await fetchImpl(url.href, {method: "GET", redirect: "error", cache: "no-store",
            signal: AbortSignal.timeout(5000), headers: {Accept: "application/json", Cookie: cookies.join("; ")}});
    } catch { throw identityError("Unable to verify the institutional session", 502); }
    if (response.status === 401 || response.status === 403) throw identityError("Not authenticated", 401);
    if (!response.ok) throw identityError("Unable to verify the institutional session", 502);
    let body;
    try { body = await response.json(); } catch { throw identityError("Invalid institutional session response", 502); }
    if (body?.ok !== true || !body.user || typeof body.user.email !== "string")
        throw identityError("Invalid institutional session response", 502);
    let email;
    try { email = identityEmail(body.user.email); } catch { throw identityError("Invalid institutional session response", 502); }
    return {email};
}
