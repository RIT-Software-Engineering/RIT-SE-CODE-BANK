import { PrismaClient } from "./generated/client/index.js";
import { backfillCmtAccess } from "../utils/cmtAccessBackfill.js";

const prisma = new PrismaClient();
const args = process.argv.slice(2);
const values = prefix => args.filter(arg => arg.startsWith(prefix)).map(arg => arg.slice(prefix.length));
try {
    const unknown = args.filter(arg => !["--apply", "--normalize"].includes(arg) && !arg.startsWith("--grant-email=") && !arg.startsWith("--revoke-email="));
    if (unknown.length) throw new Error("Use --normalize, --grant-email=<email>, --revoke-email=<email>, and optional --apply");
    const report = await backfillCmtAccess(prisma, {apply: args.includes("--apply"), normalize: args.includes("--normalize"),
        grantEmails: values("--grant-email="), revokeEmails: values("--revoke-email=")});
    console.log(JSON.stringify(report, null, 2));
    if (!report.apply) console.log("Preview only. Add --apply to write the requested changes.");
    if (report.issues.length) process.exitCode = 1;
} catch (error) {
    if (error.report) console.error(JSON.stringify(error.report, null, 2));
    console.error(error.userFacingMessage || "Access backfill failed. Check the schema and command arguments.");
    process.exitCode = 1;
} finally {
    await prisma.$disconnect();
}
