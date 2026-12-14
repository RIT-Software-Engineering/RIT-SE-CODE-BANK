import assert from "node:assert/strict";
import test from "node:test";
import { buildTarget } from "../../utils/noteTargets.js";

test("null input means remove the tie", async () => {
    assert.deepEqual(await buildTarget(1, null), {target: null});
});

for (const bad of [undefined, "holiday", 5, true, [], [{type: "holiday", id: 1}]]) {
    test(`a target that is ${JSON.stringify(bad)} is not an object`, async () => {
        assert.deepEqual(await buildTarget(1, bad), {error: "Invalid target"});
    });
}

for (const type of [undefined, null, "", "course", "Holiday", "constructor", 5]) {
    test(`type ${String(type)} is rejected`, async () => {
        assert.deepEqual(await buildTarget(1, {type, id: 1}), {error: "Invalid target type"});
    });
}

for (const id of [undefined, null, "5", 0, -1, 1.5, NaN, Infinity, {}]) {
    test(`id ${String(id)} is rejected`, async () => {
        assert.deepEqual(await buildTarget(1, {type: "session", id}), {error: "Invalid target id"});
    });
}

test("an empty object has no type", async () => {
    assert.deepEqual(await buildTarget(1, {}), {error: "Invalid target type"});
});

test("a type with stray whitespace or in an array is rejected", async () => {
    assert.deepEqual(await buildTarget(1, {type: "holiday ", id: 1}), {error: "Invalid target type"});
    assert.deepEqual(await buildTarget(1, {type: ["holiday"], id: 1}), {error: "Invalid target type"});
});

test("an object that is not plain (a Date) has no type", async () => {
    assert.deepEqual(await buildTarget(1, new Date()), {error: "Invalid target type"});
});

test("a falsy non-null target is invalid, not 'no target'", async () => {
    for (const bad of [false, 0, ""]) {
        assert.deepEqual(await buildTarget(1, bad), {error: "Invalid target"});
    }
});

test("validation runs before any database lookup", async () => {
    assert.deepEqual(await buildTarget(-1, {type: "nope", id: 1}), {error: "Invalid target type"});
});