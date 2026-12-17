// src/components/positions/EmployerAndAdmin/MultiStepForm.js
'use client';

import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import EmployerSelect from "./form-components/EmployerSelect";
import { useForm } from "react-hook-form";
import MultiStepForm from "./MultiStepForm";
import { convertTimeToUTCISO } from "@/utils/applicationUtils";
import { loadSchedule } from "@/utils/scheduleUtils";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  Typography,
} from "@mui/material";

/**
 * Formats a date string into a format that can be used as an input value.
 * If the input string is invalid, returns an empty string.
 *
 * @param {string} dateString - The date string to format.
 * @returns {string} A string representing the date in the format "YYYY-MM-DD".
 */
const formatDateToInputValue = (dateString) => {
  if (!dateString) return "";
  try {
    const date = new Date(dateString);
    return date.toISOString().split("T")[0];
  } catch (error) {
    return "";
  }
};

const roomValue = ({ locationType, location }) => locationType === "REMOTE" ? "" : location ?? "";

const newJobTemplate = {
  location: "",
  locationType: "INPERSON",
  maxTAs: 1,
  startDate: "",
  endDate: "",
  jobSchedules: [],
  courseCode: "",
  jobPositionStatus: 'PENDING_APPROVAL',
  sectionNumber: "",
  semesterCode: "",
  gradeRequirement: null,
  courseTakenRequirement: false,
  isPublic: true,
};

/**
 * A modal component for creating or editing a job position.
 *
 * The modal displays a form with fields for the job position's details,
 * including the location, maximum number of TAs, start and end dates,
 * job schedules, course code, job position status, section number, and
 * semester code. The form also includes fields for the grade requirement
 * and course taken requirement.
 *
 * The modal takes in a `job` object as a prop, which is the job position to
 * be edited. If `job` is null, the modal is in create mode. The modal
 * also takes in an `onClose` function, which is called when the modal is
 * closed (either by clicking the close button or by submitting the form).
 * The modal also takes in an `onSave` function, which is called when the
 * form is submitted and the job position data is valid.
 *
 * The modal uses the `useForm` hook from `react-hook-form` to manage the
 * form state.
 */
export default function EditPositionModal({
  job,
  onClose,
  onSave,
  isCopyMode
}) {
  const isEditMode = !!job && isCopyMode == false;

  const { currentUser } = useAuth();
  const canAssign = isEditMode && currentUser?.role === 'ADMIN';
  const [employer, setEmployer] = useState(job?.username ?? null);
  const assignment = canAssign && employer !== job.username
    ? { employerUsername: employer, expectedEmployerUsername: job.username }
    : null;

  const [schedule] = useState(() => loadSchedule(job?.jobSchedules));
  const formMethods = useForm({
    defaultValues: (isEditMode || isCopyMode)
      ? {
        ...job,
        location: roomValue(job),
        isPublic: job.isPublic ?? true,
        startDate: formatDateToInputValue(job.startDate),
        endDate: formatDateToInputValue(job.endDate),
        jobSchedules: schedule.slots,
      }
      : newJobTemplate,
  });

  const { isDirty } = formMethods.formState;
  const onSubmit = async (data) => {
    try {
      const payload = { ...data, ...assignment, location: roomValue(data) };

      if (payload.jobPositionStatus === 'REJECTED') {
        payload.jobPositionStatus = 'PENDING_APPROVAL';
      }

      payload.maxTAs = parseInt(data.maxTAs, 10) || 0;

      if (payload.startDate)
        payload.startDate = new Date(`${payload.startDate}T00:00:00.000Z`);
      if (payload.endDate)
        payload.endDate = new Date(`${payload.endDate}T00:00:00.000Z`);
      if (Array.isArray(payload.jobSchedules)) {
        payload.jobSchedules = payload.jobSchedules.map((schedule) => ({
          ...schedule,
          startTime: convertTimeToUTCISO(schedule.startTime),
          endTime: convertTimeToUTCISO(schedule.endTime),
        }));
      } else {
        payload.jobSchedules = [];
      }

      onSave(payload);

    } catch (error) {
      console.error("Failed to prepare position data:", error);
    }
  };

  return (
    <Dialog open={true} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>
        <Typography variant="h2" component="div">
          {isCopyMode
            ? "Copy Position"
            : isEditMode
              ? "Edit Job Position"
              : "Create New Job Position"}
        </Typography>
      </DialogTitle>
      <DialogContent>
        <MultiStepForm
          onSubmit={onSubmit}
          assignmentOnly={assignment && !isDirty ? () => onSave(assignment) : null}
          employerField={canAssign && (
            <EmployerSelect job={job} username={employer} onChange={setEmployer} />
          )}
          onClose={onClose}
          isEditMode={isEditMode}
          job={job}
          formMethods={formMethods}
          rounded={schedule.rounded}
        />
      </DialogContent>
    </Dialog>
  );
}