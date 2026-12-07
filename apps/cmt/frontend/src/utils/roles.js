export const INSTRUCTOR_ROLES = ["instructor", "professor"];
export const LEARNER_ROLES = ["student", "ta"];

export function hasAnyRole(user, roles) {
    return Array.isArray(user?.roles) && roles.some(role => user.roles.includes(role));
}

export function canCreateCourses(user) {
    return user?.canCreateCourses === true;
}

export function canTeach(user) {
    return canCreateCourses(user) || user?.hasInstructorAccess === true || user?.hasTeachingAccess === true;
}

export function canInstruct(user) {
    return canCreateCourses(user) || user?.hasInstructorAccess === true;
}

export function canLearn(user) {
    return hasAnyRole(user, LEARNER_ROLES) || user?.hasEnrollment === true;
}

export function homeForUser(user) {
    if (canCreateCourses(user)) return "/";
    if (canTeach(user)) return "/teaching";
    if (hasAnyRole(user, LEARNER_ROLES)) return "/student/courses";
    return null;
}
