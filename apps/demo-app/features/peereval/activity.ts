import type { DemoActivity, DemoActivityKind } from "./types";
import { demoPeople } from "./demoData";

const projectId = "demo-project-scoop-comps";
const projectName = "SCOOP Team 1 – COMPs Reusable Components";

export const initialDemoActivities: DemoActivity[] = [
  {
    id: "demo-activity-feedback-released",
    kind: "feedback_released",
    projectId,
    projectName,
    title: "Feedback released",
    description: `${demoPeople.overseer.name} released ${demoPeople.owen.name}'s feedback to ${demoPeople.isaac.name}.`,
    occurredAt: new Date(Date.now() - 22 * 60 * 1000).toISOString(),
  },
  {
    id: "demo-activity-response-submitted",
    kind: "response_submitted",
    projectId,
    projectName,
    title: "Peer evaluation submitted",
    description: `${demoPeople.isaac.name} submitted a sprint review for ${demoPeople.owen.name}.`,
    occurredAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "demo-activity-handoff-assigned",
    kind: "assessment_created",
    projectId,
    projectName,
    title: "Integration check-in assigned",
    description: "The Cross-App Integration and Handoff Check-in was assigned to the project peers.",
    occurredAt: new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "demo-activity-sprint-assigned",
    kind: "assessment_created",
    projectId,
    projectName,
    title: "Sprint review assigned",
    description: "The COMPs Reusable Components – Sprint Review was assigned to Owen and Isaac.",
    occurredAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "demo-activity-project-roster",
    kind: "peer_added",
    projectId,
    projectName,
    title: "SCOOP project roster created",
    description: `${demoPeople.owen.name} and ${demoPeople.isaac.name} were added to ${demoPeople.overseer.name}'s project workspace.`,
    occurredAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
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
