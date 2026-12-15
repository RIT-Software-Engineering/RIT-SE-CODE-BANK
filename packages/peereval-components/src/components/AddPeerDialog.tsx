"use client";

import type { FormEvent } from "react";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from "@mui/material";

export type AddPeerDialogProps = {
  open: boolean;
  email: string;
  error: string;
  onEmailChange: (email: string) => void;
  onClose: () => void;
  onSubmit: () => void;
  title?: string;
  submitLabel?: string;
};

export default function AddPeerDialog({
  open,
  email,
  error,
  onEmailChange,
  onClose,
  onSubmit,
  title = "Add a project peer",
  submitLabel = "Add peer",
}: AddPeerDialogProps) {
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <form onSubmit={handleSubmit}>
        <DialogTitle>{title}</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            margin="dense"
            label="Peer email address"
            type="email"
            fullWidth
            value={email}
            onChange={(event) => onEmailChange(event.target.value)}
            required
            error={Boolean(error)}
            helperText={error || "Use the email address associated with the project member."}
            inputProps={{ autoComplete: "email" }}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} color="inherit">Cancel</Button>
          <Button type="submit" variant="contained" disabled={!email.trim()}>{submitLabel}</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
