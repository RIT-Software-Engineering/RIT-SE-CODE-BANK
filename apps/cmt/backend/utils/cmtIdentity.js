export function identityError(message, status = 403) {
    return Object.assign(new Error(message), {status, userFacingMessage: message});
}

export function identityEmail(value) {
    if (typeof value !== "string") throw identityError("Not authenticated", 401);
    const email = value.trim().toLowerCase();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        throw identityError("Not authenticated", 401);
    return email;
}

// Only call with an identity already verified by the authentication middleware.
// Token roles, affiliations and supplied profile IDs never grant CMT access.
export async function findCmtProfiles(prisma, identity) {
    const email = identityEmail(identity?.email);
    const [professors, student] = await Promise.all([
        prisma.professor.findMany({where: {email}, select: {
            id: true, email: true, fname: true, lname: true, canCreateCourses: true
        }}),
        prisma.student.findUnique({where: {email}, select: {id: true, email: true, fname: true, lname: true}})
    ]);
    if (professors.length > 1) throw identityError("Instructor identity needs administrative review", 409);
    return {email, professor: professors[0] || null, student};
}

export async function resolveCmtUser(prisma, identity) {
    const {email, professor, student} = await findCmtProfiles(prisma, identity);
    if (!professor && !student) throw identityError("Your account does not have access to CMT");
    const canCreateCourses = professor?.canCreateCourses === true;
    const activeSection = {active: true, isTemplate: false};
    const [owned, instructor, ta, enrollment, teaching] = await Promise.all([
        professor ? prisma.course.findFirst({where: {professorId: professor.id}, select: {id: true}}) : null,
        professor ? prisma.sectionInstructor.findFirst({where: {
            professorId: professor.id, course: activeSection
        }, select: {id: true}}) : null,
        student ? prisma.sectionTA.findFirst({where: {
            studentProfileId: student.id, course: activeSection
        }, select: {id: true}}) : null,
        student ? prisma.tBEnrollment.findFirst({where: {
            studentProfileId: student.id, course: activeSection
        }, select: {id: true}}) : null,
        prisma.course.findFirst({where: {...activeSection, OR: [
            ...(professor ? [{professorId: professor.id}, {instructors: {some: {professorId: professor.id}}}] : []),
            ...(student ? [{teachingAssistants: {some: {studentProfileId: student.id}}}] : [])
        ]}, select: {id: true}})
    ]);
    const hasInstructorAccess = Boolean(canCreateCourses || owned || instructor);
    const roles = [
        ...(hasInstructorAccess ? ["instructor"] : []),
        ...(student ? ["student"] : []),
        ...(ta ? ["ta"] : [])
    ];
    if (!roles.length) throw identityError("Your account does not have access to CMT");
    const profile = student || professor;
    const profileName = [profile?.fname, profile?.lname].filter(Boolean).join(" ");
    const name = profileName || (typeof identity.name === "string" ? identity.name :
        [identity.givenName, identity.sn].filter(value => typeof value === "string").join(" "));
    const authenticatedId = [identity.uid, identity.id].find(value => typeof value === "string" && value);
    return {
        // Keep the authenticated identifier for existing notification preferences.
        uid: authenticatedId || professor?.id || student.id,
        email, name, roles, canCreateCourses, hasInstructorAccess,
        hasTeachingAccess: Boolean(teaching), hasEnrollment: Boolean(enrollment),
        ...(professor && {professorId: professor.id}),
        ...(student && {studentProfileId: student.id}),
        ...(typeof identity.exp === "number" && {exp: identity.exp})
    };
}

export function publicCmtUser(user) {
    const {uid, name, email, roles, canCreateCourses, hasInstructorAccess, hasTeachingAccess, hasEnrollment, studentProfileId, exp} = user;
    return {uid, name, email, roles, canCreateCourses, hasInstructorAccess, hasTeachingAccess, hasEnrollment,
        ...(studentProfileId && {studentProfileId}),
        expiresInMs: typeof exp === "number" ? Math.max(0, exp * 1000 - Date.now()) : null};
}

export function databaseAuthorization(prisma) {
    return async (req, res, next) => {
        // Health checks and login/logout remain available with an old or revoked identity.
        if (!req.user || ["/", "/api/health", "/api/cmt/dev/login", "/api/cmt/auth/logout", "/api/cmt/auth/shibb/session"].includes(req.path))
            return next();
        try {
            req.user = await resolveCmtUser(prisma, req.user);
            req.cmtUser = req.user;
            next();
        } catch (error) {
            res.set("Cache-Control", "private, no-store");
            res.status(error.status || 500).json({error: error.userFacingMessage || "Unable to verify session"});
        }
    };
}
