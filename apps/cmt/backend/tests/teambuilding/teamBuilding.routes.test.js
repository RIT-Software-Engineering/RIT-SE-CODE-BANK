// Team Builder account sync, community linking and checklist states.
// Usage (from apps/cmt/backend): node --test tests/teambuilding/*.test.js
import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import teamBuildingRouter from "../../routes/teamBuildingAccount.js";
import { syncTeamActions, toTeamBuildingUser } from "../../utils/teamBuilding.js";

const TB = "http://teambuilding.test";
process.env.TEAMBUILDING_API_URL = TB;

const json = (status, data) => new Response(JSON.stringify(data), {status, headers: {"Content-Type": "application/json"}});

const professor = {
    uid: "prof1234", email: "Pat.Prof@rit.edu", name: "Pat Q Prof",
    roles: ["instructor"], hasInstructorAccess: true,
};
const student = {
    uid: "stu1234", email: "stu1234@rit.edu", name: "Sam Student",
    roles: ["student"], hasInstructorAccess: false,
};

function fakePrisma({course, ownerId = "prof1234", updateError} = {}) {
    const updates = [];
    return {
        updates,
        professor: {findMany: async ({where}) => where.email === professor.email.toLowerCase() ? [{id: ownerId, email: where.email}] : []},
        student: {findUnique: async () => null},
        course: {
            findUnique: async ({where}) => (course && where.id === course.id ? course : null),
            update: async args => {
                if (updateError) throw updateError;
                updates.push(args);
                return {...course, ...args.data};
            },
        },
        sectionInstructor: {findUnique: async () => null},
        sectionTA: {findUnique: async () => null},
        tBEnrollment: {findUnique: async () => null},
    };
}

async function startApp(prisma) {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
        const who = req.get("x-test-user");
        if (who) {
            req.user = JSON.parse(who);
            req.cmtUser = req.user; // the real server sets this from the database
        }
        req.prisma = prisma;
        next();
    });
    app.use("/tb", teamBuildingRouter);
    app.use((err, _req, res, _next) => res.status(err.status || 500).json({error: err.userFacingMessage || "boom"}));
    const server = await new Promise(resolve => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
    const call = async (method, path, body, user = professor) => {
        const res = await fetch(`http://127.0.0.1:${server.address().port}/tb${path}`, {
            method,
            headers: {"content-type": "application/json", ...(user ? {"x-test-user": JSON.stringify(user)} : {})},
            body: body === undefined ? undefined : JSON.stringify(body),
        });
        return {status: res.status, body: await res.json().catch(() => null)};
    };
    return {server, call};
}

// Lets each test decide what the outside servers say. Requests to our own test app go through untouched.
function installFetch(t) {
    const realFetch = globalThis.fetch;
    const calls = [];
    const control = {tb: () => json(404, {}), workflows: () => json(200, {}), calls};
    t.mock.method(globalThis, "fetch", async (url, options = {}) => {
        const parsed = new URL(url);
        if (parsed.hostname === "127.0.0.1") return realFetch(url, options);
        const body = options.body ? JSON.parse(options.body) : undefined;
        const call = {method: options.method, path: parsed.pathname + parsed.search, body, origin: parsed.origin};
        calls.push(call);
        const handler = parsed.origin === TB ? control.tb : control.workflows;
        const result = await handler(call);
        if (result instanceof Error) throw result;
        return result;
    });
    return control;
}

test("toTeamBuildingUser maps CMT people to Team Builder users", () => {
    assert.deepEqual(toTeamBuildingUser(professor), {
        username: "prof1234", role: "MANAGER", email: "pat.prof@rit.edu", firstName: "Pat", lastName: "Q Prof",
    });
    assert.equal(toTeamBuildingUser(student).role, "USER");
    assert.equal(toTeamBuildingUser({email: "ABC1234@rit.edu", name: ""}).username, "abc1234");
    const oneName = toTeamBuildingUser({email: "x@rit.edu", name: "Cher"});
    assert.deepEqual([oneName.firstName, oneName.lastName], ["Cher", "-"]);
    const noName = toTeamBuildingUser({email: "x@rit.edu"});
    assert.deepEqual([noName.firstName, noName.lastName], ["x", "-"]);
});

