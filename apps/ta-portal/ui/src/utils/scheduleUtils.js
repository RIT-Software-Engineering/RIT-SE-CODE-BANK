import { convertTimeToUTCISO, formatTime } from "./applicationUtils";

export const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function clock(minutes) {
  return [Math.floor(minutes / 60), minutes % 60].map(n => String(n).padStart(2, "0")).join(":");
}

export const times = Array.from({ length: 288 }, (_, i) => clock(i * 5));
const labels = new Map(times.map(time => [time, formatTime(convertTimeToUTCISO(time))]));
export const timeLabel = time => labels.get(time) ?? "Choose time";

export function sortSchedule(rows) {
  return [...rows].sort((a, b) =>
    weekdays.indexOf(a.dayOfWeek) - weekdays.indexOf(b.dayOfWeek) ||
    a.startTime.localeCompare(b.startTime));
}

export function loadSchedule(rows = []) {
  let rounded = false;
  function nearest(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const seconds = date.getUTCHours() * 3600 + date.getUTCMinutes() * 60 + date.getUTCSeconds();
    const minutes = Math.round(seconds / 300) * 5;
    if (seconds !== minutes * 60) rounded = true;
    // A next-day midnight cannot be represented by a same-day time range.
    return minutes === 1440 ? "" : clock(minutes);
  }
  const slots = rows.map(row => ({
    ...row,
    dayOfWeek: weekdays.find(day => day.toLowerCase() === row.dayOfWeek?.trim().toLowerCase()) ?? row.dayOfWeek,
    startTime: nearest(row.startTime),
    endTime: nearest(row.endTime),
  }));
  return { slots: sortSchedule(slots), rounded };
}

export function slotError(slot, rows) {
  const { dayOfWeek, startTime, endTime } = slot;
  if (!weekdays.includes(dayOfWeek)) return "Choose a valid weekday.";
  if (!labels.has(startTime) || !labels.has(endTime)) return "Choose both times within the same day.";
  if (endTime <= startTime) return "End time must be after start time.";

  const conflict = rows.find(other => other !== slot && other.dayOfWeek === dayOfWeek &&
    other.startTime < other.endTime && startTime < other.endTime && endTime > other.startTime);
  if (!conflict) return "";
  if (startTime === conflict.startTime && endTime === conflict.endTime) return "This time range already exists.";
  return "Overlaps " + timeLabel(conflict.startTime) + " to " + timeLabel(conflict.endTime) + ".";
}

export function validateSchedule(rows) {
  if (!rows?.length) return "Add at least one class time slot.";
  for (const slot of rows) {
    const error = slotError(slot, rows);
    if (error) return slot.dayOfWeek + ": " + error;
  }
  return true;
}
