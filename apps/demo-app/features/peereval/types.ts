import type {
  Assessment,
  FeedbackForm,
  Inquiry,
  UserProfile,
} from "@rit/peereval-components";

export type DemoAssignmentStatus =
  | "not_started"
  | "draft"
  | "submitted"
  | "released";

export type DemoActivityKind =
  | "project_created"
  | "peer_added"
  | "peer_removed"
  | "form_created"
  | "form_reused"
  | "assessment_created"
  | "draft_saved"
  | "response_submitted"
  | "feedback_released";

export interface DemoActivity {
  id: string;
  kind: DemoActivityKind;
  projectId: string;
  projectName: string;
  title: string;
  description: string;
  occurredAt: string;
}

/** One responder evaluating one receiver within an assessment. */
export interface DemoAssignment {
  id: string;
  assessmentId: string;
  responderId: string;
  respondeeId: string;
  answers: Record<string, string>;
  status: DemoAssignmentStatus;
  submittedAt: string | null;
  releasedAt: string | null;
}

export interface DemoAssessment extends Assessment {
  assignments: DemoAssignment[];
}

export interface DemoProject {
  id: string;
  name: string;
  description: string;
  overseer: UserProfile;
  peers: UserProfile[];
  assessments: DemoAssessment[];
}

export interface DemoAssessmentDetails {
  name: string;
  description: string;
  startDate: string;
  dueDate: string;
}

export interface CreateDemoAssessmentResult {
  assessment: DemoAssessment | null;
  message: string;
}

export type { FeedbackForm, Inquiry, UserProfile };