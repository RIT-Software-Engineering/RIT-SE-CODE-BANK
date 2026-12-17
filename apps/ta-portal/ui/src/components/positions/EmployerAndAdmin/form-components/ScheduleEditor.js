'use client';

import { useState } from "react";
import {
  Alert, Autocomplete, Box, Button, Checkbox, Divider, IconButton, Paper,
  Stack, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from "@mui/material";
import { Delete, Edit } from "@mui/icons-material";
import { weekdays, times, timeLabel, slotError, sortSchedule } from "@/utils/scheduleUtils";

const empty = { days: [], startTime: "", endTime: "", editing: [] };

function TimeDropdown({ label, value, onChange }) {
  return (
    <Autocomplete
      sx={{ flex: 1, minWidth: 145 }}
      size="small"
      disableListWrap
      openOnFocus
      options={times}
      getOptionLabel={timeLabel}
      value={value || null}
      onChange={(_, time) => onChange(time ?? "")}
      renderInput={params => <TextField {...params} label={label} />}
    />
  );
}

export default function ScheduleEditor({ schedules, onSchedulesChange, rounded, onPending }) {
  const [selected, setSelected] = useState([]);
  const [draft, setDraft] = useState(empty);
  const [error, setError] = useState("");
  const { days, startTime, endTime, editing } = draft;
  const pending = Boolean(editing.length || days.length || startTime || endTime);

  function update(next) {
    setDraft(next);
    setError("");
    onPending(Boolean(next.editing.length || next.days.length || next.startTime || next.endTime));
  }

  function reset() {
    update(empty);
    setSelected([]);
  }

  function edit(indices) {
    const rows = indices.map(index => schedules[index]);
    const days = rows.map(row => row.dayOfWeek);
    if (new Set(days).size !== days.length) {
      setError("Select only one entry per day to apply a shared time.");
      return;
    }
    const first = rows[0];
    const same = rows.every(row => row.startTime === first.startTime && row.endTime === first.endTime);
    setSelected(indices);
    update({
      editing: indices, days: days.filter(day => weekdays.includes(day)),
      startTime: same ? first.startTime : "", endTime: same ? first.endTime : "",
    });
  }

  function apply() {
    if (!days.length) return setError("Select at least one day.");
    if (!startTime || !endTime) return setError("Choose a start and end time.");
    const retained = schedules.filter((_, index) => !editing.includes(index));
    const replacements = days.map(dayOfWeek => ({ dayOfWeek, startTime, endTime }));
    const next = [...retained, ...replacements];
    // Allow unrelated invalid legacy rows to be repaired one at a time.
    for (const row of replacements) {
      const reason = slotError(row, next);
      if (reason) return setError(row.dayOfWeek + ": " + reason);
    }
    onSchedulesChange(sortSchedule(next));
    reset();
  }

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack spacing={2}>
        <Typography variant="h3">Weekly Schedule</Typography>
        {rounded && (
          <Alert severity="info">
            Existing times were rounded to the nearest five minutes. Review them before saving.
            Times rounding past the end of the day need a new selection.
          </Alert>
        )}
        <Typography variant="subtitle1" fontWeight="bold" aria-live="polite">
          {editing.length === 1 ? "Edit schedule entry" :
            editing.length ? "Edit " + editing.length + " entries" : "Add a time range"}
        </Typography>
        <ToggleButtonGroup
          aria-label="Days of the week"
          color="primary"
          size="small"
          value={days}
          onChange={(_, values) => update({
            ...draft, days: editing.length === 1 ? values.slice(-1) : values,
          })}
          sx={{ flexWrap: "wrap", "& button": { flex: 1, minWidth: 42 } }}
        >
          {weekdays.map(day => (
            <ToggleButton key={day} value={day} aria-label={day}>{day.slice(0, 3)}</ToggleButton>
          ))}
        </ToggleButtonGroup>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems="stretch">
          <TimeDropdown label="Start Time" value={startTime} onChange={time => update({ ...draft, startTime: time })} />
          <TimeDropdown label="End Time" value={endTime} onChange={time => update({ ...draft, endTime: time })} />
          {pending && <Button onClick={reset}>Cancel</Button>}
          <Button variant="contained" onClick={apply}>
            {editing.length ? "Apply Changes" : "Add Schedule"}
          </Button>
        </Stack>
        {editing.length > 1 && (
          <Typography variant="body2">
            Replace {editing.length} selected entries with one entry per chosen day ({days.length} total).
          </Typography>
        )}
        {error && <Alert severity="error">{error}</Alert>}
        {pending && <Typography variant="caption">Apply or cancel this time range before saving.</Typography>}
        <Divider />
        <Stack direction="row" alignItems="center" justifyContent="space-between">
          <Typography variant="subtitle1" fontWeight="bold">Scheduled classes ({schedules.length})</Typography>
          <Button disabled={pending || !selected.length} onClick={() => edit(selected)}>
            Edit Selected {selected.length > 0 && "(" + selected.length + ")"}
          </Button>
        </Stack>
        {schedules.map((row, index) => {
          const reason = slotError(row, schedules);
          const name = row.dayOfWeek + " " + timeLabel(row.startTime);
          return (
            <Box key={row.id ?? name + index}>
              <Stack direction="row" alignItems="center">
                <Checkbox
                  disabled={pending}
                  checked={selected.includes(index)}
                  inputProps={{ "aria-label": "Select " + name }}
                  onChange={(_, checked) => {
                    setError("");
                    setSelected(checked ? [...selected, index] : selected.filter(i => i !== index));
                  }}
                />
                <Box sx={{ flex: 1, display: "flex", flexDirection: { xs: "column", sm: "row" } }}>
                  <Typography sx={{ minWidth: 120 }}>{row.dayOfWeek}</Typography>
                  <Typography>{timeLabel(row.startTime)} &ndash; {timeLabel(row.endTime)}</Typography>
                </Box>
                <IconButton disabled={pending} aria-label={"Edit " + name} onClick={() => edit([index])}>
                  <Edit />
                </IconButton>
                <IconButton disabled={pending} aria-label={"Delete " + name} onClick={() => {
                  onSchedulesChange(schedules.filter((_, i) => i !== index));
                  reset();
                }}>
                  <Delete />
                </IconButton>
              </Stack>
              {reason && <Typography color="error" variant="body2">{reason}</Typography>}
            </Box>
          );
        })}
      </Stack>
    </Paper>
  );
}
