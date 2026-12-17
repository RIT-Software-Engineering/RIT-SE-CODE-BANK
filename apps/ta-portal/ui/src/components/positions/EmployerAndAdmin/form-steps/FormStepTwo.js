// src/components/positions/EmployerAndAdmin/form-steps/FormStepTwo.js
'use client';

import { Controller, useWatch } from "react-hook-form";
import GradeSelector from "../../../common/fields/GradeSelector";
import PrerequisiteCheckboxes from "../form-components/PrerequisiteCheckboxes";
import {
  Box,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  TextField,
  Checkbox,
  FormControlLabel,
} from "@mui/material";

/**
 * The second step in the multi-step form for creating a new job position.
 *
 * Includes fields for:
 * - Prerequisites (PrerequisiteCheckboxes)
 * - Minimum grade requirement (GradeSelector)
 * - Instruction Mode (Select)
 * - Room (optional TextField)
 * - Max TA's (TextField)
 *
 * @prop {function} register - The register function from react-hook-form.
 * @prop {function} setValue - Updates the room when Remote is selected.
 * @prop {object} control - The control object from react-hook-form.
 * @prop {object} errors - The errors object from react-hook-form.
 * @returns {ReactNode} The form step component.
 */
export default function FormStepTwo({ register, control, errors, setValue }) {
  const mode = useWatch({ control, name: "locationType" });

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <PrerequisiteCheckboxes register={register} control={control} />
      <Controller
        name="isPublic"
        control={control}
        render={({ field }) => (
          <FormControlLabel
            label="Public position"
            control={
              <Checkbox
                checked={field.value === true}
                onChange={(event) => field.onChange(event.target.checked)}
              />
            }
          />
        )}
      />
      
      <Controller
        name="gradeRequirement"
        control={control}
        render={({ field, fieldState }) => (
          <GradeSelector
            {...field}
            id="gradeRequirement"
            label="Minimum Grade Required"
            isOptional={true}
            error={fieldState.error}
            
          />
        )}
      />

      <FormControl fullWidth>
        <InputLabel id="locationType-label">Instruction Mode</InputLabel>
        <Controller
          name="locationType"
          control={control}
          render={({ field }) => (
            <Select
              {...field}
              labelId="locationType-label"
              id="locationType"
              label="Instruction Mode"
              onChange={(event) => {
                field.onChange(event);
                if (event.target.value === "REMOTE") {
                  setValue("location", "", { shouldDirty: true });
                }
              }}
              sx={(theme) => ({ background: theme.palette.mode === "dark" ? "" : "white" })}
            >
              <MenuItem value="REMOTE">Remote</MenuItem>
              <MenuItem value="HYBRID">Hybrid</MenuItem>
              <MenuItem value="INPERSON">In-Person</MenuItem>
            </Select>
          )}
        />
      </FormControl>

      <Controller
        name="location"
        control={control}
        render={({ field, fieldState }) => (
          <TextField
            {...field}
            fullWidth
            id="location"
            label="Room"
            placeholder="e.g., GOL-1400"
            slotProps={{ inputLabel: { shrink: true } }}
            disabled={mode === "REMOTE"}
            error={!!fieldState.error}
            helperText={fieldState.error?.message}
            sx={(theme) => ({
              "& .MuiOutlinedInput-root": {
                backgroundColor: theme.palette.mode === "dark" ? "" : "white",
              },
            })}
          />
        )}
      />

      <TextField
        fullWidth
        type="number"
        id="maxTAs"
        label="Max TA's"
        {...register("maxTAs", { 
          valueAsNumber: true,
          min: { value: 1, message: "Must have at least 1 TA." } 
        })}
        error={!!errors.maxTAs}
        helperText={errors.maxTAs?.message}
        sx={(theme) => ({
            "& .MuiOutlinedInput-root": {
              backgroundColor:
                theme.palette.mode === "dark"
                  ? ""
                  : "white",
            }
          })}
      />
    </Box>
  );
}