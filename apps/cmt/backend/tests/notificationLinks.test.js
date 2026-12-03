import assert from "node:assert/strict";
import test from "node:test";
import { getCtaFor, withCta } from "../utils/notificationLinks.js";

const saved = {BASE_URL: process.env.BASE_URL, FRONTEND_URL: process.env.FRONTEND_URL};
test.beforeEach(() => { delete process.env.FRONTEND_URL; });
test.afterEach(() => {
    for (const [key, value] of Object.entries(saved)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
    }
});

// Test links
test("schedule-related notifs link to the sessions section of the course", () => {
    process.env.BASE_URL = "https://apps.example.edu";
    const expected = {url: "https://apps.example.edu/cmt/courses/5#sessions", label: "View schedule"};
    for (const event of ["holiday", "holiday_update", "class_cancelled", "content_moved"]) {
        const actual = getCtaFor({event, courseId: 5});
        assert.deepEqual(actual, expected);
    }
});

test("material changes link to the materials section", () => {
    process.env.BASE_URL = "https://apps.example.edu";
    const expected = {url: "https://apps.example.edu/cmt/courses/5#materials", label: "View materials"};
    const actual = getCtaFor({event: "material_changed", courseId: 5});
    assert.deepEqual(actual, expected);
});

test("course start links to the course", () => {
    process.env.BASE_URL = "https://apps.example.edu";
    const expected = "https://apps.example.edu/cmt/courses/5";
    const actual = getCtaFor({event: "course_started", courseId: 5});
    assert.equal(actual.url, expected);
});

test("a trailing slash on BASE_URL does not double up", () => {
    process.env.BASE_URL = "https://apps.example.edu/";
    const expected = "https://apps.example.edu/cmt/courses/5";
    const actual = getCtaFor({event: "course_started", courseId: 5});
    assert.equal(actual.url, expected);
});

test("several trailing slashes on BASE_URL do not double up", () => {
    process.env.BASE_URL = "https://apps.example.edu//";
    const expected = "https://apps.example.edu/cmt/courses/5";
    const actual = getCtaFor({event: "course_started", courseId: 5});
    assert.equal(actual.url, expected);
});

// Test base url
test("falls back to the local frontend when neither URL is set", () => {
    delete process.env.BASE_URL;
    const port = Number(process.env.PORT) || 3010;
    const expected = `http://localhost:${port}/cmt/courses/5`;
    const actual = getCtaFor({event: "course_started", courseId: 5});
    assert.equal(actual.url, expected);
});

test("FRONTEND_URL wins over BASE_URL", () => {
    process.env.BASE_URL = "http://localhost:5010";
    process.env.FRONTEND_URL = "http://localhost:3010";
    const expected = "http://localhost:3010/cmt/courses/5";
    const actual = getCtaFor({event: "course_started", courseId: 5});
    assert.equal(actual.url, expected);
});

test("an empty FRONTEND_URL is ignored", () => {
    process.env.FRONTEND_URL = "";
    process.env.BASE_URL = "https://apps.example.edu";
    const expected = "https://apps.example.edu/cmt/courses/5";
    const actual = getCtaFor({event: "course_started", courseId: 5});
    assert.equal(actual.url, expected);
});

test("a BASE_URL with a path prefix keeps it", () => {
    process.env.BASE_URL = "https://apps.example.edu/portal";
    const expected = "https://apps.example.edu/portal/cmt/courses/5";
    const actual = getCtaFor({event: "course_started", courseId: 5});
    assert.equal(actual.url, expected);
});

test("a BASE_URL without http(s) gives no link instead of a broken link", t => {
    t.mock.method(console, "warn", () => {});
    process.env.BASE_URL = "apps.example.edu";
    assert.equal(getCtaFor({event: "course_started", courseId: 5}), undefined);
    t.mock.restoreAll();
});

// Edge Cases
test("notifications with no destination get no link", () => {
    assert.equal(getCtaFor({event: "something_new", courseId: 5}), undefined);
    assert.equal(getCtaFor({event: "holiday"}), undefined);
});

test("a missing notification gives no link", () => {
    assert.equal(getCtaFor(undefined), undefined);
    assert.equal(getCtaFor({}), undefined);
});

test("nonexistent events don't return a cta button instead of crashing", () => {
    for (const event of ["random_event", "2", "event_doesnt_exist"]) {
        assert.equal(getCtaFor({event, courseId: 5}), undefined);
    }
});

test("the course id may be a string", () => {
    process.env.BASE_URL = "https://apps.example.edu";
    const expected = "https://apps.example.edu/cmt/courses/5";
    const actual = getCtaFor({event: "course_started", courseId: "5"});
    assert.equal(actual.url, expected);
});

test("every destination has a label and an absolute URL", () => {
    process.env.BASE_URL = "https://apps.example.edu";
    for (const event of ["holiday", "holiday_update", "class_cancelled", "content_moved", "material_changed", "course_started"]) {
        const cta = getCtaFor({event, courseId: 5});
        assert.ok(cta.label, `${event} has no label`);
        assert.match(cta.url, /^https:\/\//);
    }
});

test("withCta adds the button to a stored context without touching the rest", () => {
    process.env.BASE_URL = "https://apps.example.edu";
    const stored = {subject: "ABC: Holiday", holidayName: "Thanksgiving"};
    const context = withCta(stored, {event: "holiday", courseId: 5});
    assert.equal(context.cta.label, "View schedule");
    assert.equal(context.holidayName, "Thanksgiving");
    assert.deepEqual(stored, {subject: "ABC: Holiday", holidayName: "Thanksgiving"});
});

test("withCta works when there is no context at all", () => {
    process.env.BASE_URL = "https://apps.example.edu";
    assert.deepEqual(Object.keys(withCta(undefined, {event: "holiday", courseId: 5})), ["cta"]);
});

test("withCta leaves the context alone when there is no destination", () => {
    const stored = {subject: "x"};
    // using nonexistent event - will have no destination
    const resultWithContext = withCta(stored, {event: "something_new", courseId: 5});
    const resultWithoutContext = withCta(undefined, {event: "something_new", courseId: 5});
    assert.equal(resultWithContext, stored);
    assert.equal(resultWithoutContext, undefined);
});
