import express from 'express';
import { accessError, requireIdentity } from '../utils/sectionPermissions.js';

const router = express.Router();

// Wrapper function to call the team builder's server
async function teamBuildingFetch(method, path, body) {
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
function toTeamBuildingUser(user) {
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
async function findByUsername(wanted) {
    const result = await teamBuildingFetch("GET", `/user?username=${encodeURIComponent(wanted.username)}`);
    if (result.ok) return result.data;
    if (result.status === 404) return null;
    throw accessError("Team Builder lookup failed", 502);
}

// Instructors need to be a MANAGER (or ADMIN) to proceed
function assertRoleFits(existing, wanted) {
    if (wanted.role === "MANAGER" && existing.role === "USER")
        throw accessError(
            `Your Team Builder account (${existing.username}) has the role USER, but instructors need MANAGER. A Team Builder admin has to change it.`,
            409
        );
}

/**
 * POST /api/cmt/teambuilding/sync
 * 
 */
router.post("/sync", async (req, res) => {
    requireIdentity(req.user);
    const wantedUser = toTeamBuildingUser(req.user);

    let user = await findByUsername(wantedUser);
    let created = false;

    if (!user) {
        const create = await teamBuildingFetch("POST", "/create-user", wantedUser);
        if (create.status === 201) {
            created = true;
            user = create.data.user;
        } else if (create.status === 409) {
            user = await findByUsername(wantedUser);
            if (!user)
                throw accessError("That username or email already exists in Team Builder, but no user was found by that username.", 409);
        } else {
            throw accessError("Team Builder could not create the user", 502);
        }
    }

    assertRoleFits(user, wantedUser);
    return res.status(created ? 201 : 200).json({ username: user.username, role: user.role, created });
});

export default router;
