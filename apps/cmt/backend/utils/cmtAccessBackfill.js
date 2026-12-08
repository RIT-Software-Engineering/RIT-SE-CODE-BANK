import { identityEmail, identityError } from "./cmtIdentity.js";

export async function backfillCmtAccess(prisma, {apply = false, normalize = false, grantEmails = [], revokeEmails = []} = {}) {
    const grants = new Set(grantEmails.map(identityEmail));
    const revokes = new Set(revokeEmails.map(identityEmail));
    if ([...grants].some(email => revokes.has(email))) throw identityError("Choose either grant or revoke for each instructor", 400);
    const report = {apply, professors: 0, students: 0, normalizations: [], grants: [], revocations: [], issues: []};
    const changes = [];
    const profiles = new Map();
    for (const [model, count] of [["professor", "professors"], ["student", "students"]]) {
        // This audit also runs against the old schema, before the new column exists.
        const rows = await prisma[model].findMany({select: {id: true, email: true}});
        report[count] = rows.length;
        const grouped = new Map();
        for (const row of rows) {
            let email;
            try {email = identityEmail(row.email);} catch {
                report.issues.push({model, id: row.id, reason: "Invalid email"});
                continue;
            }
            const group = grouped.get(email) || [];
            group.push(row);
            grouped.set(email, group);
            if (email !== row.email) {
                report.normalizations.push({model, id: row.id});
                if (normalize) changes.push({model, id: row.id, data: {email}});
            }
        }
        for (const [email, group] of grouped) {
            if (group.length > 1) report.issues.push({model, ids: group.map(row => row.id), reason: "Duplicate normalized email"});
            else if (model === "professor") profiles.set(email, group[0]);
        }
    }
    for (const [emails, allowed, target] of [[grants, true, "grants"], [revokes, false, "revocations"]]) {
        for (const email of emails) {
            const profile = profiles.get(email);
            if (!profile) {
                report.issues.push({model: "professor", reason: "A requested permission change has no unique existing professor"});
                continue;
            }
            report[target].push(profile.id);
            changes.push({model: "professor", id: profile.id, data: {canCreateCourses: allowed}});
        }
    }
    if (apply && report.issues.length) throw Object.assign(identityError("Identity audit failed; no changes were applied", 409), {report});
    if (apply) await prisma.$transaction(async tx => {
        for (const {model, id, data} of changes) await tx[model].update({where: {id}, data});
    }, {isolationLevel: "Serializable"});
    return report;
}
