'use client';

import { useNotification } from '@/contexts/NotificationContext';
import { useState, useEffect } from 'react';
import {
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  TextField,
  Typography,
} from '@mui/material';
import { getApplicationNote, setApplicationNote } from '@/services/db-apis';

/**
 * ApplicationNoteForm component for capturing admin/employer notes in a modal dialog.
 *
 * Displays a dialog with a text field for entering a note, along with
 * cancel and save actions. Text field is updated with the existing notes and only saves
 * if the user presses the save button
 *
 * @param {Object} props - Component props
 * @param {boolean} props.isOpen - Whether the dialog is open
 * @param {Function} props.onClose - Callback to close the dialog
 * @param {boolean} props.isProcessing - Whether the confirm action is processing (disables input and shows loader)
 * @param {Number} props.applicationId - Application ID for the desired note
 */

export default function ApplicationNoteForm({ isOpen, onClose, isProcessing, applicationId, onSaved }) {
  const { showNotification } = useNotification();
  const [note, setNote] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setIsLoading(true);
    setNote('');
    getApplicationNote(applicationId)
      .then(value => { if (active) setNote(value ?? ''); })
      .catch(error => {
        if (active) showNotification(error.message || 'Failed to fetch note.', 'error');
      })
      .finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, [isOpen, applicationId, showNotification]);

  const handleConfirm = async () => {
    setIsLoading(true);
    try {
      await setApplicationNote(applicationId, note);
      showNotification('Private note saved.', 'success');
      onClose();
      onSaved?.();
    } catch (error) {
      showNotification(error.message || 'Failed to save note.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCancel = () => {
    onClose();
  };

  return (
    <Dialog open={isOpen} onClose={handleCancel} fullWidth maxWidth="sm">
      <DialogTitle>
        <Typography variant="h2" component="div">
          {"Private Notes"}
        </Typography>
      </DialogTitle>
      <DialogContent dividers>
        <Typography color="text.secondary">Notes are visible only to admins and the assigned faculty.</Typography>
        <TextField
          autoFocus
          margin="dense"
          id="note"
          label=""
          type="text"
          fullWidth
          multiline
          rows={4}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Enter custom note..."
          disabled={isProcessing || isLoading}
          sx={(theme) => ({
            "& .MuiOutlinedInput-root": {
              backgroundColor:
                theme.palette.mode === "dark"
                  ? ""
                  : "white",
            }
          })}
        />
      </DialogContent>
      <DialogActions sx={{ p: 3 }}>
        <Button onClick={handleCancel} disabled={isProcessing || isLoading}>
          Cancel
        </Button>
        <Button
          onClick={handleConfirm}
          variant="contained"
          color="primary"
          disabled={isProcessing || isLoading}
        >
          {isProcessing || isLoading ? <CircularProgress size={24} /> : 'Save'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}