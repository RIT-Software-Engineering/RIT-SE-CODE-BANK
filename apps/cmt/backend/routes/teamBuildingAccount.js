import express from 'express';
import { accessError, authorizeSection, requireIdentity } from '../utils/sectionPermissions.js';
import { toTeamBuildingUser, findByUsername, teamBuildingFetch } from '../utils/teamBuilding.js';

const router = express.Router();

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
 * Syncs the current user's Team Builder account with what's in CMT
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

/**
 * PUT /api/cmt/teambuilding/course/:courseId/community
 * Connects a Team Builder community to a course section
 */
router.put("/course/:courseId/community", authorizeSection(null, "manageTeams", "courseId"), async (req, res) => {
    const communityId = Number(req.body.communityId);
    if (!Number.isInteger(communityId) || communityId < 1){
        throw accessError("Invalid community ID", 400);
    }

    const manager = await findByUsername(toTeamBuildingUser(req.cmtUser));
    if (!manager){
        throw accessError("You don't have a Team Builder account yet", 409);
    }

    const result = await teamBuildingFetch("GET", `/communities?managerId=${manager.id}`);
    if (!result.ok){
        throw accessError("Team Builder lookup failed", 502);
    }
    
    const community = result.data.communities.find(community => community.id === communityId);
    if (!community){
        throw accessError("That community doesn't belong to you", 404);
    }

    try {
        await req.prisma.course.update({
            where: {id: req.sectionAccess.course.id},
            data: {communityId, communityManagerId: manager.id}
        });
    } catch (error) {
        if (error.code === "P2002"){
            throw accessError("That community is already associated with another section", 409);
        }
        throw error;
    }
    res.json({communityId});
});

export default router;
