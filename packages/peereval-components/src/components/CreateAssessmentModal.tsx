"use client";

import { useState } from "react";
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import DeleteOutline from "@mui/icons-material/DeleteOutline";
import Add from "@mui/icons-material/Add";
import type { Inquiry, RubricRow } from "../types/assessment";
import { InquiryType } from "../types/assessment";

export type CreateAssessmentModalProps = {
  visible: boolean;
  onCancel: () => void;
  onCreate: (assessment: { title: string; inquiries: Inquiry[] }) => void;
};

const inquiryTypeOptions = [
  { label: "Free response", value: InquiryType.FREE_RESPONSE },
  { label: "Rating scale", value: InquiryType.RATING },
  { label: "Rubric", value: InquiryType.RUBRIC },
];

const newId = () => `question-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const splitChoices = (value: string) => value.split(/[;,]/).map((item) => item.trim()).filter(Boolean);

const initialInquiry = (): Inquiry => ({
  id: newId(),
  question: "",
  type: InquiryType.FREE_RESPONSE,
});

export default function CreateAssessmentModal({ visible, onCancel, onCreate }: CreateAssessmentModalProps) {
  const [title, setTitle] = useState("");
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);

  const reset = () => {
    setTitle("");
    setInquiries([]);
  };

  const handleCancel = () => {
    reset();
    onCancel();
  };

  const handleAddInquiry = () => setInquiries((previous) => [...previous, initialInquiry()]);

  const handleInquiryChange = (index: number, field: string, value: unknown) => {
    setInquiries((previous) => previous.map((inquiry, currentIndex) =>
      currentIndex === index ? { ...inquiry, [field]: value } as Inquiry : inquiry,
    ));
  };

  const handleTypeChange = (index: number, nextType: InquiryType) => {
    setInquiries((previous) => previous.map((inquiry, currentIndex) => {
      if (currentIndex !== index) return inquiry;
      const common = { id: inquiry.id || newId(), question: inquiry.question };
      if (nextType === InquiryType.RATING) {
        return {
          ...common,
          type: InquiryType.RATING,
          scale: inquiry.type === InquiryType.RATING ? inquiry.scale : 5,
          labels: inquiry.type === InquiryType.RATING ? inquiry.labels : "Needs improvement;Excellent",
        };
      }
      if (nextType === InquiryType.RUBRIC) {
        return {
          ...common,
          type: InquiryType.RUBRIC,
          options: inquiry.type === InquiryType.RUBRIC ? inquiry.options : "Beginning;Developing;Proficient;Excellent",
          rows: inquiry.type === InquiryType.RUBRIC ? inquiry.rows : [{ label: "Technical contribution" }],
        };
      }
      return { ...common, type: InquiryType.FREE_RESPONSE };
    }));
  };

  const updateRubricRow = (inquiryIndex: number, rowIndex: number, updatedRow: RubricRow) => {
    const inquiry = inquiries[inquiryIndex];
    if (inquiry?.type !== InquiryType.RUBRIC) return;
    handleInquiryChange(inquiryIndex, "rows", inquiry.rows.map((row, index) => index === rowIndex ? updatedRow : row));
  };

  const removeRubricRow = (inquiryIndex: number, rowIndex: number) => {
    const inquiry = inquiries[inquiryIndex];
    if (inquiry?.type !== InquiryType.RUBRIC) return;
    handleInquiryChange(inquiryIndex, "rows", inquiry.rows.filter((_, index) => index !== rowIndex));
  };

  const addRubricRow = (inquiryIndex: number) => {
    const inquiry = inquiries[inquiryIndex];
    if (inquiry?.type !== InquiryType.RUBRIC) return;
    handleInquiryChange(inquiryIndex, "rows", [...inquiry.rows, { label: "" }]);
  };

  const isInquiryValid = (inquiry: Inquiry) => {
    if (!inquiry.question.trim()) return false;
    if (inquiry.type === InquiryType.RATING) {
      const labels = splitChoices(inquiry.labels);
      return inquiry.scale >= 2 && inquiry.scale <= 10 && labels.length === 2;
    }
    if (inquiry.type === InquiryType.RUBRIC) {
      return splitChoices(inquiry.options).length >= 2
        && inquiry.rows.length > 0
        && inquiry.rows.every((row) => Boolean(row.label.trim()));
    }
    return true;
  };

  const canCreate = Boolean(title.trim()) && inquiries.length > 0 && inquiries.every(isInquiryValid);

  const handleSubmit = () => {
    if (!canCreate) return;
    const cleanInquiries = inquiries.map((inquiry) => ({
      ...inquiry,
      id: inquiry.id || newId(),
      question: inquiry.question.trim(),
      ...(inquiry.type === InquiryType.RATING
        ? { labels: splitChoices(inquiry.labels).join(";") }
        : {}),
      ...(inquiry.type === InquiryType.RUBRIC
        ? { options: splitChoices(inquiry.options).join(";"), rows: inquiry.rows.map((row) => ({ label: row.label.trim() })) }
        : {}),
    })) as Inquiry[];

    onCreate({ title: title.trim(), inquiries: cleanInquiries });
    reset();
  };

  return (
    <Dialog open={visible} onClose={handleCancel} fullWidth maxWidth="lg">
      <DialogTitle>Create a feedback form</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={3}>
          <TextField
            label="Feedback form name"
            required
            fullWidth
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="e.g. Sprint Collaboration Review"
          />

          <Stack spacing={2}>
            <Stack direction="row" alignItems="center" justifyContent="space-between">
              <Box>
                <Typography fontWeight={700}>Questions</Typography>
                <Typography variant="body2" color="text.secondary">Add questions that peers will answer about one another.</Typography>
              </Box>
              <Button onClick={handleAddInquiry} startIcon={<Add />} variant="outlined">Add question</Button>
            </Stack>

            {inquiries.length === 0 && (
              <Box border={1} borderColor="divider" borderRadius={2} p={3} textAlign="center">
                <Typography color="text.secondary">No questions yet. Add a question to start building the form.</Typography>
              </Box>
            )}

            {inquiries.map((inquiry, index) => (
              <Box key={inquiry.id} border={1} borderColor="divider" borderRadius={2} p={2}>
                <Stack spacing={2}>
                  <Stack direction={{ xs: "column", sm: "row" }} spacing={2} alignItems={{ sm: "flex-start" }}>
                    <TextField
                      label={`Question ${index + 1}`}
                      required
                      fullWidth
                      value={inquiry.question}
                      onChange={(event) => handleInquiryChange(index, "question", event.target.value)}
                    />
                    <FormControl sx={{ minWidth: { xs: "100%", sm: 190 } }}>
                      <InputLabel id={`inquiry-type-${inquiry.id}`}>Question type</InputLabel>
                      <Select
                        labelId={`inquiry-type-${inquiry.id}`}
                        value={inquiry.type}
                        label="Question type"
                        onChange={(event) => handleTypeChange(index, event.target.value as InquiryType)}
                      >
                        {inquiryTypeOptions.map((option) => (
                          <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                    <IconButton aria-label={`Remove question ${index + 1}`} color="error" onClick={() => setInquiries((previous) => previous.filter((_, itemIndex) => itemIndex !== index))}>
                      <DeleteOutline />
                    </IconButton>
                  </Stack>

                  {inquiry.type === InquiryType.RATING && (
                    <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                      <TextField
                        label="Rating scale"
                        type="number"
                        value={inquiry.scale}
                        onChange={(event) => handleInquiryChange(index, "scale", Math.max(2, Math.min(10, Number(event.target.value) || 2)))}
                        inputProps={{ min: 2, max: 10 }}
                        sx={{ width: { xs: "100%", sm: 160 } }}
                      />
                      <TextField
                        label="Low-end label"
                        value={inquiry.labels.split(/[;,]/)[0] ?? ""}
                        onChange={(event) => handleInquiryChange(index, "labels", `${event.target.value};${inquiry.labels.split(/[;,]/)[1] ?? ""}`)}
                        fullWidth
                      />
                      <TextField
                        label="High-end label"
                        value={inquiry.labels.split(/[;,]/)[1] ?? ""}
                        onChange={(event) => handleInquiryChange(index, "labels", `${inquiry.labels.split(/[;,]/)[0] ?? ""};${event.target.value}`)}
                        fullWidth
                      />
                    </Stack>
                  )}

                  {inquiry.type === InquiryType.RUBRIC && (
                    <Stack spacing={1.5}>
                      <TextField
                        label="Rating options (separate with semicolons)"
                        value={inquiry.options}
                        onChange={(event) => handleInquiryChange(index, "options", event.target.value)}
                        helperText="For example: Beginning;Developing;Proficient;Excellent"
                        fullWidth
                      />
                      <Typography variant="subtitle2">Rubric criteria</Typography>
                      {inquiry.rows.map((row, rowIndex) => (
                        <Stack key={`${inquiry.id}-row-${rowIndex}`} direction="row" spacing={1} alignItems="center">
                          <TextField
                            size="small"
                            label={`Criterion ${rowIndex + 1}`}
                            value={row.label}
                            onChange={(event) => updateRubricRow(index, rowIndex, { label: event.target.value })}
                            fullWidth
                          />
                          <IconButton aria-label={`Remove criterion ${rowIndex + 1}`} color="error" onClick={() => removeRubricRow(index, rowIndex)}>
                            <DeleteOutline fontSize="small" />
                          </IconButton>
                        </Stack>
                      ))}
                      <Box>
                        <Button size="small" onClick={() => addRubricRow(index)} startIcon={<Add />}>Add criterion</Button>
                      </Box>
                    </Stack>
                  )}
                </Stack>
              </Box>
            ))}
          </Stack>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={handleCancel} color="inherit">Cancel</Button>
        <Button variant="contained" onClick={handleSubmit} disabled={!canCreate}>Create form</Button>
      </DialogActions>
    </Dialog>
  );
}
