import assert from "node:assert/strict";
import test from "node:test";
import { parse } from "csv-parse/sync";
import { normalizeRosterRows } from "../utils/rosterFormats.js";
import { prepareStudentRoster } from "../utils/students.js";

// Parse exactly as the roster upload route does.
const csv = text => parse(text, {bom: true, columns: true, skip_empty_lines: true, trim: true});

const myCourses = "﻿Name,Pronouns,UserName,Email,Role,LastAccessed\n" +
    "\"Doe, Jane\",she/her,jd1234,Jane.Doe@RIT.edu,Student,2026-12-01 10:00\n" +
    "Sam Q Lee,,sql5678,,Student,\n" +
    "\"Smith, Pat\",,ps0001,ps0001@rit.edu,Instructor,2026-12-02\n" +
    "Teaching Helper,,th2222,th2222@rit.edu,TA,\n" +
    "Cher,,cc3333,cc3333@rit.edu,student,\n";

test("MyCourses exports keep only student rows and split names", () => {
    const {rows, skipped} = normalizeRosterRows(csv(myCourses));
    assert.equal(skipped, 2);
    assert.deepEqual(rows, [
        {email: "Jane.Doe@RIT.edu", firstName: "Jane", lastName: "Doe", rowNumber: 2},
        {email: "sql5678@rit.edu", firstName: "Sam Q", lastName: "Lee", rowNumber: 3},
        {email: "cc3333@rit.edu", firstName: "Cher", lastName: "", rowNumber: 6}
    ]);
});

test("pronouns, usernames and access times are never passed on", () => {
    const {rows} = normalizeRosterRows(csv(myCourses));
    for (const row of rows) assert.deepEqual(Object.keys(row).sort(), ["email", "firstName", "lastName", "rowNumber"]);
    const entries = prepareStudentRoster(rows);
    assert.deepEqual(entries[0], {email: "jane.doe@rit.edu", fname: "Jane", lname: "Doe"});
    assert.ok(!JSON.stringify(entries).includes("she/her"));
});

test("the legacy roster format passes through unchanged", () => {
    const {rows, skipped} = normalizeRosterRows(csv("email,firstName,lastName,studentId\na@rit.edu,Ann,Example,123\n"));
    assert.equal(skipped, 0);
    assert.deepEqual(rows, [{email: "a@rit.edu", firstName: "Ann", lastName: "Example", rowNumber: 2}]);
});

test("errors report the original CSV line after filtering", () => {
    const text = "Name,UserName,Email,Role\nProf X,px1,px1@rit.edu,Instructor\nBad Row,,not-an-email,Student\n";
    assert.throws(() => prepareStudentRoster(normalizeRosterRows(csv(text)).rows),
        error => /CSV row 3:/.test(error.userFacingMessage) && error.status === 400);
});

test("an unsafe username is not turned into an email", () => {
    const {rows} = normalizeRosterRows(csv("Name,UserName,Email,Role\nA B,a b@x,,Student\n"));
    assert.equal(rows[0].email, "");
    assert.throws(() => prepareStudentRoster(rows), error => /CSV row 2:/.test(error.userFacingMessage));
});

test("a roster with no student rows is rejected", () => {
    assert.throws(() => normalizeRosterRows(csv("Name,Email,Role\nProf,p@rit.edu,Instructor\n")),
        error => error.status === 400 && /No student rows/.test(error.userFacingMessage));
});
