import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ShibbLoginPage, { institutionalLoginUrl } from "./pages/ShibbLoginPage.jsx";
import { AuthContext, AuthProvider } from "./contexts/AuthContext.jsx";
import RequireAuth from "./components/RequireAuth.jsx";
import SiteNav from "./components/SiteNav.jsx";

jest.mock("./utils/api.js", () => ({API_BASE: "/api/cmt", AUTH_BASE: "/auth", CMTJsonFetch: jest.fn()}));
jest.mock("./utils/auth.js", () => ({logout: jest.fn()}));

const response = (body, status = 200) => ({status, ok: status >= 200 && status < 300, json: async () => body});
const learner = {email: "student@rit.edu", roles: ["student"], canCreateCourses: false, expiresInMs: null};
function mount(user, path = "/login?shibb=callback", auth = {}) {
    const value = {user, status: user ? "authenticated" : "anonymous", refresh: jest.fn(), signOut: jest.fn(), ...auth};
    const view = render(<MemoryRouter initialEntries={[path]}><AuthContext.Provider value={value}>
        <Routes>
            <Route path="/login" element={<ShibbLoginPage />} />
            <Route path="/" element={<div>Instructor homepage</div>} />
            <Route path="/student/courses" element={<div>Student homepage</div>} />
            <Route path="/teaching" element={<div>Teaching homepage</div>} />
        </Routes>
    </AuthContext.Provider></MemoryRouter>);
    return {...view, auth: value};
}

beforeEach(() => {global.fetch = jest.fn();});
afterEach(() => {jest.restoreAllMocks();});

test.each([
    [{...learner, canCreateCourses: true, roles: ["instructor"]}, "Instructor homepage"],
    [learner, "Student homepage"],
    [{...learner, roles: ["student", "ta"], hasTeachingAccess: true}, "Teaching homepage"],
    [{...learner, roles: ["instructor"], hasInstructorAccess: true}, "Teaching homepage"]
])("verified permissions select the existing homepage", async (user, destination) => {
    mount(user);
    expect(await screen.findByText(destination)).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
});

test("the Shibboleth callback exchanges the session and waits for AuthProvider verification", async () => {
    fetch.mockResolvedValue(response({user: {roles: ["instructor"], canCreateCourses: true}}));
    const {auth} = mount(null);
    await waitFor(() => expect(auth.refresh).toHaveBeenCalledTimes(1));
    expect(fetch).toHaveBeenCalledWith("/api/cmt/auth/shibb/session", expect.objectContaining({method: "POST", credentials: "include", cache: "no-store"}));
    expect(screen.queryByText("Instructor homepage")).not.toBeInTheDocument();
});

test("full provider flow opens the learner homepage after an email-only institutional login", async () => {
    fetch.mockResolvedValueOnce(response({}, 401))
        .mockResolvedValueOnce(response({user: learner}))
        .mockResolvedValueOnce(response({user: learner}));
    render(<MemoryRouter initialEntries={["/login?shibb=callback"]}><AuthProvider><Routes>
        <Route path="/login" element={<ShibbLoginPage />} />
        <Route path="/student/courses" element={<div>Verified learner destination</div>} />
    </Routes></AuthProvider></MemoryRouter>);
    expect(await screen.findByText("Verified learner destination")).toBeInTheDocument();
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(["/api/cmt/auth/me", "/api/cmt/auth/shibb/session", "/api/cmt/auth/me"]);
});

test.each([
    [401, /institutional session could not be verified/],
    [403, /does not have access to CMT/],
    [409, /administrative review/],
    [503, /has not been configured/]
])("callback failure %s stays on login without a redirect loop", async (status, message) => {
    fetch.mockResolvedValue(response({}, status));
    mount(null);
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(1);
});

test("logout landing waits for an explicit sign-in and returnTo uses the current deployment", () => {
    mount(null, "/login?loggedOut=1");
    expect(screen.getByText("You have signed out of CMT.")).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
    const login = new URL(institutionalLoginUrl());
    expect(login.origin).toBe(window.location.origin);
    expect(login.pathname).toBe("/auth/login");
    expect(login.searchParams.get("returnTo")).toBe(window.location.origin + "/cmt/login?shibb=callback");
});

test("a section instructor cannot open global authoring or see global authoring menus", async () => {
    const user = {...learner, roles: ["instructor"], hasInstructorAccess: true};
    render(<MemoryRouter initialEntries={["/templates"]}><AuthContext.Provider value={{user, status: "authenticated"}}>
        <SiteNav />
        <Routes>
            <Route path="/templates" element={<RequireAuth globalAuthoring><div>Global editor</div></RequireAuth>} />
            <Route path="/teaching" element={<div>Assigned teaching destination</div>} />
        </Routes>
    </AuthContext.Provider></MemoryRouter>);
    expect(await screen.findByText("Assigned teaching destination")).toBeInTheDocument();
    expect(screen.queryByText("Global editor")).not.toBeInTheDocument();
    expect(screen.queryByText("Course Management")).not.toBeInTheDocument();
    expect(screen.queryByText("Tools")).not.toBeInTheDocument();
});

test("a temporary verification failure can be retried", async () => {
    fetch.mockRejectedValueOnce(new Error("private upstream details")).mockResolvedValueOnce(response({user: learner}));
    const {auth} = mount(null);
    expect(await screen.findByText(/Unable to verify your institutional session/)).toBeInTheDocument();
    expect(screen.queryByText("private upstream details")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", {name: "Retry"}));
    await waitFor(() => expect(auth.refresh).toHaveBeenCalledTimes(1));
});
