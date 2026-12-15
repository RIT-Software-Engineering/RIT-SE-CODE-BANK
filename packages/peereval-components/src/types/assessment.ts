/** Shared data contracts used by PeerEval UI components and consuming applications. */
export type Assessment = {
  id: string;
  projectId: string;
  name: string;
  description: string;
  startDate: string;
  dueDate: string;
  feedbackForm: FeedbackForm;
};

export type FeedbackForm = {
  id: string;
  name: string;
  inquiries: Inquiry[];
};

export type BaseInquiry = {
  id: string;
  question: string;
};

export enum InquiryType {
  FREE_RESPONSE = "FREE_RESPONSE",
  RATING = "RATING",
  RUBRIC = "RUBRIC",
}

export type FreeResponseInquiry = BaseInquiry & {
  type: InquiryType.FREE_RESPONSE;
};

export type RatingInquiry = BaseInquiry & {
  type: InquiryType.RATING;
  scale: number;
  /** Two labels separated by a semicolon: low-end;high-end. */
  labels: string;
};

export type RubricInquiry = BaseInquiry & {
  /** Options separated by semicolons. */
  options: string;
  type: InquiryType.RUBRIC;
  rows: RubricRow[];
};

export type RubricRow = {
  label: string;
};

export type Inquiry = FreeResponseInquiry | RatingInquiry | RubricInquiry;

export type PeerFormResponse = {
  id: string;
  assessmentId: string;
  responderId: string;
  respondeeId: string;
  responses: PeerInquiryResponse[];
  submittedAt: string | null;
  releasedAt: string | null;
};

export type PeerInquiryResponse = {
  id: string;
  answer: string;
  formResponseId: string;
  inquiryId: string;
};