test("POST /sync: creating and finding Team Builder accounts", async t => {
    const {server, call} = await startApp(fakePrisma());
    const tb = installFetch(t);
    try {
        await t.test("refuses someone who is not logged in", async () => {
            assert.equal((await call("POST", "/sync", undefined, null)).status, 401);
        });

        await t.test("refuses a person with no CMT role", async () => {
            const res = await call("POST", "/sync", undefined, {...professor, roles: []});
            assert.equal(res.status, 403);
            assert.equal(tb.calls.length, 0, "must not touch Team Builder");
        });

        await t.test("an existing account is returned and nothing is created", async () => {
            tb.calls.length = 0;
            tb.tb = () => json(200, {id: 7, username: "prof1234", role: "MANAGER"});
            const res = await call("POST", "/sync");
            assert.equal(res.status, 200);
            assert.deepEqual(res.body, {username: "prof1234", role: "MANAGER", created: false});
            assert.ok(!tb.calls.some(c => c.method === "POST"));
        });

        await t.test("a missing account is created with the mapped details", async () => {
            tb.calls.length = 0;
            tb.tb = ({method}) => method === "GET" ? json(404, {}) : json(201, {user: {username: "prof1234", role: "MANAGER"}});
            const res = await call("POST", "/sync");
            assert.equal(res.status, 201);
            assert.deepEqual(res.body, {username: "prof1234", role: "MANAGER", created: true});
            const create = tb.calls.find(c => c.method === "POST");
            assert.equal(create.path, "/create-user");
            assert.deepEqual(create.body, {
                username: "prof1234", role: "MANAGER", email: "pat.prof@rit.edu", firstName: "Pat", lastName: "Q Prof",
            });
        });

        await t.test("a student account is created as USER", async () => {
            tb.calls.length = 0;
            tb.tb = ({method}) => method === "GET" ? json(404, {}) : json(201, {user: {username: "stu1234", role: "USER"}});
            const res = await call("POST", "/sync", undefined, student);
            assert.equal(res.status, 201);
            assert.equal(tb.calls.find(c => c.method === "POST").body.role, "USER");
        });

        await t.test("usernames are looked up URL-encoded", async () => {
            tb.calls.length = 0;
            tb.tb = () => json(200, {id: 1, username: "x", role: "MANAGER"});
            await call("POST", "/sync", undefined, {...professor, uid: "a b&c"});
            assert.equal(tb.calls[0].path, "/user?username=a%20b%26c");
        });

        await t.test("losing a create race (409) re-looks the user up and succeeds", async () => {
            let gets = 0;
            tb.tb = ({method}) => {
                if (method === "GET") return ++gets === 1 ? json(404, {}) : json(200, {id: 7, username: "prof-id", role: "MANAGER"});
                return json(409, {});
            };
            const res = await call("POST", "/sync");
            assert.equal(res.status, 200);
            assert.equal(res.body.created, false);
        });

        await t.test("a 409 where the user still cannot be found is a clear 409", async () => {
            tb.tb = ({method}) => method === "GET" ? json(404, {}) : json(409, {});
            const res = await call("POST", "/sync");
            assert.equal(res.status, 409);
        });

        await t.test("any other create failure is a 502", async () => {
            tb.tb = ({method}) => method === "GET" ? json(404, {}) : json(500, {});
            assert.equal((await call("POST", "/sync")).status, 502);
        });

        await t.test("a failing lookup is a 502, not a created duplicate", async () => {
            tb.calls.length = 0;
            tb.tb = () => json(500, {});
            assert.equal((await call("POST", "/sync")).status, 502);
            assert.ok(!tb.calls.some(c => c.method === "POST"));
        });

        await t.test("Team Builder being unreachable is a 502", async () => {
            tb.tb = () => new Error("connection refused");
            const res = await call("POST", "/sync");
            assert.equal(res.status, 502);
            assert.equal(res.body.error, "Team Builder is unreachable");
        });

        await t.test("an instructor whose Team Builder account is only USER is told, not promoted", async () => {
            tb.tb = () => json(200, {id: 7, username: "prof-id", role: "USER"});
            const res = await call("POST", "/sync");
            assert.equal(res.status, 409);
            assert.match(res.body.error, /MANAGER/);
        });

        await t.test("a student whose account is MANAGER (or ADMIN) is fine", async () => {
            tb.tb = () => json(200, {id: 8, username: "stu1234", role: "ADMIN"});
            assert.equal((await call("POST", "/sync", undefined, student)).status, 200);
        });
    } finally {
        server.close();
    }
});

