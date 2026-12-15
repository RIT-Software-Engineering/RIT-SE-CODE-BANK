"use client";

import { Add, AssignmentOutlined } from "@mui/icons-material";
import {
  Button,
  Card,
  CardActionArea,
  CardContent,
  Chip,
  Stack,
  Typography,
} from "@mui/material";
import type { Assessment } from "../types/assessment";

export type ProjectAssessmentListProps = {
  assessments: Assessment[];
  onAssessmentSelect: (assessmentId: string) => void;
  onAssign: () => void;
  emptyMessage?: string;
  assignLabel?: string;
};

const formatDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
};

export default function ProjectAssessmentList({
  assessments,
  onAssessmentSelect,
  onAssign,
  emptyMessage = "No assessments have been created for this project yet.",
  assignLabel = "Create assessment",
}: ProjectAssessmentListProps) {
  const sortedAssessments = [...assessments].sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime());

  return (
    <section>
      <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={2} sx={{ mb: 2 }}>
        <Typography variant="h6" component="h2">Assessments</Typography>
        <Button variant="contained" size="small" startIcon={<Add />} onClick={onAssign}>{assignLabel}</Button>
      </Stack>

      <Stack spacing={1.5}>
        {sortedAssessments.length === 0 ? (
          <Card variant="outlined">
            <CardContent sx={{ py: 4, textAlign: "center" }}>
              <AssignmentOutlined color="disabled" sx={{ fontSize: 34, mb: 1 }} />
              <Typography color="text.secondary" variant="body2">{emptyMessage}</Typography>
            </CardContent>
          </Card>
        ) : sortedAssessments.map((assessment) => {
          const dueDate = new Date(assessment.dueDate);
          if (!Number.isNaN(dueDate.getTime())) dueDate.setHours(23, 59, 59, 999);
          const overdue = !Number.isNaN(dueDate.getTime()) && dueDate.getTime() < Date.now();
          return (
            <Card key={assessment.id} variant="outlined">
              <CardActionArea onClick={() => onAssessmentSelect(assessment.id)}>
                <CardContent sx={{ py: 2 }}>
                  <Stack direction="row" alignItems="flex-start" justifyContent="space-between" spacing={2}>
                    <Stack spacing={0.5}>
                      <Typography fontWeight={700}>{assessment.name}</Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                        {assessment.description}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {formatDate(assessment.startDate)} – {formatDate(assessment.dueDate)}
                      </Typography>
                    </Stack>
                    <Chip size="small" label={overdue ? "Past due" : "View"} color={overdue ? "warning" : "default"} variant={overdue ? "filled" : "outlined"} />
                  </Stack>
                </CardContent>
              </CardActionArea>
            </Card>
          );
        })}
      </Stack>
    </section>
  );
}
