import assert from "node:assert/strict";
import test from "node:test";
import { buildReminderContext, dueToInstant, validateDueAt } from "../../utils/noteReminders.js";

const iso = date => date.toISOString();

// ---------- dueToInstant ----------
test("summer time (EDT) is 4 hours behind UTC", () => {
    assert.equal(iso(dueToInstant("2026-07-01T09:00")), "2026-07-01T13:00:00.000Z");
});
test("winter time (EST) is 5 hours behind UTC", () => {
    assert.equal(iso(dueToInstant("2026-12-01T09:00")), "2026-12-01T14:00:00.000Z");
});
test("the day clocks fall back (2026-11-01) uses standard time at 9am", () => {
    assert.equal(iso(dueToInstant("2026-11-01T09:00")), "2026-11-01T14:00:00.000Z");
});
test("the day clocks spring forward (2026-03-08) uses daylight time at 9am", () => {
    assert.equal(iso(dueToInstant("2026-03-08T09:00")), "2026-03-08T13:00:00.000Z");
});
test("minutes are kept", () => {
    assert.equal(iso(dueToInstant("2026-07-01T09:30")), "2026-07-01T13:30:00.000Z");
});
test("midnight is the start of the campus day", () => {
    assert.equal(iso(dueToInstant("2026-07-01T00:00")), "2026-07-01T04:00:00.000Z");
});

// ---------- validateDueAt ----------
const FUTURE = "2999-01-01T09:00";
const PAST = "2000-01-01T09:00";

test("no due date is fine", () => {
    assert.equal(validateDueAt(null), null);
    assert.equal(validateDueAt(undefined), null);
});
test("a future date is fine", () => {
    assert.equal(validateDueAt(FUTURE), null);
});
test("a past date is rejected", () => {
    assert.equal(validateDueAt(PAST), "Due date cannot be in the past");
});
test("an edit that keeps an old past date is allowed", () => {
    assert.equal(validateDueAt(PAST, PAST), null);
});
test("an edit to a different past date is rejected", () => {
    assert.equal(validateDueAt(PAST, "1999-01-01T09:00"), "Due date cannot be in the past");
});
test("an edit to a different future date is fine", () => {
    assert.equal(validateDueAt(FUTURE, "2998-01-01T09:00"), null);
});

for (const badDate of [
    "", "2999-01-01", "2999-01-01 09:00", "2999-01-01T09:00:00", "2999-01-01T9:00", 12345, {}, [],
    "2999-02-30T10:00", // no such day
    "2999-13-01T10:00", // no such month
    "2999-01-01T09:99", // no such minute
    "2999-01-01T24:00",
    "2999-01-01T25:00",
    "2999-99-99T99:99",
]) {
    test(`rejects ${JSON.stringify(badDate)} without throwing`, () => {
        assert.equal(validateDueAt(badDate), "Invalid due date format");
    });
}

test("accepts the last minute of a real day, including a leap day", () => {
    assert.equal(validateDueAt("2999-12-31T23:59"), null);
    assert.equal(validateDueAt("2996-02-29T10:00"), null); // 2996 is a leap year
});
test("rejects Feb 29 in a year that is not a leap year", () => {
    assert.equal(validateDueAt("2997-02-29T10:00"), "Invalid due date format");
});

// ---------- buildReminderContext ----------
const course = {classId: "SWEN-261", section: "01"};
const when = new Date("2026-12-01T14:00:00Z");
const build = text => buildReminderContext(course, {id: "note-1", text}, when);

test("the subject is 'Course: Reminder - preview'", () => {
    assert.equal(build("Bring the rubric").subject, "SWEN-261-01: Reminder - Bring the rubric");
});
test("a course without a section uses the class id alone", () => {
    assert.equal(buildReminderContext({classId: "SWEN-261"}, {id: "n", text: "x"}, when).subject, "SWEN-261: Reminder - x");
});
test("exactly 20 characters gets no ellipsis", () => {
    assert.ok(build("12345678901234567890").subject.endsWith("Reminder - 12345678901234567890"));
});
test("21 characters is cut to 20 plus an ellipsis", () => {
    assert.ok(build("123456789012345678901").subject.endsWith("Reminder - 12345678901234567890..."));
});
test("a space at the cut is trimmed before the ellipsis", () => {
    assert.ok(build("abcdefghijklmnopqrs tuvwxyz").subject.endsWith("Reminder - abcdefghijklmnopqrs..."));
});
test("newlines and repeated spaces collapse to single spaces", () => {
    assert.ok(build("Line one\n\n   line   two").subject.endsWith("Reminder - Line one line two"));
});
test("emoji are not split in half", () => {
    assert.ok(build("🎉".repeat(21)).subject.endsWith("Reminder - " + "🎉".repeat(20) + "..."));
});
test("the full text and id are kept for the template", () => {
    const text = "x".repeat(300);
    const context = build(text);
    assert.equal(context.noteText, text);
    assert.equal(context.noteId, "note-1");
    assert.equal(context.courseName, "SWEN-261-01");
});
test("the due label is in Eastern time", () => {
    assert.match(build("x").dueLabel, /^Dec 1, 9:00\sAM ET$/);
});