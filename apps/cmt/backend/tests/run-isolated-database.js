import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "../prisma/generated/client/index.js";

// Usage: node --env-file=../.env tests/run-isolated-database.js <generated-schema.sql>
// Requires CREATE/DROP DATABASE on a local test server. Never modifies cmt_db.
const source = new URL(process.env.DATABASE_URL);
if (!["localhost", "127.0.0.1", "[::1]"].includes(source.hostname))
    throw new Error("Isolated database tests require a local database server");
const database = "cmt_shibb_test_" + randomUUID().replaceAll("-", "");
if (!/^cmt_shibb_test_[a-f0-9]{32}$/.test(database)) throw new Error("Invalid test database name");
const target = new URL(source);
target.pathname = "/" + database;
const admin = new PrismaClient();
const prisma = new PrismaClient({datasourceUrl: target.href});
let created = false;
try {
    const sql = await readFile(process.argv[2], "utf8");
    // Exercise the actual additive migration against the preceding Professor shape.
    const previous = sql.replace(/^\s*`canCreateCourses` BOOLEAN NOT NULL DEFAULT false,\r?\n/m, "")
        .replace(/^\s*UNIQUE INDEX `professors_email_key`\(`email`\),\r?\n/m, "")
        .replace(/(`email` )VARCHAR\(254\)/, "$1VARCHAR(191)");
    await admin.$executeRawUnsafe("CREATE DATABASE `" + database + "` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    created = true;
    for (const statement of previous.split(/;\s*(?:\r?\n|$)/).map(value => value.trim()).filter(Boolean))
        await prisma.$executeRawUnsafe(statement);
    await prisma.$executeRawUnsafe("INSERT INTO professors (id,fname,lname,email) VALUES (?,?,?,?)", "migration-prof", "Migration", "Fixture", "migration@rit.edu");
    const course = await prisma.course.create({data: {name: "Migration fixture", classId: "TEST", color: "#888888",
        professorId: "migration-prof", workflowId: "fixture", workflowStateId: "fixture"}});
    const migration = await readFile(new URL("../prisma/migrations/20261203120000_database_authorization/migration.sql", import.meta.url), "utf8");
    await prisma.$executeRawUnsafe(migration.trim().replace(/;\s*$/, ""));
    assert.equal((await prisma.professor.findUnique({where: {id: "migration-prof"}})).canCreateCourses, false);
    assert.equal((await prisma.course.findUnique({where: {id: course.id}})).professorId, "migration-prof");
    await assert.rejects(prisma.professor.create({data: {email: "migration@rit.edu", fname: "Duplicate", lname: "Fixture"}}), error => error.code === "P2002");
    await prisma.course.delete({where: {id: course.id}});
    await prisma.professor.delete({where: {id: "migration-prof"}});
    console.log("Additive migration preserved ownership and enforces unique professor email.");
    const directory = fileURLToPath(new URL("../", import.meta.url));
    for (const test of ["students.integration.test.js", "sections.integration.test.js", "sectionPermissions.integration.test.js"]) {
        const result = spawnSync(process.execPath, ["tests/" + test, "--database"], {
            cwd: directory, env: {...process.env, DATABASE_URL: target.href, CMT_LOGIN_MODE: "dev"},
            encoding: "utf8", maxBuffer: 4 * 1024 * 1024, windowsHide: true
        });
        process.stdout.write(result.stdout || "");
        process.stderr.write(result.stderr || "");
        if (result.error) throw result.error;
        if (result.status !== 0) throw new Error("Integration test failed: " + test);
    }
} catch (error) {
    console.error(error.code || error.message);
    process.exitCode = 1;
} finally {
    await prisma.$disconnect();
    if (created) {
        await admin.$executeRawUnsafe("DROP DATABASE `" + database + "`");
        console.log("Removed the isolated test database.");
    }
    await admin.$disconnect();
}
