import { accessError } from "./sectionPermissions.js";

// Wrapper function to call the team builder's server
export async function teamBuildingFetch(method, path, body) {
    const base = process.env.TEAMBUILDING_API_URL;
    if (!base) throw accessError("TEAMBUILDING_API_URL is not set", 500);

    let response;
    try {
        response = await fetch(`${base}${path}`, {
            method,
            headers: { "Content-Type": "application/json" },
            body: body ? JSON.stringify(body) : undefined,
        });
    } catch {
        throw accessError("Team Builder is unreachable", 502);
    }

    const data = await response.json().catch(() => ({}));
    return {status: response.status, ok: response.ok, data};
}

// Map a cmt user to a team builder user
export function toTeamBuildingUser(user) {
    const email = user.email.trim().toLowerCase();
    const uid = (typeof user.uid === "string" && user.uid.trim()) ? user.uid.trim() : null;
    const username = (uid ?? email.split("@")[0]).toLowerCase();
    const [firstName, ...rest] =(user.name ?? "").trim().split(/\s+/);

    // TODO: consider who to assign admin roles to
    return {
        username,
        role: user.hasInstructor ? "MANAGER" : "USER",
        email,
        firstName: firstName || username,
        lastName: rest.join(" ") || "-",
    };
}

// Look up a user by username
export async function findByUsername(wanted) {
    const result = await teamBuildingFetch("GET", `/user?username=${encodeURIComponent(wanted.username)}`);
    if (result.ok) return result.data;
    if (result.status === 404) return null;
    throw accessError("Team Builder lookup failed", 502);
}