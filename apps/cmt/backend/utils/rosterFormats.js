import { studentError } from "./students.js";

// Accepts either the legacy roster CSV (email, firstName, lastName) or the MyCourses
// classlist export (Name, Pronouns, UserName, Email, Role, LastAccessed). Only the
// fields CMT stores are passed on; pronouns, usernames and access times are dropped.
const headerKey = header => String(header).replace(/[\s_]/g, "").toLowerCase();

function splitName(value) {
    const name = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
    if (!name) return {firstName: "", lastName: ""};
    if (name.includes(",")) {
        const [last, ...rest] = name.split(",");
        return {firstName: rest.join(",").trim(), lastName: last.trim()};
    }
    const parts = name.split(" ");
    if (parts.length === 1) return {firstName: name, lastName: ""};
    return {firstName: parts.slice(0, -1).join(" "), lastName: parts[parts.length - 1]};
}

export function normalizeRosterRows(rows) {
    const normalized = [];
    let skipped = 0;
    for (const [index, raw] of rows.entries()) {
        const row = Object.fromEntries(Object.entries(raw || {}).map(([key, value]) => [headerKey(key), value]));
        const rowNumber = index + 2;
        const myCourses = "name" in row || "role" in row;
        if (!myCourses) {
            normalized.push({email: row.email, firstName: row.firstname, lastName: row.lastname, rowNumber});
            continue;
        }
        if ("role" in row && String(row.role ?? "").trim().toLowerCase() !== "student") {
            skipped++;
            continue;
        }
        const username = typeof row.username === "string" ? row.username.trim().toLowerCase() : "";
        const email = typeof row.email === "string" && row.email.trim() ? row.email
            : /^[a-z0-9._-]+$/.test(username) ? `${username}@rit.edu` : row.email;
        const name = "name" in row ? splitName(row.name) : {firstName: row.firstname, lastName: row.lastname};
        normalized.push({email, firstName: name.firstName, lastName: name.lastName, rowNumber});
    }
    if (!normalized.length) throw studentError("No student rows found in this roster");
    return {rows: normalized, skipped};
}
