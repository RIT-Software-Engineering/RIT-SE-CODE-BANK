// Copying a section's enrolled students into its Team Builder community.
// Usage (from apps/cmt/backend): node --test tests/teambuilding/*.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { findOrCreateUser, pushStudentsToCommunity } from "../../utils/teamBuilding.js";

process.env.TEAMBUILDING_API_URL = "http://teambuilding.test";

const json = (status, data) => new Response(JSON.stringify(data), {status, headers: {"Content-Type": "application/json"}});

const ana = {email: "Ana1111@rit.edu", firstName: "Ana", lastName: "Ames"};
const ben = {email: "ben2222@rit.edu", firstName: "Ben", lastName: "Boyd"};
const linked = {communityId: 9, communityManagerId: 42};

function fakePrisma({course = linked, students = [ana, ben]} = {}) {
    return {
        course: {findUnique: async () => course},
        tBEnrollment: {findMany: async () => students},
    };
}

/**
 * A pretend Team Builder. It remembers accounts and community members, so tests can check the result.
 * `fail(call)` may return a status code to make one request fail.
 */
function fakeTeamBuilder(t, {accounts = [], members = [], communityId = 9, fail = () => null} = {}) {
    const state = {accounts: [...accounts], members: [...members], calls: [], nextId: 100};
    t.mock.method(globalThis, "fetch", async (url, options = {}) => {
        const {pathname, searchParams} = new URL(url);
        const body = options.body ? JSON.parse(options.body) : undefined;
        const call = {method: options.method, path: pathname, body};
        state.calls.push(call);

        const status = fail(call);
        if (status) return json(status, {});

        if (pathname === "/user") {
            const found = state.accounts.find(user => user.username === searchParams.get("username"));
            return found ? json(200, found) : json(404, {});
        }
        if (pathname === "/create-user") {
            const user = {id: state.nextId++, ...body};
            state.accounts.push(user);
            return json(201, {user});
        }
        if (pathname === "/communities") {
            return json(200, {communities: [{id: communityId, users: state.members.map(id => ({id}))}]});
        }
        state.members.push(body.userId);
        return json(200, {});
    });
    return state;
}

const creates = state => state.calls.filter(call => call.path === "/create-user");
const adds = state => state.calls.filter(call => call.path.endsWith("/add-user"));

test("a section with no linked community is skipped", async t => {
    const tb = fakeTeamBuilder(t);
    assert.equal(await pushStudentsToCommunity(fakePrisma({course: {communityId: null}}), 5), null);
    assert.equal(tb.calls.length, 0);
});

test("each student gets a USER account with their name and email, and joins the community", async t => {
    const tb = fakeTeamBuilder(t);
    assert.deepEqual(await pushStudentsToCommunity(fakePrisma(), 5), {added: 2, failed: 0});
    assert.deepEqual(creates(tb)[0].body,
        {username: "ana1111", role: "USER", email: "ana1111@rit.edu", firstName: "Ana", lastName: "Ames"});
    assert.equal(tb.members.length, 2);
    assert.ok(adds(tb).every(call => call.path === "/community/9/add-user"));
});

test("running it twice adds nobody the second time", async t => {
    const tb = fakeTeamBuilder(t);
    await pushStudentsToCommunity(fakePrisma(), 5);
    assert.deepEqual(await pushStudentsToCommunity(fakePrisma(), 5), {added: 0, failed: 0});
    assert.equal(creates(tb).length, 2);
    assert.equal(tb.members.length, 2);
});

test("an existing account is reused, and an existing member is left alone", async t => {
    const tb = fakeTeamBuilder(t, {accounts: [{id: 1, username: "ana1111"}], members: [1]});
    assert.deepEqual(await pushStudentsToCommunity(fakePrisma(), 5), {added: 1, failed: 0});
    assert.equal(creates(tb).length, 1);
});

test("one student failing does not stop the others", async t => {
    fakeTeamBuilder(t, {fail: call => call.path === "/create-user" && call.body.username === "ana1111" ? 500 : null});
    assert.deepEqual(await pushStudentsToCommunity(fakePrisma(), 5), {added: 1, failed: 1});
});

test("a failed add is counted", async t => {
    fakeTeamBuilder(t, {fail: call => call.path.endsWith("/add-user") ? 500 : null});
    assert.deepEqual(await pushStudentsToCommunity(fakePrisma(), 5), {added: 0, failed: 2});
});

test("an enrollment with no email is counted as failed", async t => {
    fakeTeamBuilder(t);
    const prisma = fakePrisma({students: [{email: null, firstName: "No", lastName: "Email"}, ben]});
    assert.deepEqual(await pushStudentsToCommunity(prisma, 5), {added: 1, failed: 1});
});

test("Team Builder being down reports an error instead of throwing", async t => {
    t.mock.method(globalThis, "fetch", async () => { throw new Error("connection refused"); });
    assert.deepEqual(await pushStudentsToCommunity(fakePrisma(), 5), {error: true});
});

test("a community that no longer exists reports an error and creates nobody", async t => {
    const tb = fakeTeamBuilder(t, {communityId: 123});
    assert.deepEqual(await pushStudentsToCommunity(fakePrisma(), 5), {error: true});
    assert.equal(creates(tb).length, 0);
});

test("losing a create race looks the account up again", async t => {
    let lookups = 0;
    t.mock.method(globalThis, "fetch", async url => {
        if (new URL(url).pathname === "/create-user") return json(409, {});
        return ++lookups === 1 ? json(404, {}) : json(200, {id: 7, username: "ana1111"});
    });
    assert.deepEqual(await findOrCreateUser({username: "ana1111"}), {user: {id: 7, username: "ana1111"}, created: false});
});