test("PUT /course/:courseId/community: linking a community to a section", async t => {
    const course = {id: 5, professorId: "prof1234", active: true, isTemplate: false};
    const prisma = fakePrisma({course});
    const {server, call} = await startApp(prisma);
    const tb = installFetch(t);
    const manager = {id: 42, username: "prof-id", role: "MANAGER"};
    const communities = [{id: 9, name: "Mine"}, {id: 10, name: "Also mine"}];
    const goodTb = ({path}) => path.startsWith("/user?") ? json(200, manager) : json(200, {communities});
    try {
        await t.test("refuses someone who is not logged in", async () => {
            assert.equal((await call("PUT", "/course/5/community", {communityId: 9}, null)).status, 401);
        });

        await t.test("a course that does not exist is a 404", async () => {
            tb.tb = goodTb;
            assert.equal((await call("PUT", "/course/999/community", {communityId: 9})).status, 404);
        });

        await t.test("a course id that is not a number is a 400", async () => {
            assert.equal((await call("PUT", "/course/abc/community", {communityId: 9})).status, 400);
        });

        await t.test("someone who does not teach the section is refused and nothing is saved", async () => {
            const other = fakePrisma({course, ownerId: "someone-else"});
            const stranger = await startApp(other);
            try {
                tb.tb = goodTb;
                const res = await stranger.call("PUT", "/course/5/community", {communityId: 9});
                assert.equal(res.status, 403);
                assert.equal(other.updates.length, 0);
            } finally { stranger.server.close(); }
        });

        await t.test("a missing, zero, negative, fractional or non-numeric community id is a 400", async () => {
            for (const communityId of [undefined, null, 0, -3, 1.5, "abc", {}]) {
                const res = await call("PUT", "/course/5/community", {communityId});
                assert.equal(res.status, 400, JSON.stringify(communityId));
                assert.equal(res.body.error, "Invalid community ID");
            }
        });

        await t.test("a person with no Team Builder account yet gets a 409", async () => {
            tb.tb = () => json(404, {});
            const res = await call("PUT", "/course/5/community", {communityId: 9});
            assert.equal(res.status, 409);
        });

        await t.test("a failing community lookup is a 502", async () => {
            tb.tb = ({path}) => path.startsWith("/user?") ? json(200, manager) : json(500, {});
            assert.equal((await call("PUT", "/course/5/community", {communityId: 9})).status, 502);
        });

        await t.test("a community that is not theirs is a 404, and it is looked up by their manager id", async () => {
            tb.calls.length = 0;
            tb.tb = goodTb;
            const res = await call("PUT", "/course/5/community", {communityId: 77});
            assert.equal(res.status, 404);
            assert.equal(prisma.updates.length, 0);
            assert.ok(tb.calls.some(c => c.path === "/communities?managerId=42"));
        });

        await t.test("a community id sent as a numeric string is accepted", async () => {
            prisma.updates.length = 0;
            tb.tb = goodTb;
            const res = await call("PUT", "/course/5/community", {communityId: "9"});
            assert.equal(res.status, 200);
            assert.equal(prisma.updates[0].data.communityId, 9);
        });

        await t.test("success saves the community and who manages it", async () => {
            prisma.updates.length = 0;
            tb.tb = goodTb;
            const res = await call("PUT", "/course/5/community", {communityId: 10});
            assert.equal(res.status, 200);
            assert.deepEqual(res.body, {communityId: 10, teamBuilder: null}); // the fake course has no students to push
            assert.deepEqual(prisma.updates, [{where: {id: 5}, data: {communityId: 10, communityManagerId: 42}}]);
        });
    } finally {
        server.close();
    }

    await t.test("a community already linked to another section is a 409", async () => {
        const dup = fakePrisma({course, updateError: Object.assign(new Error("unique"), {code: "P2002"})});
        const app = await startApp(dup);
        try {
            tb.tb = goodTb;
            const res = await app.call("PUT", "/course/5/community", {communityId: 9});
            assert.equal(res.status, 409);
            assert.match(res.body.error, /another section/);
        } finally { app.server.close(); }
    });

    await t.test("any other database error is not swallowed", async () => {
        const broken = fakePrisma({course, updateError: new Error("db down")});
        const app = await startApp(broken);
        try {
            tb.tb = goodTb;
            assert.equal((await app.call("PUT", "/course/5/community", {communityId: 9})).status, 500);
        } finally { app.server.close(); }
    });
});

