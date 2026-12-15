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

// Map a cmt user to a team builder user
export function toTeamBuildingUser(user) {
    const email = user.email.trim().toLowerCase();
    const uid = (typeof user.uid === "string" && user.uid.trim()) ? user.uid.trim() : null;
    const username = (uid ?? email.split("@")[0]).toLowerCase();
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

// Returns the Team Builder account for this person, creating it if needed.
export async function findOrCreateUser(wanted) {
    const existing = await findByUsername(wanted);
    if (existing) return {user: existing, created: false};

    const create = await teamBuildingFetch("POST", "/create-user", wanted);
    if (create.status === 201) return {user: create.data.user, created: true};
    if (create.status !== 409) throw accessError("Team Builder could not create the user", 502);

    const user = await findByUsername(wanted);
    if (!user) throw accessError("That username or email already exists in Team Builder, but no user was found by that username.", 409);
    return {user, created: false};
}

// Adds a section's enrolled students to its linked community.
export async function pushStudentsToCommunity(prisma, courseId) {
    try {
        const course = await prisma.course.findUnique({
            where: {id: courseId}, select: {communityId: true, communityManagerId: true}
        });
        if (!course?.communityId) return null;

        const students = await prisma.tBEnrollment.findMany({
            where: {courseId}, select: {email: true, firstName: true, lastName: true}
        });
        const result = await teamBuildingFetch("GET", `/communities?managerId=${course.communityManagerId}`);
        if (!result.ok) throw accessError("Team Builder lookup failed", 502);
        
        const community = result.data.communities.find(item => item.id === course.communityId);
        if (!community) throw accessError("The linked community no longer exists", 404);
        
        const memberIds = new Set((community.users ?? []).map(user => user.id));

        let added = 0, failed = 0;
        for (const student of students) {
            try {
                const name = [student.firstName, student.lastName].filter(Boolean).join(" ");
                const {user} = await findOrCreateUser(toTeamBuildingUser({email: student.email, name}));
                if (memberIds.has(user.id)) continue;

                const add = await teamBuildingFetch("POST", `/community/${course.communityId}/add-user`, {userId: user.id});
                if (add.ok) added++;
                else failed++;
            } catch (error) {
                failed++;
                console.error("Team Builder push failed for one student:", error.status || "unexpected error");
            }
        }
        return {added, failed};
    } catch (error) {
        console.error("Team Builder push failed:", error.status || "unexpected error");
        return {error: true};
    }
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