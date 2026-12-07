import { ensureStudentProfile, isStudentUser } from "./students.js";

export async function seedDevelopmentUsers(prisma, users) {
    let professors = 0;
    let students = 0;
    for (const user of users) {
        if (user.roles?.some(role => ["instructor", "professor"].includes(role))) {
            const data = {fname: user.givenName, lname: user.sn, email: user.email.trim().toLowerCase()};
            await prisma.professor.upsert({where: {email: data.email},
                create: {id: user.uid, ...data, canCreateCourses: true}, update: data});
            professors++;
        }
        if (isStudentUser(user)) {
            await ensureStudentProfile(prisma, {email: user.email, fname: user.givenName, lname: user.sn}, {trusted: true});
            students++;
        }
    }
    return {professors, students};
}
