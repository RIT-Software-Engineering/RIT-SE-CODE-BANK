# Shibboleth identity and CMT access

Shibboleth authenticates the person. CMT uses only the verified email to find existing profiles and determine permissions. Institutional affiliations, client-submitted emails/roles, and role claims in old CMT tokens do not grant access. A person may be a student in one section and a TA or instructor in another.

## Database changes

- `Professor.canCreateCourses` is a new Boolean, defaulting to `false`. It preserves the previous approved-faculty authoring capability, including course creation and global template/workflow authoring. It does not grant access to other instructors' sections.
- Professor email becomes unique and uses `VARCHAR(254)`. Emails must be normalized before applying the migration. Student email already has a unique constraint.
- Existing IDs, Student profiles, ownership, enrollments, teaching assignments, teams, sessions, materials, and Workflows references remain in place. Ownership continues to authorize an existing section independently of permission to create another course.
- A Student profile permits the learner dashboard; active enrollments determine visible courses/teams. A Professor row alone does not permit teaching or authoring. No common User table or global TA flag is added.
- Login does not create profiles, enroll users, rename existing profiles, or store Shibboleth IDs, affiliations, or additional student information.

## Existing database rollout

Back up the database first. Run these commands from `apps/cmt/backend` using the appropriate environment file. The audit explicitly selects only old-schema fields and can run before the migration.

```sh
node --env-file=../.env prisma/backfill-cmt-access.js
node --env-file=../.env prisma/backfill-cmt-access.js --normalize
```

Reports use profile IDs rather than email addresses. Duplicate normalized emails or invalid addresses block all requested writes. Resolve ambiguous profiles administratively; the script does not merge or delete them. Professor and Student profiles with the same email are expected and are not duplicates across tables.

After reviewing the preview, normalize existing profile emails:

```sh
node --env-file=../.env prisma/backfill-cmt-access.js --normalize --apply
npx dotenv -e ../.env -- prisma migrate deploy
npx dotenv -e ../.env -- prisma generate
```

The additive migration is `20261203120000_database_authorization`. Use the existing reviewed migration baseline; do not reset the database or mark unapplied migrations as applied without comparing their schema.

For legacy rosters whose enrollments are not yet linked to Student profiles, use the existing `prisma/backfill-students.js` preview and review its report before running it with `--apply`. Login does not repair those links or provision unknown profiles automatically.

Grant approved professors permission to create courses explicitly, including existing professors who need to retain that capability:

```sh
node --env-file=../.env prisma/backfill-cmt-access.js --grant-email=approved-professor@rit.edu
node --env-file=../.env prisma/backfill-cmt-access.js --grant-email=approved-professor@rit.edu --apply
```

Repeat `--grant-email=...` for additional approved professors. Revoke using `--revoke-email=...`, with a preview first and `--apply` afterward. These commands require database administration access and are not public APIs. Permission changes are re-read on subsequent requests. Revoking course creation does not remove existing ownership or teaching assignments.

Development seeding creates instructor test profiles and student/TA test profiles. `backend/dev-users.json` is authoritative for these developer accounts: each seed, and each developer login, applies the file's values to new and existing rows. Instructor entries accept an optional `"canCreateCourses": false` (default `true`) to test a section instructor without global authoring; `prof5@rit.edu` is set up this way. Developer login provisions the logged-in account itself, so it works without a prior seed. SSO mode disables developer login and skips development-user seeding, so these rules never touch real accounts; use the grant/revoke commands above for those.

## Institutional verification contract

The backend makes a GET request to a fixed, configured HTTPS identity endpoint. The endpoint must verify the institutional session and return the following shape only for an authenticated user:

```json
{"ok":true,"user":{"email":"someone@rit.edu"}}
```

The sample Shibboleth response containing `id`, `givenName`, `sn`, and `affiliations` is compatible; those extra fields are ignored. A missing/expired institutional session should return HTTP 401 or 403. CMT rejects redirects, malformed responses, connection failures, and requests that exceed five seconds.

Only explicitly allowlisted institutional session cookies are forwarded. CMT does not forward `cmt_id`, arbitrary browser headers, or a client-supplied email. The institutional endpoint must actually validate these cookies; an endpoint that merely echoes a submitted email is unsuitable.

The real institutional endpoint URL and cookie names are deployment-specific and are not supplied in this repository. They must be confirmed with the authentication service owner. Its cookie domain/path must allow the browser to send the institutional cookie to `/api/cmt/auth/shibb/session`. A cookie scoped only to `/auth` will not reach that endpoint. If the existing service instead uses signed assertions or proxy authentication, it needs a corresponding trusted adapter; do not loosen verification to accept raw email headers.

## Configuration

Keep both modes `dev` for the existing developer login. To enable institutional login, configure the backend:

```dotenv
CMT_LOGIN_MODE=shibb
CMT_PUBLIC_ORIGIN=https://apps-staging.se.rit.edu
CMT_SHIBB_ME_URL=https://your-trusted-auth-service/auth/me
CMT_SHIBB_COOKIE_NAMES=actual-session-cookie-name
JWT_SECRET=<strong private deployment secret>
```

