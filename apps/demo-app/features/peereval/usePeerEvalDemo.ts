"use client";

import { useCallback, useMemo, useState } from "react";
import type { FeedbackForm, Inquiry, UserProfile } from "@rit/peereval-components";
import { dateInputToIso, demoPeople, initialDemoProjects, initialFeedbackForms, makeDemoId } from "./demoData";
import { initialDemoActivities, makeActivity } from "./activity";
import type {
  CreateDemoAssessmentResult,
  DemoActivityKind,
  DemoAssessmentDetails,
  DemoProject,
} from "./types";

const nameFromEmail = (email: string): string =>
  email
    .split("@")[0]
    .replace(/[._-]+/g, " ")
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

const clone = <T,>(value: T): T => structuredClone(value);

export default function usePeerEvalDemo() {
  const [projects, setProjects] = useState<DemoProject[]>(() => clone(initialDemoProjects));
  const [forms, setForms] = useState<FeedbackForm[]>(() => clone(initialFeedbackForms));
  const [activities, setActivities] = useState(() => clone(initialDemoActivities));
  const [notice, setNotice] = useState<string>("SCOOP Team 1 sample workspace. Use Reset demo to restore the original project, peers, assessments, and feedback forms.");

  const addActivity = useCallback((
    kind: DemoActivityKind,
    projectId: string,
    projectName: string,
    title: string,
    description: string,
  ) => {
    const activity = makeActivity(kind, projectId, projectName, title, description);
    setActivities((previous) => [activity, ...previous].slice(0, 30));
  }, []);

  const recordFormReuse = useCallback((projectId: string, form: FeedbackForm) => {
    const project = projects.find((item) => item.id === projectId);
    if (!project) return;
    addActivity(
      "form_reused",
      project.id,
      project.name,
      "Feedback form reused",
      `“${form.name}” was selected as the starting point for a new assessment.`,
    );
  }, [addActivity, projects]);

  const totalPeers = useMemo(
    () => projects.reduce((total, project) => total + project.peers.length, 0),
    [projects],
  );
  const totalAssessments = useMemo(
    () => projects.reduce((total, project) => total + project.assessments.length, 0),
    [projects],
  );

  const createProject = useCallback((
    rawName: string,
    rawDescription: string,
  ): { project: DemoProject | null; message: string } => {
    const name = rawName.trim();
    const description = rawDescription.trim();

    if (!name || !description) {
      return { project: null, message: "Enter both a project name and description." };
    }

    if (projects.some((project) => project.name.toLowerCase() === name.toLowerCase())) {
      return { project: null, message: "A project with that name already exists." };
    }

    const project: DemoProject = {
      id: makeDemoId("demo-project"),
      name,
      description,
      overseer: { ...demoPeople.overseer },
      peers: [],
      assessments: [],
    };

    setProjects((previous) => [project, ...previous]);
    addActivity(
      "project_created",
      project.id,
      project.name,
      "Project created",
      `${project.name} was created. Add peers to start building your project team.`,
    );
    setNotice(`Project “${project.name}” was created. Add peers to get started.`);
    return { project, message: "" };
  }, [addActivity, projects]);

  const addPeer = useCallback((projectId: string, rawEmail: string): { ok: boolean; message: string } => {
    const email = rawEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { ok: false, message: "Enter a valid email address." };
    }

    const project = projects.find((item) => item.id === projectId);
    if (!project) return { ok: false, message: "The selected project could not be found." };
    if (project.peers.some((peer) => peer.email.toLowerCase() === email) || project.overseer.email.toLowerCase() === email) {
      return { ok: false, message: "This person is already part of the project." };
    }

    const newPeer: UserProfile = {
      id: makeDemoId("demo-peer"),
      name: nameFromEmail(email),
      email,
    };
    setProjects((previous) => previous.map((item) =>
      item.id === projectId ? { ...item, peers: [...item.peers, newPeer] } : item,
    ));
    addActivity("peer_added", project.id, project.name, "Project member added", `${newPeer.name} was added to the project roster.`);
    setNotice(`${newPeer.name} was added to ${project.name}.`);
    return { ok: true, message: "" };
  }, [addActivity, projects]);

  const removePeer = useCallback((projectId: string, peer: UserProfile) => {
    const project = projects.find((item) => item.id === projectId);
    setProjects((previous) => previous.map((item) =>
      item.id === projectId
        ? { ...item, peers: item.peers.filter((person) => person.id !== peer.id) }
        : item,
    ));
    if (project) {
      addActivity("peer_removed", project.id, project.name, "Project member removed", `${peer.name} was removed from the current project roster. Existing assessment history was retained.`);
    }
    setNotice(`${peer.name} was removed from the project roster. Existing assessment history was retained.`);
  }, [addActivity, projects]);

  const addFeedbackForm = useCallback((projectId: string, title: string, inquiries: Inquiry[]): FeedbackForm => {
    const form: FeedbackForm = {
      id: makeDemoId("demo-form"),
      name: title.trim(),
      inquiries: inquiries.map((inquiry) => ({ ...inquiry, id: inquiry.id || makeDemoId("demo-question") })) as Inquiry[],
    };
    setForms((previous) => [...previous, form]);
    const project = projects.find((item) => item.id === projectId);
    if (project) {
      addActivity("form_created", project.id, project.name, "Feedback form created", `“${form.name}” was created with ${form.inquiries.length} question${form.inquiries.length === 1 ? "" : "s"}.`);
    }
    setNotice(`Feedback form “${form.name}” was created.`);
    return form;
  }, [addActivity, projects]);

  const createAssessment = useCallback((
    projectId: string,
    form: FeedbackForm,
    details: DemoAssessmentDetails,
    responders: UserProfile[],
    receivers: UserProfile[],
  ): CreateDemoAssessmentResult => {
    const project = projects.find((item) => item.id === projectId);
    if (!project) return { assessment: null, message: "The selected project could not be found." };

    const startDate = dateInputToIso(details.startDate);
    const dueDate = dateInputToIso(details.dueDate, true);
    if (!details.name.trim() || !details.description.trim() || !startDate || !dueDate) {
      return { assessment: null, message: "Enter an assessment name, description, start date, and due date." };
    }
    if (new Date(dueDate).getTime() < new Date(startDate).getTime()) {
      return { assessment: null, message: "The due date cannot be earlier than the start date." };
    }

    const validPeers = new Set(project.peers.map((peer) => peer.id));
    const safeResponders = responders.filter((peer) => validPeers.has(peer.id));
    const safeReceivers = receivers.filter((peer) => validPeers.has(peer.id));
    const pairs = safeResponders.flatMap((responder) =>
      safeReceivers
        .filter((receiver) => receiver.id !== responder.id)
        .map((receiver) => ({ responder, receiver })),
    );

    if (pairs.length === 0) {
      return { assessment: null, message: "Choose at least two different peers across the responder and receiver selections." };
    }

    const assessmentId = makeDemoId("demo-assessment");
    const assessment = {
      id: assessmentId,
      projectId,
      name: details.name.trim(),
      description: details.description.trim(),
      startDate,
      dueDate,
      feedbackForm: form,
      assignments: pairs.map(({ responder, receiver }) => ({
        id: makeDemoId("demo-assignment"),
        assessmentId,
        responderId: responder.id,
        respondeeId: receiver.id,
        answers: {},
        status: "not_started" as const,
        submittedAt: null,
        releasedAt: null,
      })),
    };

    setProjects((previous) => previous.map((item) =>
      item.id === projectId ? { ...item, assessments: [assessment, ...item.assessments] } : item,
    ));
    addActivity(
      "assessment_created",
      project.id,
      project.name,
      "Assessment assigned",
      `“${assessment.name}” was assigned ${assessment.assignments.length} peer evaluation${assessment.assignments.length === 1 ? "" : "s"}.`,
    );
    setNotice(`“${assessment.name}” was assigned with ${assessment.assignments.length} peer evaluations. Due ${new Date(assessment.dueDate).toLocaleDateString()}.`);
    return { assessment, message: "" };
  }, [addActivity, projects]);

  const saveAssignment = useCallback((assignmentId: string, answers: Record<string, string>, submit: boolean) => {
    const context = projects
      .map((project) => ({
        project,
        assessment: project.assessments.find((item) => item.assignments.some((assignment) => assignment.id === assignmentId)),
      }))
      .find((item) => item.assessment);

    setProjects((previous) => previous.map((project) => ({
      ...project,
      assessments: project.assessments.map((assessment) => ({
        ...assessment,
        assignments: assessment.assignments.map((assignment) => {
          if (assignment.id !== assignmentId) return assignment;
          return {
            ...assignment,
            answers: { ...answers },
            status: submit ? "submitted" : "draft",
            submittedAt: submit ? new Date().toISOString() : null,
            releasedAt: null,
          };
        }),
      })),
    })));

    if (context) {
      addActivity(
        submit ? "response_submitted" : "draft_saved",
        context.project.id,
        context.project.name,
        submit ? "Evaluation submitted" : "Response draft saved",
        submit
          ? `A peer evaluation for “${context.assessment!.name}” was submitted.`
          : `A response draft for “${context.assessment!.name}” was saved.`,
      );
    }
    setNotice(submit ? "Evaluation submitted successfully." : "Your response draft was saved.");
  }, [addActivity, projects]);

  const releaseAssignment = useCallback((assignmentId: string) => {
    const context = projects
      .map((project) => ({
        project,
        assessment: project.assessments.find((item) => item.assignments.some((assignment) => assignment.id === assignmentId)),
      }))
      .find((item) => item.assessment);
    const assignment = context?.assessment?.assignments.find((item) => item.id === assignmentId);

    if (!context || !assignment || assignment.status !== "submitted") return;

    setProjects((previous) => previous.map((project) => ({
      ...project,
      assessments: project.assessments.map((assessment) => ({
        ...assessment,
        assignments: assessment.assignments.map((item) =>
          item.id === assignmentId && item.status === "submitted"
            ? { ...item, status: "released", releasedAt: new Date().toISOString() }
            : item,
        ),
      })),
    })));
    addActivity("feedback_released", context.project.id, context.project.name, "Feedback released", `Feedback for “${context.assessment!.name}” was released to the assigned peer.`);
    setNotice("Feedback was released to the assigned peer.");
  }, [addActivity, projects]);

  const resetDemo = useCallback(() => {
    setProjects(clone(initialDemoProjects));
    setForms(clone(initialFeedbackForms));
    setActivities(clone(initialDemoActivities));
    setNotice("SCOOP demo reset. The original project, peers, assessments, feedback forms, and activity have been restored.");
  }, []);

  return {
    projects,
    forms,
    activities,
    notice,
    setNotice,
    totalPeers,
    totalAssessments,
    createProject,
    addPeer,
    removePeer,
    addFeedbackForm,
    createAssessment,
    saveAssignment,
    releaseAssignment,
    recordFormReuse,
    resetDemo,
  };
}
