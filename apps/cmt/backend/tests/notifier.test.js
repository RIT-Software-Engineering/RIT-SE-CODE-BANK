import assert from "node:assert/strict";
import test from "node:test";
import { sendIf, validateSendDate } from "../utils/notifier.js";

// ---------- sendIf ----------
test("sendIf: reminders send before the course has started", () => {
    assert.equal(sendIf(false, "note_reminder"), true);
});
test("sendIf: every other notice waits for Start Course", () => {
    for (const event of ["holiday", "holiday_update", "class_cancelled", "content_moved", "material_changed", "course_started"]) {
        assert.equal(sendIf(false, event), false, `${event} should wait`);
    }
});
test("sendIf: everything sends once the course has started", () => {
    for (const event of ["note_reminder", "holiday", "class_cancelled", "course_started"]) {
        assert.equal(sendIf(true, event), true, `${event} should send`);
    }
});
test("sendIf: an unknown event waits until the course has started", () => {
    assert.equal(sendIf(false, "something_new"), false);
    assert.equal(sendIf(false, undefined), false);
});

// ---------- validateSendDate ----------
test("validateSendDate: a future time is accepted and returned as a Date", () => {
    const result = validateSendDate("2999-01-01T14:00:00Z");
    assert.equal(result.error, undefined);
    assert.equal(result.whenToSend.toISOString(), "2999-01-01T14:00:00.000Z");
});
test("validateSendDate: a Date object works too", () => {
    assert.ok(validateSendDate(new Date("2999-01-01T14:00:00Z")).whenToSend);
});
test("validateSendDate: a past time is refused", () => {
    assert.equal(validateSendDate("2000-01-01T14:00:00Z").error, "Send time must be in the future");
});
test("validateSendDate: garbage is refused", () => {
    for (const bad of ["not a date", "", "2999-99-99"]) {
        assert.equal(validateSendDate(bad).error, "Invalid send time", JSON.stringify(bad));
    }
});
test("validateSendDate: a time after the latest allowed time is refused", () => {
    const result = validateSendDate("2999-06-01T14:00:00Z", "2999-01-01T14:00:00Z");
    assert.equal(result.error, "Send time must be by 8:00pm Eastern time the day before");
});
test("validateSendDate: a time before the latest allowed time is accepted", () => {
    assert.ok(validateSendDate("2998-06-01T14:00:00Z", "2999-01-01T14:00:00Z").whenToSend);
});
test("validateSendDate: a latest time that already passed says it is too late, even for a good send time", () => {
    const result = validateSendDate("2999-01-01T14:00:00Z", "2000-01-01T14:00:00Z");
    assert.match(result.error, /too late/);
});