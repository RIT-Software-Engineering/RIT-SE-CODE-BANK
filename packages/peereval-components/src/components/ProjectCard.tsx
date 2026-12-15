"use client";

import { ArrowForward } from "@mui/icons-material";
import {
  Card,
  CardActionArea,
  CardContent,
  Stack,
  Typography,
} from "@mui/material";

export type ProjectCardProps = {
  name: string;
  description: string;
  onClick: () => void;
};

export default function ProjectCard({ name, description, onClick }: ProjectCardProps) {
  return (
    <Card variant="outlined" sx={{ height: "100%", borderRadius: 2, transition: "box-shadow 160ms ease, transform 160ms ease", "&:hover": { boxShadow: 3, transform: "translateY(-2px)" } }}>
      <CardActionArea onClick={onClick} focusRipple sx={{ height: "100%" }}>
        <CardContent sx={{ p: 2.5 }}>
          <Stack direction="row" spacing={2} alignItems="flex-start" justifyContent="space-between">
            <Stack spacing={1}>
              <Typography variant="h6" component="h2" fontWeight={700}>{name}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: "pre-line" }}>{description}</Typography>
            </Stack>
            <ArrowForward color="action" fontSize="small" sx={{ mt: 0.5 }} />
          </Stack>
        </CardContent>
      </CardActionArea>
    </Card>
  );
}
