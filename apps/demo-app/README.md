# COMPs Demo App

The **COMPs Demo App** is a Next.js application that provides a shared place to explore reusable user-interface components developed for RIT Software Engineering applications. It brings together demonstrations of the TeamBuilder and PeerEval component packages, along with an informational Shibboleth page and a starter template for future demonstrations.

The demo is intended to help developers understand what the shared components do, see how they are composed into pages, and use the packages as a reference when integrating components into another application.

View the **Demo App:** <https://apps.se.rit.edu/demo>

## Contents

- [Overview](#overview)
- [Technology stack](#technology-stack)
- [Getting started](#getting-started)
- [Available pages](#available-pages)
- [Project structure](#project-structure)
- [Using the component packages](#using-the-component-packages)
- [Adding a new demonstration page](#adding-a-new-demonstration-page)
- [Build and lint](#build-and-lint)
- [Current implementation notes](#current-implemenntation-notes)

## Overview

The application currently provides these demonstrations:

- **TeamBuilder:** displays reusable user and community components from `@rit/teambuilding-components`.
- **PeerEval:** demonstrates project and peer management, feedback-form creation, assessment assignment, response submission, review, and feedback release using reusable components from `@rit/peereval-components`.
- **Shibboleth:** explains the authentication service's `auth/me` endpoint and links to the staging and production endpoints.
- **Template:** a minimal starting point that can be copied when creating another demo page.

The home page links to the TeamBuilder, PeerEval, and Shibboleth demonstrations.

## Technology stack

The current `package.json` specifies:

- Next.js `16.4.0` with the App Router
- React and React DOM `19.3.0`
- TypeScript `5`
- Material UI `7` and Emotion
- Tailwind CSS `4` with the Turbopack integration
- ESLint `9`
- `@rit/teambuilding-components`
- `@rit/peereval-components`

The application uses Next.js App Router pages udner `app/`. Shared package imports are configured for transplication in `next.config.ts`.

## Getting started

### Prerequisites

- Node.js annd npm compatible with the repository's current setup.
- A checkout of the `RIT-SE-CODE-BANK` repository.
- The shared component packages in the reposiory, since the demo imports them as package dependencies.

### Install dependencies

Install dependencies from the \*_repository root_, not from the `apps/demo-app` directory. The demo depends on the shared packages in `packages/` and is configured to resolve them as part of the repository setup.

```bash
npm install
```

### Start the development server

```bash
cd apps/demo-app
npm run dev
```

Open the local application at:

```text
http://localhost:3000/demo
```

The `basePath` in `next.config.ts` is set to `/demo`, so the application's pages are served beneath that path.

To stop the development server, press `Ctrl+C` in the terminal.

## Available pages

The routes below are relative to the configured `/demo` base path.

| Page           | Local URL              | Purpose                                                                     |
| -------------- | ---------------------- | --------------------------------------------------------------------------- |
| Home           | `/demo`                | Landing page with links to the main demonstrations.                         |
| PeerEval       | `/demo/peereval`       | Interactive PeerEval component and workflow demonstration.                  |
| TeamBuilder    | `/demo/teambuilder`    | TeamBuilder component demonstration.                                        |
| Shibboleth     | `/demo/shibboleth`     | Authentication-service information and endpoint links.                      |
| Template       | `/demo/template`       | Minimal page intended as a starting point for new demonstrations.           |
| Implementation | `/demo/implementation` | Existing TeamBuilder component showcase page used by the TeamBuilder route. |

### TeamBuilder

The TeamBuilder page wraps the existing implementation page. That page imports and renders these components from `@rit/teambuilding-components`:

- `UserPageComp`
- `CreateUserForm`
- `CommunityListWrapper`

It also sets a `username` value in browser `localStorage` when the page mounts (`manager1`). Review the TeamBuilder package and its own documentation for component-specific props, behavior, and data requirements.

### PeerEval

The PeerEval page imports reusable components and types from `@rit/peereval-components`. Its demo workspace includes:

- Project selection and project creation
- Project peer roster management
- Adding and removing peers
- Feedback forms with free-response, rating, and rubric questions
- Assessment setup with a name, description, start date, and due date
- Responder and receiver selection, excluding self-evaluation assignments
- Assignnment progress annd status
- Saving drafts and submitting responses
- Overseer review and feedback release
- Receiver view of released feedback
- Reusing feedback forms

The page-specific demo data, types, activity records, and state-mannagement hooks live under `features/peereval/`.

### Shibboleth

The Shibboleth page describes the purpose of the authentication service's `auth/me` endpoint annd shows an example response. It provides links to:

- Staging: <https://apps-staging.se.rit.edu/auth/me>
- Production: <https://apps.se.rit.edu/auth/me>

### Template

`app/template/page.tsx` is a minimal client-side page with a back button. It includes a comment identifying it as a starting point for a new demo page.

## Project structure

```text
apps/demo-app/
├── app/
│   ├── implementation/
│   │   └── page.js          # Existing TeamBuilder component showcase
│   ├── peereval/
│   │   └── page.tsx         # PeerEval interactive demonstration
│   ├── shibboleth/
│   │   └── page.tsx         # Authentication-service information page
│   ├── teambuilder/
│   │   └── page.tsx         # TeamBuilder demo wrapper
│   ├── template/
│   │   └── page.tsx         # Starter page for future demos
│   ├── globals.css          # Global styles
│   ├── layout.tsx           # Root layout and page metadata
│   └── page.tsx             # Demo home page
├── features/
│   └── peereval/
│       ├── activity.ts      # Initial and generated demo activity
│       ├── demoData.ts      # Sample people, projects, forms, and assessments
│       ├── types.ts         # Demo-specific TypeScript types
│       └── usePeerEvalDemo.ts # PeerEval demo state and actions
├── next.config.ts           # Next.js configuration, base path, package transpilation
├── package.json             # Scripts and application dependencies
├── tsconfig.json            # TypeScript configuration
└── README.md
```

The shared component packages are maintained separately in the repository:

```text
packages/
├── peereval-components/
└── teambuilding-components/
```

## Using the component packages

Import components from their package entry points rather than reaching into package source files. For example, the PeerEval page imports components and types like this:

```tsx
import {
  AddPeerDialog,
  BackButton,
  CreateAssessmentModal,
  InquiryResponseField,
  PeerSelectModal,
  ProjectAssessmentList,
  ProjectCard,
  ProjectPeerList,
  ReuseAssessmentModal,
} from "@rit/peereval-components";

import type {
  FeedbackForm,
  Inquiry,
  UserProfile,
} from "@rit/peereval-components";
```

The TeamBuilder showcase imports its components from the TeamBuilder package:

```jsx
import {
  CreateUserForm,
  CommunityListWrapper,
  UserPageComp,
} from "@rit/teambuilding-components";
```

The snippets illustrate the import pattern used in this application. For the complete component catalog, supported props, required data shapes, and component-specific examples, view the README in the corresponding package directory.

### Responsiblity boundary

The component packages provide reusable UI. The consuming application is responsible for supplying data and implementing application-specific behavior, such as API requests, persistence, authentication, authorization, and service calls. Do not assume that importing a UI component automatically connects it to a backend or authentication provider.

## Adding a new demonstration page

1. Create a route directory under `app/`, for example `app/my-feature/`.
2. Add a `page.tsx` file and export a default React page component.
3. Use `app/template/page.tsx` as a minimal starting point, or copy the structure of an existing demonstration.
4. Import reusable components from the relevant package's public entry point (for example, `@rit/peereval-components`).
5. Provide the page with appropriate sample data or connect it to the intended application service. Keep demo-only behavior clearly identified.
6. Add a link to the new page in `app/page.tsx` so it appears on the home page.
7. Test the route locally, thenn run the build and lint command described below.

Because the application has `basePath: /demo`, local URLs include `/demo` before the route name. Use Next.js `Link` or the router for internal navigation so Next.js can account for the configured base path.

## Build and lint

Run these commands from `apps/demo-app/` after installing dependencies at the repository root:

```bash
npm run lint
npm run build
```

To serve a production build locally:

```bash
npm run start
```

Run `npm run build` before treating a change as ready to deploy. A successful development server start alone does not verify the production build.

## Current implemenntation notes

- The PeerEval page uses local sample data and React state through `features/peereval/`. Its demo interactions are not, by themselves, evidence of persistence in the standalone PeerEval database or integration with the PeerEval API.
- The Shibboleth page is an innformation page with example response data and links to the existing staging and production `auth/me` endpoints. It has not been connected to either app to verify authorization yet.
- The TeamBuilder route renders the existing `app/implementation/page.js` showcase through a wrapper page.
- `next.config.ts` sets `basePath` to `/demo`, configures the TeamBuilder and PeerEval packages for transpilation, and sets the Turbopack root to the repository root. Keep the settings in mind when changing routes or package imports.
- The repository's `Dockerfile` is designed around a repository-root build context and copies the root package files annd shared packages. Review the repository's current Docker/deployment instructions before building or running the container.

For package-specific documentation, see:

- `packages/teambuilding-components/README.md`
- `packages/peereval-components/README.md`
