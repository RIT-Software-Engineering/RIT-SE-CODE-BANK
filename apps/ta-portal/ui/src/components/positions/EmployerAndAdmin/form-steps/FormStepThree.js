// src/components/positions/EmployerAndAdmin/form-steps/FormStepThree.js
'use client';

import { Controller, useWatch } from "react-hook-form";
import { Box, TextField, Typography } from "@mui/material";
import ScheduleEditor, {
  getTimeSlotError,
} from "../form-components/ScheduleEditor";

/**
 * Component for Step 3 of the Employer and Admin form.
 * Includes start date, end date, and schedule validation.
 */
export default function FormStepThree({ register, control, errors }) {
  const startDate = useWatch({
    control,
    name: "startDate",
  });

  const endDate = useWatch({
    control,
    name: "endDate",
  });

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <TextField
        fullWidth
        type="date"
        id="startDate"
        label="Start Date"
        InputLabelProps={{ shrink: true }}
        inputProps={{
          max: endDate || undefined,
        }}
        {...register("startDate", {
          required: "Start date is required.",
          validate: (value, formValues) =>
            !formValues.endDate ||
            value <= formValues.endDate ||
            "Start date cannot be after the end date.",
          deps: ["endDate"],
        })}
        error={!!errors.startDate}
        helperText={errors.startDate?.message}
        sx={(theme) => ({
          "& .MuiOutlinedInput-root": {
            backgroundColor:
              theme.palette.mode === "dark" ? "" : "white",
          }
        })}
      />

      <TextField
        fullWidth
        type="date"
        id="endDate"
        label="End Date"
        InputLabelProps={{ shrink: true }}
        inputProps={{
          min: startDate || undefined,
        }}
        {...register("endDate", {
          required: "End date is required.",
          validate: (value, formValues) =>
            !formValues.startDate ||
            value >= formValues.startDate ||
            "End date cannot be before the start date.",
          deps: ["startDate"],
        })}
        error={!!errors.endDate}
        helperText={errors.endDate?.message}
        sx={(theme) => ({
          "& .MuiOutlinedInput-root": {
            backgroundColor:
              theme.palette.mode === "dark" ? "" : "white",
          }
        })}
      />

      <Controller
        name="jobSchedules"
        control={control}
        rules={{
          validate: (slots) => {
            if (!Array.isArray(slots) || slots.length === 0) {
              return "Add at least one class time slot.";
            }

            for (const [index, slot] of slots.entries()) {
              const error = getTimeSlotError(slot);
              if (error) return `Time slot ${index + 1}: ${error}`;
            }

            return true;
          },
        }}
        render={({ field }) => (
          <>
            <ScheduleEditor
              initialSchedules={field.value}
              onSchedulesChange={field.onChange}
            />

            {errors.jobSchedules && (
              <Typography
                color="error"
                variant="caption"
                sx={{ mt: 1, ml: 2 }}
              >
                {errors.jobSchedules.message}
              </Typography>
            )}
          </>
        )}
      />
    </Box>
  );
}