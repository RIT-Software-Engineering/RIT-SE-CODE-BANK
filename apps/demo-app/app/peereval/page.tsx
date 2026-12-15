"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  AddCircleOutline,
  AssignmentTurnedInOutlined,
  GroupsOutlined,
  RateReviewOutlined,
  RestartAlt,
} from "@mui/icons-material";
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  InputLabel,
  LinearProgress,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import {
  AddPeerDialog,
  AppFooter,
  BackButton,
  CreateAssessmentModal,
  InquiryResponseField,
  PeerSelectModal,
  ProjectAssessmentList,
  ProjectCard,
  ProjectPeerList,
  ReuseAssessmentModal,
  InquiryType,
} from "@rit/peereval-components";
import type { FeedbackForm, Inquiry, UserProfile } from "@rit/peereval-components";
import usePeerEvalDemo from "../../features/peereval/usePeerEvalDemo";
import { dateInputFromOffset, dateOnly, demoPeople } from "../../features/peereval/demoData";
import type { DemoAssignment, DemoAssignmentStatus, DemoAssessment, DemoProject } from "../../features/peereval/types";

const statusPresentation: Record<DemoAssignmentStatus, { label: string; color: "default" | "info" | "warning" | "success" }> = {
  not_started: { label: "Not started", color: "default" },
  draft: { label: "Draft saved", color: "info" },
  submitted: { label: "Submitted", color: "warning" },
  released: { label: "Feedback released", color: "success" },
};

const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] ?? "").join("").toUpperCase();

