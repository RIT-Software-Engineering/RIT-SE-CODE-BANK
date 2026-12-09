// src/components/positions/EmployerAndAdmin/form-components/ScheduleEditor.js
'use client';

import { useState } from "react";
import {
  Box,
  Button,
  Divider,
  FormControl,
  Grid,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  TextField,
  Typography,
} from "@mui/material";
import { Delete as TrashIcon } from "@mui/icons-material";

export function getTimeSlotError(slot) {
  if (!slot?.dayOfWeek || !slot.startTime || !slot.endTime) {
    return "Choose a day, start time, and end time.";
  }

  // Native time inputs produce zero-padded 24-hour times.
  const clock = /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;
  if (!clock.test(slot.startTime) || !clock.test(slot.endTime)) {
    return "Enter valid class times.";
  }

  const withSeconds = (time) => time.length === 5 ? `${time}:00` : time;
  if (withSeconds(slot.endTime) <= withSeconds(slot.startTime)) {
    return "End time must be after start time.";
  }

  return "";
}

/**
 * ScheduleEditor component allows editing a weekly schedule with days and time ranges.
 * Users can add, update, and remove schedule entries, and the changes are
 * propagated to a parent component via `onSchedulesChange`.
 *
 * @component
 * @param {Object} props - Component props
 * @param {Array<{dayOfWeek: string, startTime: string, endTime: string, id?: string|number}>} [props.initialSchedules=[]] - Initial schedule entries
 * @param {function(Array): void} props.onSchedulesChange - Callback triggered when schedules are updated
 */

export default function ScheduleEditor({
  initialSchedules = [],
  onSchedulesChange,
}) {
  const [schedules, setSchedules] = useState(initialSchedules);
  const [addError, setAddError] = useState("");
  const [newSchedule, setNewSchedule] = useState({
    dayOfWeek: "Monday",
    startTime: "",
    endTime: "",
  });

  const triggerParentUpdate = (updatedSchedules) => {
    setSchedules(updatedSchedules);
    if (onSchedulesChange) {
      onSchedulesChange(updatedSchedules);
    }
  };

  const handleTimeChange = (index, field, value) => {
    const updatedSchedules = schedules.map((schedule, i) => {
      if (i === index) {
        return { ...schedule, [field]: value };
      }
      return schedule;
    });
    triggerParentUpdate(updatedSchedules);
  };

  const handleRemoveSchedule = (index) => {
    const updatedSchedules = schedules.filter((_, i) => i !== index);
    triggerParentUpdate(updatedSchedules);
  };

  const handleNewScheduleInputChange = (e) => {
    const { name, value } = e.target;
    setNewSchedule((prev) => ({ ...prev, [name]: value }));
    setAddError("");
  };

  const handleAddSchedule = () => {
    const error = getTimeSlotError(newSchedule);
    setAddError(error);
    if (error) return;

    triggerParentUpdate([...schedules, newSchedule]);
    setNewSchedule({ dayOfWeek: "Monday", startTime: "", endTime: "" });
  };

  return (
    <Paper variant="outlined" sx={(theme) => ({
    p: 2,
    bgcolor:
      theme.palette.mode === "dark"
        ? ""
        : "#e0e0e0",    
  })}
>
      <Typography variant="h3" gutterBottom>
        Edit Weekly Schedule
      </Typography>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, mb: 2 }}>
        {schedules.map((schedule, index) => (
          <Grid container spacing={2} key={schedule.id || index} alignItems="center">
            <Grid item xs={4}>
              <Typography sx={{ textTransform: 'capitalize' }}>
                {schedule.dayOfWeek.toLowerCase()}
              </Typography>
            </Grid>
            <Grid item xs={3}>
              <TextField
                type="time"
                value={schedule.startTime}
                onChange={(e) => handleTimeChange(index, "startTime", e.target.value)}
                fullWidth
                size="small"
                sx={(theme) => ({
            "& .MuiOutlinedInput-root": {
              backgroundColor:
                theme.palette.mode === "dark"
                  ? ""
                  : "white",
            }
          })}
              />
            </Grid>
            <Grid item xs={3}>
              <TextField
                type="time"
                value={schedule.endTime}
                onChange={(e) => handleTimeChange(index, "endTime", e.target.value)}
                fullWidth
                size="small"
                error={Boolean(getTimeSlotError(schedule))}
                helperText={getTimeSlotError(schedule)}
                sx={(theme) => ({
            "& .MuiOutlinedInput-root": {
              backgroundColor:
                theme.palette.mode === "dark"
                  ? ""
                  : "white",
            }
          })}
              />
            </Grid>
            <Grid item xs={2} sx={{ textAlign: 'right' }}>
              <IconButton onClick={() => handleRemoveSchedule(index)} aria-label="Remove schedule" size="small">
                <TrashIcon />
              </IconButton>
            </Grid>
          </Grid>
        ))}
      </Box>
      <Divider sx={{ my: 2 }} />
      <Typography variant="h3" gutterBottom>Add a New Day</Typography>
      {/* Replaced Grid with a Flexbox container for better control */}
      <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, gap: 2, alignItems: 'center' }}>
        <FormControl size="small" sx={{ flex: 1.5, width: '100%' }}>
          <InputLabel>Day</InputLabel>
          <Select
            name="dayOfWeek"
            label="Day"
            value={newSchedule.dayOfWeek}
            onChange={handleNewScheduleInputChange}
          sx={(theme)=>({ background: theme.palette.mode === 'dark'
                    ? "" : "white" })}
          >
            <MenuItem value="Monday">Monday</MenuItem>
            <MenuItem value="Tuesday">Tuesday</MenuItem>
            <MenuItem value="Wednesday">Wednesday</MenuItem>
            <MenuItem value="Thursday">Thursday</MenuItem>
            <MenuItem value="Friday">Friday</MenuItem>
          </Select>
        </FormControl>
        <TextField
          type="time"
          name="startTime"
          label="Start Time"
          value={newSchedule.startTime}
          onChange={handleNewScheduleInputChange}
          size="small"
          InputLabelProps={{ shrink: true }}
          sx={(theme) => ({ flex: 1, width: '100%',
            "& .MuiOutlinedInput-root": {
              backgroundColor:
                theme.palette.mode === "dark"
                  ? ""
                  : "white",
            }
          })}
        />
        <TextField
          type="time"
          name="endTime"
          label="End Time"
          value={newSchedule.endTime}
          onChange={handleNewScheduleInputChange}
          error={Boolean(addError)}
          helperText={addError}
          size="small"
          InputLabelProps={{ shrink: true }}
          sx={(theme) => ({ flex: 1, width: '100%',
            "& .MuiOutlinedInput-root": {
              backgroundColor:
                theme.palette.mode === "dark"
                  ? ""
                  : "white",
            }
          })}
        />
        <Button
          onClick={handleAddSchedule}
          variant="contained"
          sx={{ height: '40px', width: { xs: '100%', sm: 'auto' } }}
        >
          Add
        </Button>
      </Box>
    </Paper>
  );
}