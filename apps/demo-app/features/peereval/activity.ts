import type { DemoActivity, DemoActivityKind } from "./types";
import { demoPeople } from "./demoData";

const projectId = "demo-project-scoop-comps";
const projectName = "SCOOP Team 1 – COMPs Reusable Components";

// Fixed reference time for deterministic seeded activity.
const DEMO_ACTIVITY_REFERENCE = Date.UTC(2026, 11, 15, 15, 0, 0);

const minutesAgo = (minutes: number): string =>
  new Date(DEMO_ACTIVITY_REFERENCE - minutes * 60 * 1000).toISOString();

export const initialDemoActivities: DemoActivity[] = [
  {
    id: "demo-activity-feedback-released",
    kind: "feedback_released",
    projectId,
    projectName,
    title: "Feedback released",
    description: `${demoPeople.overseer.name} released ${demoPeople.owen.name}'s feedback to ${demoPeople.isaac.name}.`,
    occurredAt: "2026-12-15T16:45:00.000Z",
  },
  {
    id: "demo-activity-response-submitted",
    kind: "response_submitted",
    projectId,
    projectName,
    title: "Peer evaluation submitted",
    description: `${demoPeople.isaac.name} submitted a sprint review for ${demoPeople.owen.name}.`,
    occurredAt: "2026-12-15T15:00:00.000Z",
  },
  {
    id: "demo-activity-handoff-assigned",
    kind: "assessment_created",
    projectId,
    projectName,
    title: "Integration check-in assigned",
    description: "The Cross-App Integration and Handoff Check-in was assigned to the project peers.",
    occurredAt: "2026-12-14T15:00:00.000Z",
  },
  {
    id: "demo-activity-sprint-assigned",
    kind: "assessment_created",
    projectId,
    projectName,
    title: "Sprint review assigned",
    description: "The COMPs Reusable Components – Sprint Review was assigned to Owen and Isaac.",
    occurredAt: "2026-12-12T15:00:00.000Z",
  },
  {
    id: "demo-activity-project-roster",
    kind: "peer_added",
    projectId,
    projectName,
    title: "SCOOP project roster created",
    description: `${demoPeople.owen.name} and ${demoPeople.isaac.name} were added to ${demoPeople.overseer.name}'s project workspace.`,
    occurredAt: "2026-12-10T15:00:00.000Z",
  },
];

export const makeActivity = (
  kind: DemoActivityKind,
  projectId: string,
  projectName: string,
  title: string,
  description: string,
): DemoActivity => ({
  id: `demo-activity-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
  kind,
  projectId,
  projectName,
  title,
  description,
  occurredAt: new Date().toISOString(),
});
