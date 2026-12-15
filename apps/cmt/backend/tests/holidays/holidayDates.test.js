// Usage: node --test tests/holidays/holidayDates.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { getReminderDate, validateSendDate } from "../../utils/notifier.js";
import { latestNotifyTime } from "../../utils/courseClock.js";

const day = text => new Date(`${text}T00:00:00.000Z`);

test("the automatic reminder is 7 days before the holiday", () => {
    assert.equal(getReminderDate({date: day("2099-06-20")}).toISOString(), "2099-06-13T00:00:00.000Z");
});

test("working out the reminder date does not change the holiday", () => {
    const holiday = {date: day("2099-06-20")};
    getReminderDate(holiday);
    assert.equal(holiday.date.toISOString(), "2099-06-20T00:00:00.000Z");
});

test("a send time before the cutoff is accepted", () => {
    const result = validateSendDate("2099-06-18T12:00:00.000Z", latestNotifyTime(day("2099-06-20")));
    assert.equal(result.whenToSend.toISOString(), "2099-06-18T12:00:00.000Z");
});

test("bad send times are refused", () => {
    const cutoff = latestNotifyTime(day("2099-06-20"));
    assert.equal(validateSendDate("not a date", cutoff).error, "Invalid send time");
    assert.equal(validateSendDate(undefined, cutoff).error, "Invalid send time");
    assert.equal(validateSendDate("2000-01-01T00:00:00.000Z", cutoff).error, "Send time must be in the future");
    assert.equal(validateSendDate("2099-06-20T12:00:00.000Z", cutoff).error,
        "Send time must be by 8:00pm Eastern time the day before");
    assert.match(validateSendDate("2099-06-18T12:00:00.000Z", latestNotifyTime(day("2000-01-02"))).error, /too late/);
});
