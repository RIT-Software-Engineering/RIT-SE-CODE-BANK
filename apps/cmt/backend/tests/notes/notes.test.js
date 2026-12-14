import assert from "node:assert/strict";
import test from "node:test";
import { isNoteAction, toNote } from "../../utils/notes.js";

const child = (stateType, extra = {}, metadata = {}) => ({
    id: "state-1",
    stateType,
    action: {
        description: "Remember this",
        metadata: Object.entries(metadata).map(([key, value]) => ({key, value: JSON.stringify(value)})),
        ...extra,
    },
});

// ---------- isNoteAction ----------
test("recognises the note code", () => {
    assert.equal(isNoteAction({metadata: {code: JSON.stringify("NOTE_TO_SELF")}}), true);
});
test("other codes are not notes", () => {
    assert.equal(isNoteAction({metadata: {code: JSON.stringify("SESSION_0")}}), false);
});
test("missing pieces are not notes", () => {
    assert.equal(isNoteAction(undefined), false);
    assert.equal(isNoteAction({}), false);
    assert.equal(isNoteAction({metadata: {}}), false);
});
test("a code that is not valid JSON is false and logged, not thrown", t => {
    const log = t.mock.method(console, "error", () => {});
    assert.equal(isNoteAction({metadata: {code: "NOTE_TO_SELF"}}), false);
    assert.equal(log.mock.callCount(), 1);
});

// ---------- toNote ----------
test("maps workflow states to note statuses", () => {
    assert.equal(toNote(child("notStarted")).status, "open");
    assert.equal(toNote(child("completed")).status, "done");
    assert.equal(toNote(child("hidden")).status, "archived");
});
test("any other state counts as open", () => {
    assert.equal(toNote(child("inProgress")).status, "open");
    assert.equal(toNote(child(undefined)).status, "open");
});
test("reads text and id", () => {
    const note = toNote(child("notStarted"));
    assert.equal(note.id, "state-1");
    assert.equal(note.text, "Remember this");
});
test("a missing action or description gives empty text", () => {
    assert.equal(toNote({id: "x", stateType: "notStarted"}).text, "");
    assert.equal(toNote(child("notStarted", {description: undefined})).text, "");
});
test("reads dates and target from the metadata", () => {
    const note = toNote(child("notStarted", {}, {
        createdAt: "2026-11-01T10:00:00.000Z", updatedAt: "2026-11-02T10:00:00.000Z", dueAt: "2999-01-01T09:00",
    }));
    assert.equal(note.createdAt, "2026-11-01T10:00:00.000Z");
    assert.equal(note.lastUpdatedAt, "2026-11-02T10:00:00.000Z");
    assert.equal(note.dueAt, "2999-01-01T09:00");
});
test("missing metadata keys become null", () => {
    const note = toNote(child("notStarted"));
    assert.equal(note.dueAt, null);
    assert.equal(note.createdAt, null);
});
test("a metadata value saved as null stays null", () => {
    const note = toNote(child("notStarted", {}, {dueAt: null}));
    assert.equal(note.dueAt, null);
});