test("syncTeamActions: Team Builder state -> workflow checklist", async t => {
    const codes = ["TEAM_CREATE_COMMUNITY", "TEAM_ADD_STUDENTS", "TEAM_FORMATION"];
    const course = {id: 5, communityId: 9, communityManagerId: 42, execWorkflowStateId: "exec-state"};
    const tb = installFetch(t);

    const treeWith = statuses => ({baseActionState: {children: [
        {id: "other", stateType: "notStarted", action: {metadata: [{key: "code", value: JSON.stringify("SESSION_0")}]}},
        {id: "group", stateType: "notStarted", action: {metadata: []}, children: codes.map((code, i) => ({
            id: `id-${code}`, stateType: statuses[i], action: {metadata: [{key: "code", value: JSON.stringify(code)}]},
        }))},
    ]}});

    async function run({community, current = ["notStarted", "notStarted", "notStarted"], prisma = fakePrisma({course})}) {
        tb.calls.length = 0;
        tb.tb = ({path}) => path.startsWith("/communities") ? json(200, {communities: community ? [community] : []}) : json(404, {});
        tb.workflows = ({method, path}) => method === "GET" && path.includes("/states/workflow/")
            ? json(200, treeWith(current)) : json(200, {});
        await syncTeamActions(prisma, course);
        const posts = tb.calls.filter(c => c.path.endsWith("/states/handleSubmit"))
            .map(c => [c.body.actionStateId, c.body.stateType]);
        return {posts, prisma};
    }

    const people = [{id: 1}, {id: 2}, {id: 3}];

    await t.test("a course with no linked community does nothing at all", async () => {
        tb.calls.length = 0;
        await syncTeamActions(fakePrisma({course}), {...course, communityId: null});
        assert.equal(tb.calls.length, 0);
    });

    await t.test("a course with no execution workflow does nothing at all", async () => {
        tb.calls.length = 0;
        await syncTeamActions(fakePrisma({course}), {...course, execWorkflowStateId: null});
        assert.equal(tb.calls.length, 0);
    });

    await t.test("an empty community completes only 'create community'", async () => {
        const {posts} = await run({community: {id: 9, users: [], teams: []}});
        assert.deepEqual(posts, [["id-TEAM_CREATE_COMMUNITY", "completed"]]);
    });

    await t.test("members but no teams: community and students are done, formation is not started", async () => {
        const {posts} = await run({community: {id: 9, users: people, teams: []}});
        assert.deepEqual(posts, [["id-TEAM_CREATE_COMMUNITY", "completed"], ["id-TEAM_ADD_STUDENTS", "completed"]]);
    });

    await t.test("some members on teams: formation is in progress", async () => {
        const {posts} = await run({community: {id: 9, users: people, teams: [{users: [{id: 1}, {id: 2}]}]}});
        assert.deepEqual(posts.at(-1), ["id-TEAM_FORMATION", "inProgress"]);
    });

    await t.test("every member on a team (across teams): formation is completed", async () => {
        const {posts} = await run({community: {id: 9, users: people, teams: [{users: [{id: 1}, {id: 2}]}, {users: [{id: 3}]}]}});
        assert.deepEqual(posts.at(-1), ["id-TEAM_FORMATION", "completed"]);
    });

    await t.test("a team that exists with nobody in the community is in progress, never completed", async () => {
        const {posts} = await run({community: {id: 9, users: [], teams: [{users: []}]}});
        assert.deepEqual(posts.at(-1), ["id-TEAM_FORMATION", "inProgress"]);
    });

    await t.test("steps already showing the right status are not re-posted", async () => {
        const {posts} = await run({
            community: {id: 9, users: people, teams: [{users: people}]},
            current: ["completed", "completed", "completed"],
        });
        assert.deepEqual(posts, []);
    });

    await t.test("a step goes backwards when Team Builder changes (members removed)", async () => {
        const {posts} = await run({
            community: {id: 9, users: [], teams: []},
            current: ["completed", "completed", "completed"],
        });
        assert.deepEqual(posts, [["id-TEAM_ADD_STUDENTS", "notStarted"], ["id-TEAM_FORMATION", "notStarted"]]);
    });

    await t.test("a checklist missing the Team steps (older course) is left alone without error", async () => {
        tb.calls.length = 0;
        tb.tb = () => json(200, {communities: [{id: 9, users: people, teams: []}]});
        tb.workflows = () => json(200, {baseActionState: {children: []}});
        await syncTeamActions(fakePrisma({course}), course);
        assert.ok(!tb.calls.some(c => c.path.endsWith("/states/handleSubmit")));
    });

    await t.test("a deleted community resets the steps and unlinks the section", async () => {
        const prisma = fakePrisma({course});
        const {posts} = await run({
            community: null, prisma,
            current: ["completed", "completed", "completed"],
        });
        assert.equal(posts.length, 3);
        assert.ok(posts.every(([, status]) => status === "notStarted"));
        assert.deepEqual(prisma.updates, [{where: {id: 5}, data: {communityId: null, communityManagerId: null}}]);
    });

    await t.test("a community owned by someone else's list is treated as deleted (matched by id)", async () => {
        const prisma = fakePrisma({course});
        await run({community: {id: 123, users: people, teams: []}, prisma});
        assert.equal(prisma.updates.length, 1);
    });

    await t.test("a failing Team Builder lookup throws and changes nothing", async () => {
        tb.calls.length = 0;
        const prisma = fakePrisma({course});
        tb.tb = () => json(500, {});
        await assert.rejects(() => syncTeamActions(prisma, course), error => error.status === 502);
        assert.equal(prisma.updates.length, 0);
        assert.ok(!tb.calls.some(c => c.path.endsWith("/states/handleSubmit")));
    });
});
