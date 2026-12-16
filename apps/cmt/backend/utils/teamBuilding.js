import { workflowsFetch } from "@se-code-bank/cmt-shared-utilities";
import { accessError } from "./sectionPermissions.js";
import { findChildByCode } from "./courseExecution.js";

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

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Map a cmt user to a team builder user
export function toTeamBuildingUser(user) {
    const email = user.email.trim().toLowerCase();
    const uid = (typeof user.uid === "string" && user.uid.trim()) ? user.uid.trim() : null;
    const username = (uid && !UUID_PATTERN.test(uid) ? uid : email.split("@")[0]).toLowerCase();
    const [firstName, ...rest] =(user.name ?? "").trim().split(/\s+/);

    // TODO: consider who to assign admin roles to
    return {
        username,
        role: user.hasInstructorAccess ? "MANAGER" : "USER",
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

function getTeamActionStates(community){
    const members = community?.users ?? [];
    const teams = community?.teams ?? [];
    const placements = new Set(teams.flatMap(team => team.users.map(user => user.id)));
    const isEveryonePlaced = members.length > 0 && members.every(member => placements.has(member.id));

    return {
        TEAM_CREATE_COMMUNITY: community ? "completed" : "notStarted",
        TEAM_ADD_STUDENTS: members.length ? "completed" : "notStarted",
        TEAM_FORMATION: !teams.length ? "notStarted" : isEveryonePlaced ? "completed" : "inProgress"
    };
}

export async function syncTeamActions(prisma, course){
    if (!course.communityId || !course.execWorkflowStateId) return;

    const result = await teamBuildingFetch("GET", `/communities?managerId=${course.communityManagerId}`);
    if (!result.ok){
        throw accessError("Team builder lookup failed", 502);
    }

    const community = result.data.communities.find(item => item.id === course.communityId) ?? null;
    const state = await workflowsFetch("GET", `states/workflow/${course.execWorkflowStateId}`);
    
    for (const [code, stateType] of Object.entries(getTeamActionStates(community))){
        const child = findChildByCode(state, code);
        
        if (child && child.stateType !== stateType){
            await workflowsFetch("POST", "states/handleSubmit", {actionStateId: child.id, stateType});
        }
    }

    if (!community){ // community was deleted
        await prisma.course.update({where: {id: course.id}, data: {communityId: null, communityManagerId: null}});
    }
}