import {
  InquiryType,
  type FeedbackForm,
} from "@rit/peereval-components";
import type { DemoProject, DemoAssessment, DemoAssignment } from "./types";

// Fixed reference date keeps the initial demo data deterministic
// during Next.js server prerendering.
const DEMO_SEED_REFERENCE = Date.UTC(2026, 11, 15, 12, 0, 0);

const day = (offset: number): string => {
  return new Date(
    DEMO_SEED_REFERENCE + offset * 24 * 60 * 60 * 1000
  ).toISOString();
};

/**
 * Demo identities mirror the SCOOP Team 1 members used in the presentation.
 * Nate is the project overseer; Owen and Isaac are the project peers.
 */
export const demoPeople = {
  overseer: {
    id: "demo-user-nate",
    name: "Nate Saunders",
    email: "nas2038@rit.edu",
  },
  owen: {
    id: "demo-user-owen",
    name: "Owen Lowry",
    email: "onl3281@rit.edu",
  },
  isaac: {
    id: "demo-user-isaac",
    name: "Isaac Bohn",
    email: "ib1808@rit.edu",
  },
};

export const initialFeedbackForms: FeedbackForm[] = [
  {
    id: "demo-form-scoop-sprint-review",
    name: "SCOOP Sprint Collaboration Review",
    inquiries: [
      {
        id: "demo-q-scoop-contribution",
        type: InquiryType.FREE_RESPONSE,
        question: "What did this teammate contribute to the COMPs work during this sprint?",
      },
      {
        id: "demo-q-scoop-communication",
        type: InquiryType.RATING,
        question: "How effectively did this teammate communicate progress, questions, and blockers?",
        scale: 5,
        labels: "Needs improvement;Excellent",
      },
      {
        id: "demo-q-scoop-rubric",
        type: InquiryType.RUBRIC,
        question: "Evaluate this teammate's contribution to the reusable component work.",
        options: "Needs support;Developing;Proficient;Strong",
        rows: [
          { label: "Component implementation" },
          { label: "Integration readiness" },
          { label: "Documentation and handoff" },
          { label: "Collaboration and reliability" },
        ],
      },
    ],
  },
  {
    id: "demo-form-comps-integration",
    name: "COMPs Integration and Handoff Review",
    inquiries: [
      {
        id: "demo-q-integration-example",
        type: InquiryType.FREE_RESPONSE,
        question: "Describe one example of this teammate making a shared component easier for another application or team to reuse.",
      },
      {
        id: "demo-q-integration-readiness",
        type: InquiryType.RATING,
        question: "How ready was this teammate's work for integration into a consuming application?",
        scale: 5,
        labels: "Not ready;Ready to reuse",
      },
    ],
  },
];

const assignment = (
  id: string,
  assessmentId: string,
  responderId: string,
  respondeeId: string,
  status: DemoAssignment["status"],
  answers: Record<string, string> = {},
): DemoAssignment => ({
  id,
  assessmentId,
  responderId,
  respondeeId,
  status,
  answers,
  submittedAt: status === "submitted" || status === "released" ? day(-1) : null,
  releasedAt: status === "released" ? day(0) : null,
});

const sprintReview: DemoAssessment = {
  id: "demo-assessment-scoop-sprint-review",
  projectId: "demo-project-scoop-comps",
  name: "COMPs Reusable Components – Sprint Review",
  description:
    "Peer feedback on shared component implementation, consistent APIs, integration readiness, and documentation for PeerEval, Rubricon, and TeamBuilder.",
  startDate: day(-7),
  dueDate: day(3),
  feedbackForm: initialFeedbackForms[0],
  assignments: [
    assignment(
      "demo-assignment-owen-to-isaac-sprint",
      "demo-assessment-scoop-sprint-review",
      demoPeople.owen.id,
      demoPeople.isaac.id,
      "released",
      {
        "demo-q-scoop-contribution":
          "Isaac helped move the shared component work forward and kept the integration needs of the consuming demo applications in view. His feedback helped make the component behavior and expected usage clearer.",
        "demo-q-scoop-communication": "5",
        "demo-q-scoop-rubric": "[3,3,3,3]",
      },
    ),
    assignment(
      "demo-assignment-isaac-to-owen-sprint",
      "demo-assessment-scoop-sprint-review",
      demoPeople.isaac.id,
      demoPeople.owen.id,
      "submitted",
      {
        "demo-q-scoop-contribution":
          "Owen contributed to the team's integration planning and helped clarify how authentication and shared application work fit alongside the COMPs effort. He communicated useful context as the team worked through dependencies.",
        "demo-q-scoop-communication": "4",
        "demo-q-scoop-rubric": "[3,3,2,3]",
      },
    ),
  ],
};

const integrationReview: DemoAssessment = {
  id: "demo-assessment-comps-handoff",
  projectId: "demo-project-scoop-comps",
  name: "Cross-App Integration and Handoff Check-in",
  description:
    "A follow-up check-in focused on whether shared components are understandable, documented, and ready for use by the PeerEval, Rubricon, and TeamBuilder applications.",
  startDate: day(-1),
  dueDate: day(12),
  feedbackForm: initialFeedbackForms[1],
  assignments: [
    assignment(
      "demo-assignment-owen-to-isaac-handoff",
      "demo-assessment-comps-handoff",
      demoPeople.owen.id,
      demoPeople.isaac.id,
      "draft",
      {
        "demo-q-integration-example":
          "The component examples are becoming easier to follow. A little more usage guidance would make the handoff smoother for another app team.",
      },
    ),
    assignment(
      "demo-assignment-isaac-to-owen-handoff",
      "demo-assessment-comps-handoff",
      demoPeople.isaac.id,
      demoPeople.owen.id,
      "not_started",
    ),
  ],
};

export const initialDemoProjects: DemoProject[] = [
  {
    id: "demo-project-scoop-comps",
    name: "SCOOP Team 1 – COMPs Reusable Components",
    description:
      "Build and demonstrate reusable components and integration patterns that can be shared across PeerEval, Rubricon, and TeamBuilder. The team is focused on clear component APIs, integration readiness, and documentation that helps other RIT software engineering teams adopt the work.",
    overseer: demoPeople.overseer,
    peers: [demoPeople.owen, demoPeople.isaac],
    assessments: [sprintReview, integrationReview],
  },
];

export const makeDemoId = (prefix: string): string => {
  const random = Math.random().toString(36).slice(2, 9);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
};

export const dateOnly = (isoDate: string): string => {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

export const dateInputFromOffset = (offset: number): string => {
  const now = new Date();
  const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset, 12));
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dayOfMonth = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${dayOfMonth}`;
};

export const dateInputToIso = (value: string, endOfDay = false): string => {
  const date = new Date(`${value}T${endOfDay ? "23:59:59.999" : "00:00:00"}`);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
};
