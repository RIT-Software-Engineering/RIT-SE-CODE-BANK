// Saving the start date or meeting days fills in session dates and skips holidays.
// Usage (from apps/cmt/backend):
//   npx dotenv -e ../.env -- node tests/holidays/sessionDates.integration.test.js --database
import assert from "node:assert/strict";
import test from "node:test";
import { startHarness } from "./fixtures.js";

test("session dates and holidays", {skip: !process.argv.includes("--database")}, async t => {
    const h = await startHarness("../../routes/course.js");
    const {prisma, call} = h;

    const datesFor = async ({startDate, days, holidays = [], count = 4}) => {
        const course = await h.makeCourse();
        for (let sessionNum = 1; sessionNum <= count; sessionNum++) {
            await prisma.session.create({data: {courseId: course.id, sessionNum}});
        }
        for (const [date, endDate] of holidays) {
            await prisma.holiday.create({data: {
                courseId: course.id, name: "Break",
                date: new Date(date), endDate: endDate ? new Date(endDate) : null,
            }});
        }
        const res = await call("PUT", `/${course.id}`, {startDate, days});
        assert.equal(res.status, 200, JSON.stringify(res.body));
        const sessions = await prisma.session.findMany({where: {courseId: course.id}, orderBy: {sessionNum: "asc"}});
        return sessions.map(session => session.date);
    };

    try {
        await t.test("a one-day holiday is skipped, across the clock change", async () => {
            assert.deepEqual(await datesFor({startDate: "2027-03-08", days: "Mo, We", holidays: [["2027-03-15"]]}),
                ["2027-03-08", "2027-03-10", "2027-03-17", "2027-03-22"]);
        });

        await t.test("every day of a break is skipped, including the last", async () => {
            assert.deepEqual(await datesFor({startDate: "2027-03-08", days: "Mo, We", holidays: [["2027-03-10", "2027-03-17"]]}),
                ["2027-03-08", "2027-03-22", "2027-03-24", "2027-03-29"]);
        });

        await t.test("a course starting mid-week uses its start date", async () => {
            assert.deepEqual(await datesFor({startDate: "2027-01-13", days: "Mo, We", count: 3}),
                ["2027-01-13", "2027-01-18", "2027-01-20"]);
        });

        await t.test("Thursday is written Tr", async () => {
            assert.deepEqual(await datesFor({startDate: "2027-01-11", days: "Tu, Tr", count: 3}),
                ["2027-01-12", "2027-01-14", "2027-01-19"]);
        });
    } finally {
        await h.stop();
    }
});