export default function PeerEvalDemoPage() {
  const router = useRouter();
  const demo = usePeerEvalDemo();

  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [createProjectOpen, setCreateProjectOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectDescription, setNewProjectDescription] = useState("");
  const [createProjectError, setCreateProjectError] = useState("");
  const activeProject = demo.projects.find((project) => project.id === activeProjectId) ?? null;

  const [activeUserId, setActiveUserId] = useState<string>(demoPeople.overseer.id);
  const isOverseer = Boolean(activeProject && activeUserId === activeProject.overseer.id);

  const [addPeerOpen, setAddPeerOpen] = useState(false);
  const [peerEmail, setPeerEmail] = useState("");
  const [peerError, setPeerError] = useState("");

  const [createFormOpen, setCreateFormOpen] = useState(false);
  const [reuseFormOpen, setReuseFormOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleError, setScheduleError] = useState("");
  const [assessmentName, setAssessmentName] = useState("");
  const [assessmentDescription, setAssessmentDescription] = useState("");
  const [assessmentStartDate, setAssessmentStartDate] = useState(dateInputFromOffset(0));
  const [assessmentDueDate, setAssessmentDueDate] = useState(dateInputFromOffset(14));
  const [peerSelectOpen, setPeerSelectOpen] = useState(false);
  const [pendingForm, setPendingForm] = useState<FeedbackForm | null>(null);
  const [selectedPeers, setSelectedPeers] = useState<UserProfile[]>([]);
  const [responders, setResponders] = useState<UserProfile[]>([]);
  const [receivers, setReceivers] = useState<UserProfile[]>([]);
  const [splitPeers, setSplitPeers] = useState(true);

  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string | null>(null);
  const selectedAssessment = activeProject?.assessments.find((assessment) => assessment.id === selectedAssessmentId) ?? null;

  const [responseAssignmentId, setResponseAssignmentId] = useState<string | null>(null);
  const [responseMode, setResponseMode] = useState<"edit" | "review" | "received">("edit");
  const [responseAnswers, setResponseAnswers] = useState<Record<string, string>>({});
  const [noticeDismissed, setNoticeDismissed] = useState(false);

  const responseAssignment = useMemo(() => {
    if (!selectedAssessment || !responseAssignmentId) return null;
    return selectedAssessment.assignments.find((assignment) => assignment.id === responseAssignmentId) ?? null;
  }, [selectedAssessment, responseAssignmentId]);

  const responseCompleteness = useMemo(() => {
    if (!selectedAssessment) return { completed: 0, total: 0, isComplete: false };
    const inquiries = selectedAssessment.feedbackForm.inquiries;
    let completed = 0;
    for (const inquiry of inquiries) {
      const answer = responseAnswers[inquiry.id] ?? "";
      let valid = false;
      if (inquiry.type === InquiryType.FREE_RESPONSE) {
        valid = answer.trim().length > 0;
      } else if (inquiry.type === InquiryType.RATING) {
        const rating = Number(answer);
        valid = Number.isInteger(rating) && rating >= 1 && rating <= inquiry.scale;
      } else if (inquiry.type === InquiryType.RUBRIC) {
        try {
          const values: unknown = JSON.parse(answer);
          const optionCount = inquiry.options.split(/[;,]/).map((item) => item.trim()).filter(Boolean).length;
          valid = Array.isArray(values)
            && values.length >= inquiry.rows.length
            && inquiry.rows.every((_, index) => Number.isInteger(values[index]) && values[index] >= 0 && values[index] < optionCount);
        } catch {
          valid = false;
        }
      }
      if (valid) completed += 1;
    }
    return { completed, total: inquiries.length, isComplete: inquiries.length > 0 && completed === inquiries.length };
  }, [selectedAssessment, responseAnswers]);

  const findPerson = (project: DemoProject, userId: string) =>
    [project.overseer, ...project.peers].find((person) => person.id === userId);

  const openProject = (project: DemoProject) => {
    setActiveProjectId(project.id);
    setActiveUserId(project.overseer.id);
    setSelectedAssessmentId(project.assessments[0]?.id ?? null);
    setNoticeDismissed(false);
  };

  const returnToProjects = () => {
    setActiveProjectId(null);
    setSelectedAssessmentId(null);
    setResponseAssignmentId(null);
  };

  const closeCreateProject = () => {
    setCreateProjectOpen(false);
    setNewProjectName("");
    setNewProjectDescription("");
    setCreateProjectError("");
  };

  const handleCreateProject = () => {
    const result = demo.createProject(newProjectName, newProjectDescription);
    if (!result.project) {
      setCreateProjectError(result.message);
      return;
    }

    closeCreateProject();
    openProject(result.project);
    setNoticeDismissed(false);
  };

  const handleAddPeer = () => {
    if (!activeProject) return;
    const result = demo.addPeer(activeProject.id, peerEmail);
    if (!result.ok) {
      setPeerError(result.message);
      return;
    }
    setPeerEmail("");
    setPeerError("");
    setAddPeerOpen(false);
    setNoticeDismissed(false);
  };

  const prepareAssessment = (form: FeedbackForm) => {
    setPendingForm(form);
    setAssessmentName(form.name);
    setAssessmentDescription(`Peer feedback for ${activeProject?.name ?? "this project"}, using the ${form.name} form.`);
    setAssessmentStartDate(dateInputFromOffset(0));
    setAssessmentDueDate(dateInputFromOffset(14));
    setScheduleError("");
    setScheduleOpen(true);
  };

  const continueToParticipants = () => {
    if (!activeProject || !pendingForm) return;
    if (activeProject.peers.length < 2) {
      setScheduleError("Add at least two peers to this project before assigning an assessment.");
      return;
    }
    if (!assessmentName.trim() || !assessmentDescription.trim() || !assessmentStartDate || !assessmentDueDate) {
      setScheduleError("Complete the assessment name, description, start date, and due date.");
      return;
    }
    if (new Date(`${assessmentDueDate}T12:00:00`).getTime() < new Date(`${assessmentStartDate}T12:00:00`).getTime()) {
      setScheduleError("The due date cannot be earlier than the start date.");
      return;
    }
    setSelectedPeers([...activeProject.peers]);
    setResponders([...activeProject.peers]);
    setReceivers([...activeProject.peers]);
    setSplitPeers(true);
    setScheduleOpen(false);
    setPeerSelectOpen(true);
    setScheduleError("");
  };

  const handleCreateForm = (formDraft: { title: string; inquiries: Inquiry[] }) => {
    if (!activeProject) return;
    const form = demo.addFeedbackForm(activeProject.id, formDraft.title, formDraft.inquiries);
    setCreateFormOpen(false);
    prepareAssessment(form);
    setNoticeDismissed(false);
  };

  const handleReuseForm = (form: FeedbackForm) => {
    setReuseFormOpen(false);
    prepareAssessment(form);
    setNoticeDismissed(false);
  };

  const handleConfirmParticipants = () => {
    if (!activeProject || !pendingForm) return;
    const selectedResponders = splitPeers ? responders : selectedPeers;
    const selectedReceivers = splitPeers ? receivers : selectedPeers;
    const result = demo.createAssessment(activeProject.id, pendingForm, {
      name: assessmentName,
      description: assessmentDescription,
      startDate: assessmentStartDate,
      dueDate: assessmentDueDate,
    }, selectedResponders, selectedReceivers);
    if (!result.assessment) {
      demo.setNotice(result.message);
      setNoticeDismissed(false);
      return;
    }
    setSelectedAssessmentId(result.assessment.id);
    setPeerSelectOpen(false);
    setPendingForm(null);
    setNoticeDismissed(false);
  };

  const openResponse = (assignment: DemoAssignment, mode: "edit" | "review" | "received") => {
    setResponseAssignmentId(assignment.id);
    setResponseAnswers({ ...assignment.answers });
    setResponseMode(mode);
  };

  const closeResponse = () => {
    setResponseAssignmentId(null);
    setResponseAnswers({});
  };

  const saveResponse = (submit: boolean) => {
    if (!responseAssignment) return;
    demo.saveAssignment(responseAssignment.id, responseAnswers, submit);
    closeResponse();
    setNoticeDismissed(false);
  };

  const handleResetDemo = () => {
    // Restore the seeded SCOOP workspace and clear every page-level interaction state.
    demo.resetDemo();

    setActiveProjectId(null);
    setActiveUserId(demoPeople.overseer.id);

    setCreateProjectOpen(false);
    setNewProjectName("");
    setNewProjectDescription("");
    setCreateProjectError("");

    setAddPeerOpen(false);
    setPeerEmail("");
    setPeerError("");

    setCreateFormOpen(false);
    setReuseFormOpen(false);
    setScheduleOpen(false);
    setScheduleError("");
    setAssessmentName("");
    setAssessmentDescription("");
    setAssessmentStartDate(dateInputFromOffset(0));
    setAssessmentDueDate(dateInputFromOffset(14));

    setPeerSelectOpen(false);
    setPendingForm(null);
    setSelectedPeers([]);
    setResponders([]);
    setReceivers([]);
    setSplitPeers(true);

    setSelectedAssessmentId(null);
    setResponseAssignmentId(null);
    setResponseMode("edit");
    setResponseAnswers({});
    setNoticeDismissed(false);
  };

  const getResponseProgress = (assessment: DemoAssessment) => {
    const total = assessment.assignments.length;
    const completed = assessment.assignments.filter((assignment) => assignment.status === "submitted" || assignment.status === "released").length;
    return { total, completed, percent: total === 0 ? 0 : Math.round((completed / total) * 100) };
  };

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "#f6f8fb", display: "flex", flexDirection: "column" }}>
      <Box component="header" sx={{ bgcolor: "#10243b", color: "white", borderBottom: "4px solid #f76902" }}>
        <Box sx={{ maxWidth: 1240, mx: "auto", px: { xs: 2, md: 4 }, py: 2.5 }}>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            alignItems={{ xs: "flex-start", sm: "center" }}
            justifyContent="space-between"
            spacing={2}
          >
            <Stack spacing={0.25}>
              <Typography variant="overline" sx={{ letterSpacing: 2, color: "#ffb36b", lineHeight: 1.5 }}>RIT SOFTWARE ENGINEERING • COMPS DEMO</Typography>
              <Typography variant="h4" fontWeight={800}>PeerEval</Typography>
              <Typography variant="body2" sx={{ color: "rgba(255,255,255,0.76)" }}>Peer feedback and assessment workspace</Typography>
            </Stack>
            <Box sx={{ textAlign: { xs: "left", sm: "right" }, flexShrink: 0 }}>
              <Button
                size="small"
                variant="outlined"
                startIcon={<RestartAlt />}
                onClick={handleResetDemo}
                sx={{
                  color: "white",
                  borderColor: "rgba(255,255,255,0.55)",
                  textTransform: "none",
                  fontWeight: 700,
                  "&:hover": {
                    borderColor: "white",
                    backgroundColor: "rgba(255,255,255,0.08)",
                  },
                }}
              >
                Reset demo
              </Button>
              <Typography variant="caption" display="block" sx={{ mt: 0.75, color: "rgba(255,255,255,0.68)" }}>Interactive demonstration • Not connected to production data</Typography>
            </Box>
          </Stack>
        </Box>
      </Box>

      <Box component="main" sx={{ width: "100%", maxWidth: 1240, mx: "auto", px: { xs: 2, md: 4 }, py: 4, flex: 1 }}>
        <BackButton onClick={() => activeProject ? returnToProjects() : router.push("/demo")} label={activeProject ? "All projects" : "Back to demo home"} />

        {!noticeDismissed && demo.notice && (
          <Alert severity="info" onClose={() => setNoticeDismissed(true)} sx={{ mb: 3, alignItems: "center" }}>
            {demo.notice}
          </Alert>
        )}

        {!activeProject ? (
          <Stack spacing={3}>
            <Box>
              <Typography variant="h4" fontWeight={800} color="#172b45">Project workspace</Typography>
              <Typography color="text.secondary" sx={{ mt: 0.75 }}>Open a project to manage its peers, create assessments, and follow feedback through submission and release.</Typography>
            </Box>

            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" }, gap: 2 }}>
              <SummaryCard icon={<GroupsOutlined />} value={String(demo.projects.length)} label="Projects" />
              <SummaryCard icon={<AssignmentTurnedInOutlined />} value={String(demo.totalAssessments)} label="Assessments" />
              <SummaryCard icon={<RateReviewOutlined />} value={String(demo.totalPeers)} label="Project memberships" />
            </Box>

            <Stack
              direction={{ xs: "column", sm: "row" }}
              justifyContent="space-between"
              alignItems={{ sm: "center" }}
              spacing={1.5}
            >
              <Box>
                <Typography variant="h6" fontWeight={700}>Your projects</Typography>
                <Typography variant="body2" color="text.secondary">
                  Open an existing workspace or create a new project.
                </Typography>
              </Box>
              <Stack direction="row" spacing={1} alignItems="center">
                <Chip label={`${demo.projects.length} available`} size="small" />
                <Button
                  variant="contained"
                  startIcon={<AddCircleOutline />}
                  onClick={() => { setCreateProjectError(""); setCreateProjectOpen(true); }}
                  sx={{ bgcolor: "#193b61", "&:hover": { bgcolor: "#10243b" }, textTransform: "none" }}
                >
                  Create project
                </Button>
              </Stack>
            </Stack>
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(2, 1fr)" }, gap: 2 }}>
              {demo.projects.map((project) => (
                <ProjectCard
                  key={project.id}
                  name={project.name}
                  description={`${project.description}\n\n${project.peers.length} peers · ${project.assessments.length} assessments`}
                  onClick={() => openProject(project)}
                />
              ))}
            </Box>
          </Stack>
        ) : (
          <Stack spacing={3}>
            <Stack direction={{ xs: "column", md: "row" }} justifyContent="space-between" alignItems={{ md: "flex-start" }} spacing={2}>
              <Box sx={{ maxWidth: 760 }}>
                <Typography variant="overline" color="text.secondary" sx={{ letterSpacing: 1.5 }}>PROJECT WORKSPACE</Typography>
                <Typography variant="h4" fontWeight={800} color="#172b45">{activeProject.name}</Typography>
                <Typography color="text.secondary" sx={{ mt: 1 }}>{activeProject.description}</Typography>
              </Box>
              <FormControl size="small" sx={{ minWidth: 230, bgcolor: "white" }}>
                <InputLabel id="demo-persona-label">Preview as</InputLabel>
                <Select
                  labelId="demo-persona-label"
                  value={activeUserId}
                  label="Preview as"
                  onChange={(event) => setActiveUserId(event.target.value)}
                >
                  <MenuItem value={activeProject.overseer.id}>{activeProject.overseer.name} (Overseer)</MenuItem>
                  {activeProject.peers.map((peer) => <MenuItem key={peer.id} value={peer.id}>{peer.name} (Peer)</MenuItem>)}
                </Select>
              </FormControl>
            </Stack>

            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" }, gap: 2 }}>
              <SummaryCard icon={<GroupsOutlined />} value={String(activeProject.peers.length)} label="Project peers" />
              <SummaryCard icon={<AssignmentTurnedInOutlined />} value={String(activeProject.assessments.length)} label="Assessments" />
              <SummaryCard icon={<RateReviewOutlined />} value={String(activeProject.assessments.reduce((total, item) => total + item.assignments.length, 0))} label="Peer evaluations" />
            </Box>

            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", lg: "minmax(280px, 0.85fr) minmax(0, 1.65fr)" }, gap: 2.5, alignItems: "start" }}>
              <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2, bgcolor: "white" }}>
                <ProjectPeerList
                  peers={activeProject.peers}
                  onAddPeer={() => { setPeerEmail(""); setPeerError(""); setAddPeerOpen(true); }}
                  onRemovePeer={(peer) => { demo.removePeer(activeProject.id, peer); if (activeUserId === peer.id) setActiveUserId(activeProject.overseer.id); setNoticeDismissed(false); }}
                  title="Project members"
                />
                <Divider sx={{ my: 2 }} />
                <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>PROJECT OVERSEER</Typography>
                <Stack direction="row" spacing={1.25} alignItems="center">
                  <Avatar sx={{ bgcolor: "#193b61" }}>{initials(activeProject.overseer.name)}</Avatar>
                  <Box>
                    <Typography fontWeight={700}>{activeProject.overseer.name}</Typography>
                    <Typography variant="caption" color="text.secondary">{activeProject.overseer.email}</Typography>
                  </Box>
                </Stack>
              </Paper>

              <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2, bgcolor: "white" }}>
                <ProjectAssessmentList
                  assessments={activeProject.assessments}
                  onAssessmentSelect={setSelectedAssessmentId}
                  onAssign={() => setCreateFormOpen(true)}
                />
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 2 }}>
                  <Button size="small" variant="outlined" onClick={() => setReuseFormOpen(true)} disabled={demo.forms.length === 0}>Reuse an existing form</Button>
                  <Button size="small" variant="text" onClick={() => { setSelectedAssessmentId(null); }}>Clear selection</Button>
                </Stack>
              </Paper>
            </Box>

            {selectedAssessment && (
              <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, borderRadius: 2, bgcolor: "white" }}>
                <Stack spacing={2.5}>
                  <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "flex-start" }} spacing={1}>
                    <Box>
                      <Typography variant="overline" color="text.secondary" sx={{ letterSpacing: 1.3 }}>ASSESSMENT DETAILS</Typography>
                      <Typography variant="h5" fontWeight={800}>{selectedAssessment.name}</Typography>
                      <Typography color="text.secondary" variant="body2" sx={{ mt: 0.5 }}>{selectedAssessment.description}</Typography>
                    </Box>
                    <Chip label={`Due ${dateOnly(selectedAssessment.dueDate)}`} variant="outlined" />
                  </Stack>

                  <Box>
                    <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.75 }}>
                      <Typography variant="body2" fontWeight={700}>Submission progress</Typography>
                      <Typography variant="body2" color="text.secondary">{getResponseProgress(selectedAssessment).completed} / {getResponseProgress(selectedAssessment).total} submitted</Typography>
                    </Stack>
                    <LinearProgress variant="determinate" value={getResponseProgress(selectedAssessment).percent} sx={{ height: 9, borderRadius: 8 }} />
                  </Box>

                  <Divider />
                  <Stack direction="row" justifyContent="space-between" alignItems="center">
                    <Typography variant="h6" fontWeight={700}>Peer assignments</Typography>
                    <Chip size="small" label={selectedAssessment.assignments.length} />
                  </Stack>

                  {selectedAssessment.assignments.length === 0 ? (
                    <Alert severity="info">No participants have been assigned to this assessment yet.</Alert>
                  ) : (
                    <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(2, 1fr)" }, gap: 1.5 }}>
                      {selectedAssessment.assignments.map((assignment) => {
                        const responder = findPerson(activeProject, assignment.responderId);
                        const receiver = findPerson(activeProject, assignment.respondeeId);
                        const status = statusPresentation[assignment.status];
                        const canRespond = activeUserId === assignment.responderId && assignment.status !== "released";
                        const canSeeReleased = activeUserId === assignment.respondeeId && assignment.status === "released";
                        const canReview = isOverseer && (assignment.status === "submitted" || assignment.status === "released");
                        return (
                          <Box key={assignment.id} border={1} borderColor="divider" borderRadius={2} p={2}>
                            <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
                              <Box>
                                <Typography variant="caption" color="text.secondary">RESPONDER</Typography>
                                <Typography fontWeight={700}>{responder?.name ?? "Former project peer"}</Typography>
                                <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.75 }}>RECEIVER</Typography>
                                <Typography fontWeight={600}>{receiver?.name ?? "Former project peer"}</Typography>
                              </Box>
                              <Chip size="small" label={status.label} color={status.color} />
                            </Stack>
                            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 2 }}>
                              {canRespond && (
                                <Button size="small" variant="contained" onClick={() => openResponse(assignment, "edit")}>
                                  {assignment.status === "not_started" ? "Complete evaluation" : "Continue response"}
                                </Button>
                              )}
                              {canReview && (
                                <Button size="small" variant="outlined" onClick={() => openResponse(assignment, "review")}>Review response</Button>
                              )}
                              {canReview && assignment.status === "submitted" && (
                                <Button size="small" variant="contained" color="success" onClick={() => { demo.releaseAssignment(assignment.id); setNoticeDismissed(false); }}>Release feedback</Button>
                              )}
                              {canSeeReleased && (
                                <Button size="small" variant="outlined" onClick={() => openResponse(assignment, "received")}>View released feedback</Button>
                              )}
                            </Stack>
                          </Box>
                        );
                      })}
                    </Box>
                  )}

                  <Divider />
                  <Typography variant="subtitle2" color="text.secondary">FEEDBACK FORM</Typography>
                  <Box>
                    <Typography fontWeight={700}>{selectedAssessment.feedbackForm.name}</Typography>
                    <Typography variant="body2" color="text.secondary">{selectedAssessment.feedbackForm.inquiries.length} questions · {selectedAssessment.feedbackForm.inquiries.map((inquiry) => inquiry.type.replace(/_/g, " ").toLowerCase()).filter((value, index, list) => list.indexOf(value) === index).join(", ")}</Typography>
                  </Box>
                </Stack>
              </Paper>
            )}
          </Stack>
        )}
      </Box>

      <AppFooter copyrightText="© 2026 RIT Software Engineering • PeerEval Components Demo">
        <Typography variant="caption" sx={{ display: "block", color: "rgba(255,255,255,0.65)", mt: 1 }}>Sample workspace for demonstrating reusable PeerEval components.</Typography>
      </AppFooter>

      <AddPeerDialog
        open={addPeerOpen}
        email={peerEmail}
        error={peerError}
        onEmailChange={(value) => { setPeerEmail(value); setPeerError(""); }}
        onClose={() => setAddPeerOpen(false)}
        onSubmit={handleAddPeer}
      />

      <Dialog open={createProjectOpen} onClose={closeCreateProject} fullWidth maxWidth="sm">
        <Box
          component="form"
          onSubmit={(event) => { event.preventDefault(); handleCreateProject(); }}
        >
          <DialogTitle>Create a project</DialogTitle>
          <DialogContent dividers>
            <Stack spacing={2}>
              <Alert severity="info">
                Your new project starts with you as its overseer. You can add peers from the project workspace next.
              </Alert>
              {createProjectError && <Alert severity="error">{createProjectError}</Alert>}
              <TextField
                label="Project name"
                value={newProjectName}
                onChange={(event) => { setNewProjectName(event.target.value); setCreateProjectError(""); }}
                placeholder="e.g. Software Engineering Capstone"
                required
                fullWidth
                autoFocus
                inputProps={{ maxLength: 100 }}
              />
              <TextField
                label="Description"
                value={newProjectDescription}
                onChange={(event) => { setNewProjectDescription(event.target.value); setCreateProjectError(""); }}
                placeholder="Describe the purpose and goals of this project."
                required
                fullWidth
                multiline
                minRows={3}
                inputProps={{ maxLength: 1000 }}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={closeCreateProject} color="inherit">Cancel</Button>
            <Button
              type="submit"
              variant="contained"
              disabled={!newProjectName.trim() || !newProjectDescription.trim()}
            >
              Create project
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <CreateAssessmentModal
        visible={createFormOpen}
        onCancel={() => setCreateFormOpen(false)}
        onCreate={handleCreateForm}
      />

      <ReuseAssessmentModal
        assessments={demo.forms}
        isOpen={reuseFormOpen}
        onClose={() => setReuseFormOpen(false)}
        onFormSelect={handleReuseForm}
      />

      <Dialog
        open={scheduleOpen}
        onClose={() => { setScheduleOpen(false); setPendingForm(null); setScheduleError(""); }}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>Set up the assessment</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            {pendingForm && (
              <Alert severity="info">
                Feedback form: <strong>{pendingForm.name}</strong> · {pendingForm.inquiries.length} questions. The assessment schedule and participants are configured separately.
              </Alert>
            )}
            {scheduleError && <Alert severity="error">{scheduleError}</Alert>}
            <TextField
              label="Assessment name"
              value={assessmentName}
              onChange={(event) => { setAssessmentName(event.target.value); setScheduleError(""); }}
              required
              fullWidth
            />
            <TextField
              label="Description"
              value={assessmentDescription}
              onChange={(event) => { setAssessmentDescription(event.target.value); setScheduleError(""); }}
              required
              fullWidth
              multiline
              minRows={2}
            />
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2 }}>
              <TextField
                label="Start date"
                type="date"
                value={assessmentStartDate}
                onChange={(event) => { setAssessmentStartDate(event.target.value); setScheduleError(""); }}
                InputLabelProps={{ shrink: true }}
                required
                fullWidth
              />
              <TextField
                label="Due date"
                type="date"
                value={assessmentDueDate}
                onChange={(event) => { setAssessmentDueDate(event.target.value); setScheduleError(""); }}
                InputLabelProps={{ shrink: true }}
                required
                fullWidth
              />
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => { setScheduleOpen(false); setPendingForm(null); setScheduleError(""); }} color="inherit">Cancel</Button>
          <Button onClick={continueToParticipants} variant="contained">Choose participants</Button>
        </DialogActions>
      </Dialog>

      <PeerSelectModal
        isOpen={peerSelectOpen}
        onClose={() => { setPeerSelectOpen(false); setPendingForm(null); }}
        peers={activeProject?.peers ?? []}
        selected={selectedPeers}
        setSelected={setSelectedPeers}
        splitPeers={splitPeers}
        setSplitPeers={setSplitPeers}
        responders={responders}
        setResponders={setResponders}
        receivers={receivers}
        setReceivers={setReceivers}
        onConfirm={handleConfirmParticipants}
        confirmLabel="Create assessment and assignments"
      />

      <Dialog open={Boolean(responseAssignment)} onClose={closeResponse} fullWidth maxWidth="md">
        <DialogTitle>
          {responseMode === "edit" ? "Complete peer evaluation" : responseMode === "review" ? "Review submitted feedback" : "Released peer feedback"}
        </DialogTitle>
        <DialogContent dividers>
          {responseAssignment && selectedAssessment && activeProject && (
            <Stack spacing={2.5}>
              <Box>
                <Typography variant="subtitle2" color="text.secondary">{selectedAssessment.name}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {findPerson(activeProject, responseAssignment.responderId)?.name ?? "Responder"} evaluating {findPerson(activeProject, responseAssignment.respondeeId)?.name ?? "Peer"}
                </Typography>
              </Box>
              {selectedAssessment.feedbackForm.inquiries.map((inquiry) => (
                <InquiryResponseField
                  key={inquiry.id}
                  inquiry={inquiry}
                  value={responseAnswers[inquiry.id] ?? ""}
                  editable={responseMode === "edit"}
                  onChange={(value) => setResponseAnswers((previous) => ({ ...previous, [inquiry.id]: value }))}
                />
              ))}
              {responseMode === "edit" && !responseCompleteness.isComplete && (
                <Alert severity="warning">
                  Complete all questions before submitting ({responseCompleteness.completed} of {responseCompleteness.total} complete). You can save a draft at any time.
                </Alert>
              )}
              {responseMode !== "edit" && (
                <Alert severity="info">
                  {responseMode === "review"
                    ? "This is a submitted response. The project overseer can release it to the recipient."
                    : "This feedback has been released and is now visible to the recipient."}
                </Alert>
              )}
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={closeResponse} color="inherit">Close</Button>
          {responseMode === "edit" && <Button onClick={() => saveResponse(false)} variant="outlined">Save draft</Button>}
          {responseMode === "edit" && <Button onClick={() => saveResponse(true)} variant="contained" disabled={!responseCompleteness.isComplete}>Submit evaluation</Button>}
        </DialogActions>
      </Dialog>
    </Box>
  );
}

function SummaryCard({ icon, value, label }: { icon: ReactNode; value: string; label: string }) {
  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, bgcolor: "white" }}>
      <Stack direction="row" spacing={1.5} alignItems="center">
        <Box sx={{ width: 42, height: 42, display: "grid", placeItems: "center", borderRadius: 2, bgcolor: "#eaf1f8", color: "#193b61" }}>{icon}</Box>
        <Box>
          <Typography variant="h5" fontWeight={800} lineHeight={1.1}>{value}</Typography>
          <Typography variant="caption" color="text.secondary">{label}</Typography>
        </Box>
      </Stack>
    </Paper>
  );
}
