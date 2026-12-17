// src/components/positions/EmployerAndAdmin/MultiStepForm.js
'use client';

import FormStepOne from "./form-steps/FormStepOne";
import FormStepTwo from "./form-steps/FormStepTwo";
import FormStepThree from "./form-steps/FormStepThree";
import DisplayField from "../../common/fields/DisplayField";
import { useState, useEffect } from "react";
import { Controller } from "react-hook-form";
import {
  Box,
  Button,
  Stepper,
  Step,
  StepLabel,
  CircularProgress,
  Divider,
  FormControlLabel,
  Checkbox,
} from "@mui/material";

const steps = ["Course Details", "Position Logistics", "Schedule"];

/**
 * A multi-step form for creating or editing a job position.
 * 
 * The form is divided into three steps:
 * 1. Course Details: This step includes fields for course code, section number, and semester code.
 * 2. Position Logistics: This step includes fields for location, maximum number of TAs, grade requirement, and course taken requirement.
 * 3. Schedule: This step includes fields for start date, end date, and schedule (with days of the week and start and end times).
 * 
 * @param {function} onSubmit - The function to call when the form is submitted.
 * @param {function} onClose - The function to call when the form is closed.
 * @param {boolean} isEditMode - Whether the form is in edit mode or not.
 * @param {object} job - The job object to edit, if `isEditMode` is true.
 * @param {object} formMethods - The form methods object from `useForm`.
 */
export default function MultiStepForm({
  onSubmit,
  assignmentOnly,
  rounded,
  employerField,
  onClose,
  isEditMode,
  job,
  formMethods,
}) {
  const [pending, setPending] = useState(false);
  const [currentStep, setCurrentStep] = useState(1);
  const {
    register,
    handleSubmit,
    control,
    trigger,
    getValues,
    setValue,
    formState: { errors, isSubmitting },
  } = formMethods;

  const handleNext = async (event) => {
    event.preventDefault();
    const fieldsByStep = {
      1: ["courseCode", "sectionNumber", "semesterCode"],
      2: ["locationType", "location", "maxTAs", "gradeRequirement", "courseTakenRequirement"],
    };

    const fieldsToValidate = fieldsByStep[currentStep];
    
    if (fieldsToValidate) {
      const isValid = await trigger(fieldsToValidate);
      if (isValid) {
        setCurrentStep((prev) => prev + 1);
      }
    } else {
      setCurrentStep((prev) => prev + 1);
    }
  };

  const handleBack = () => {
    setCurrentStep((prev) => prev - 1);
  };

  useEffect(() => {
    if (isEditMode) {
      setCurrentStep(2);
    }
  }, [isEditMode]);

  return (
    <Box component="form" onSubmit={pending ? event => event.preventDefault() : assignmentOnly ? event => {
      // Assignment alone must also work for legacy positions without schedules.
      event.preventDefault();
      assignmentOnly();
    } : handleSubmit(onSubmit)} noValidate>
      {!isEditMode && (
        <Stepper activeStep={currentStep - 1} alternativeLabel sx={{ mb: 4 }}>
          {steps.map((label) => (
            <Step key={label}>
              <StepLabel>{label}</StepLabel>
            </Step>
          ))}
        </Stepper>
      )}

      {isEditMode && <DisplayField label={"Position ID"} value={job.id} />}
      {employerField}
      
      <Box sx={{ minHeight: 300, p: 1 }}>
        {currentStep === 1 && !isEditMode && (
          <FormStepOne
            getValues={getValues}
            setValue={setValue}
            register={register}
            errors={errors}
            control={control}
            isEditMode={isEditMode}
          />
        )}
        {(isEditMode || currentStep === 2) && (
          <Box sx={{ p: 1.5 }}>
            <FormStepTwo setValue={setValue} register={register} control={control} errors={errors} />
          </Box>
        )}
        {/* {isEditMode && <Divider sx={{ mb: 3, visibility: 'hidden'}} />} */}
        {(isEditMode || currentStep === 3) && (
          <Box sx={{ p: 1.5 }}>
            <FormStepThree rounded={rounded} onPending={setPending} register={register} control={control} errors={errors} />
          </Box>
        )}
      </Box>

      <Divider sx={{ my: 1 }} />

      <Box sx={{ display: 'flex', justifyContent: 'space-between', pt: 2 }}>


        <Button  variant="outlined" 
          onClick={ (currentStep > 1 && !isEditMode) || currentStep === 3 ? handleBack : onClose }
          disabled={isSubmitting || (pending && !isEditMode)}
          sx={(theme) => ({
            backgroundColor:
              theme.palette.mode === "dark"
                ? ""
                : "white",

          })}
        >
          { (currentStep > 1 && !isEditMode) || currentStep === 3 ? "Back" : "Cancel" }
        </Button>

        {(!isEditMode && currentStep < 3) ? (
          <Button variant="contained" onClick={handleNext}>
            Next
          </Button>
        ) : (
          <Button
            type="submit"
            variant="contained"
            color="success"
            disabled={isSubmitting || pending}
          >
            {isSubmitting ? <CircularProgress size={24} color="inherit" /> : (isEditMode ? "Save Changes" : "Create Position")}
          </Button>
        )}
      </Box>
    </Box>
  );
}