`CMT_PUBLIC_ORIGIN` is the exact browser origin, without a trailing slash. Multiple cookie names can be comma-separated. Cookie forwarding uses exact names. The backend's default `dev-secret` is rejected in SSO mode.

Configure the frontend environment, then rebuild/restart it:

```dotenv
REACT_APP_LOGIN_MODE=shibb
REACT_APP_AUTH_BASE=/auth
REACT_APP_BACKEND_URL=/api/cmt
# Optional: an existing institutional logout URL with its return destination configured.
# REACT_APP_SHIBB_LOGOUT_URL=https://your-trusted-auth-service/auth/logout
```

`REACT_APP_AUTH_BASE/login` must accept a `returnTo` pointing to the current deployment's `/cmt/login?shibb=callback`. The external service must allow that exact destination. The frontend no longer hardcodes the production hostname or redirects to the nonexistent `/dashboard` route.

Merely enabling login mode does not configure the external service. Missing verifier configuration produces a clear error rather than falling back to developer authentication. Existing `.env` and staging settings are not modified by this change.

## API and browser flow

1. An anonymous browser opens CMT. In SSO mode, the login page calls `POST /api/cmt/auth/shibb/session` with credentials.
2. The backend checks the browser Origin, verifies the institutional session server-side, and resolves CMT access by normalized email. Request body emails, roles, and identity headers are ignored.
3. If the institutional session is absent, the initial login page redirects to the institutional login. A failed callback stays on the page with a retry/sign-in action, preventing a redirect loop.
4. Successful verification sets a Secure, HttpOnly, SameSite=Lax `cmt_id` cookie. Its JWT contains email and a CMT identifier, with issuer/audience checks in SSO mode; permissions are not stored in it.
5. AuthProvider calls `GET /api/cmt/auth/me`. The backend resolves current database permissions on protected requests. Section-specific handlers continue to check the requested section and current assignments.

The `/auth/me` response preserves existing fields and adds `uid` for notification preferences and `canCreateCourses` for global authoring controls:

```json
{
  "user": {
    "uid": "canonical-cmt-profile-id",
    "name": "Student Example",
    "email": "someone@rit.edu",
    "roles": ["student", "ta"],
    "canCreateCourses": false,
    "hasInstructorAccess": false,
    "hasTeachingAccess": true,
    "hasEnrollment": true,
    "studentProfileId": "student-profile-uuid",
    "expiresInMs": 3599000
  }
}
```

Roles summarize database relationships. An assigned instructor may have `roles: ["instructor"]` and `canCreateCourses: false`; the summary does not grant global authoring. `studentProfileId` is conditional. Names come from CMT, with a verified identity display-name fallback for compatible existing developer sessions. Existing verified developer identifiers are retained for notification preferences; SSO resolves an identifier from the CMT profiles without persisting the institutional ID.

Homepage priority is approved global authoring (`/cmt/`), teaching/section instructor access (`/cmt/teaching`), then learner access (`/cmt/student/courses`). Existing dashboard layouts are reused. Section instructors retain a Courses link and section editing without seeing global creation/template/workflow controls.

Unknown/unapproved users receive 403. Missing/expired CMT sessions receive 401. Ambiguous instructor identities receive 409. Failures do not expose upstream responses or database details. Authentication responses use `Cache-Control: private, no-store`.

`POST /api/cmt/auth/logout` checks Origin and clears the HttpOnly cookie, including for revoked accounts. The logout landing page waits for an explicit sign-in. If an institutional logout URL is configured, the frontend redirects there after clearing CMT's cookie. Otherwise the institutional session may remain active and be reused on the next explicit sign-in. CMT's SSO session expires after one hour; institutional logout elsewhere does not independently revoke an already issued CMT cookie before that expiry. Database permissions are nevertheless checked on every protected request.

## Verification

From `apps/cmt/backend`:

```sh
node --test tests/auth.test.js tests/shibb.test.js tests/students.test.js
```

For isolated local database tests, first generate schema SQL, then run the helper. It requires CREATE/DROP DATABASE permissions on a local MariaDB server, creates a uniquely named test database, exercises the actual additive migration and existing integration suites, and removes only its temporary database. It does not apply migrations to `cmt_db`.

```sh
npx dotenv -e ../.env -- prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script --output /tmp/cmt-test-schema.sql
node --env-file=../.env tests/run-isolated-database.js /tmp/cmt-test-schema.sql
```

On Windows use a temporary file path such as `$env:TEMP/cmt-test-schema.sql` in both commands.

From `apps/cmt/frontend`:

```sh
npm test -- --watchAll=false --runInBand src/student-role.test.jsx src/shibb-login.test.jsx
npm run build
```

Tests cover database-only role resolution, mixed student/TA roles, pre-course faculty eligibility, legacy Professor records, revoked grants/assignments with the same session, section isolation, identity spoofing, upstream failures, origin checks, secure session cookies, routing, migration preservation, and existing roster/team/block behavior. Live institutional SSO requires a separate staging check with the real configured service.
