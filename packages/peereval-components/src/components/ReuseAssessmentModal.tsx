"use client";

import { useState } from "react";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  Modal,
  Typography,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import InquiryResponseField from "./InquiryResponseField";
import type { FeedbackForm } from "../types/assessment";

export type ReuseAssessmentModalProps = {
  assessments: FeedbackForm[];
  isOpen: boolean;
  onClose: () => void;
  onFormSelect: (form: FeedbackForm) => void;
};

export default function ReuseAssessmentModal({ assessments, isOpen, onClose, onFormSelect }: ReuseAssessmentModalProps) {
  const [openIds, setOpenIds] = useState<string[]>([]);
  if (!isOpen) return null;

  return (
    <Modal open={isOpen} onClose={onClose} aria-labelledby="reuse-feedback-form-title">
      <Box sx={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)", bgcolor: "background.paper", borderRadius: 2, boxShadow: 24, p: 3, width: "calc(100% - 32px)", maxWidth: 680, maxHeight: "85vh", overflowY: "auto" }}>
        <Typography id="reuse-feedback-form-title" variant="h5" fontWeight={800} mb={1}>Reuse a feedback form</Typography>
        <Typography color="text.secondary" variant="body2" mb={3}>Choose an existing set of questions to use for a new project assessment.</Typography>
        {assessments.length === 0 ? (
          <Typography color="text.secondary" py={3}>No saved feedback forms are available yet. Create a form first.</Typography>
        ) : assessments.map((form) => (
          <Accordion
            key={form.id}
            expanded={openIds.includes(form.id)}
            onChange={(_, expanded) => setOpenIds((previous) => expanded ? [...previous, form.id] : previous.filter((id) => id !== form.id))}
            sx={{ mb: 1.5 }}
          >
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Box>
                <Typography fontWeight={700}>{form.name}</Typography>
                <Typography variant="caption" color="text.secondary">{form.inquiries.length} questions</Typography>
              </Box>
            </AccordionSummary>
            <AccordionDetails>
              {form.inquiries.map((inquiry) => (
                <Box key={inquiry.id} sx={{ py: 1.5, borderBottom: "1px solid", borderColor: "divider" }}>
                  <InquiryResponseField inquiry={inquiry} value="" editable={false} />
                </Box>
              ))}
              <Button fullWidth variant="contained" sx={{ mt: 2 }} onClick={() => onFormSelect(form)}>Use this feedback form</Button>
            </AccordionDetails>
          </Accordion>
        ))}
        <Box display="flex" justifyContent="flex-end" mt={2}>
          <Button onClick={onClose} color="inherit">Close</Button>
        </Box>
      </Box>
    </Modal>
  );
}
