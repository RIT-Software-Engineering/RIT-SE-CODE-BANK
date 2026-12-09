const { createHmac, timingSafeEqual } = require("node:crypto");
const { DateTime } = require("luxon");

const ZONE = "America/New_York";
const LINK_TTL_SECONDS = 30 * 24 * 60 * 60;

const WEEKDAYS = [
  "monday", "tuesday", "wednesday", "thursday",
  "friday", "saturday", "sunday",
];

function signatureFor(applicationId, expires) {
  const secret = process.env.TA_PORTAL_CALENDAR_SECRET;

  if (!/^[a-f0-9]{64}$/i.test(secret || "")) {
    throw new Error("TA_PORTAL_CALENDAR_SECRET must contain 64 hex characters.");
  }

  return createHmac("sha256", Buffer.from(secret, "hex"))
    .update(`ta-portal:class-calendar:v1:${applicationId}:${expires}`)
    .digest();
}

function buildClassCalendarLink(applicationId) {
  const base = process.env.TA_PORTAL_PUBLIC_API_BASE_URL;
  if (!base) throw new Error("TA_PORTAL_PUBLIC_API_BASE_URL is missing.");

  const url = new URL(
    `${base.replace(/\/+$/, "")}/db/applications/${applicationId}/calendar.ics`
  );
  if (url.protocol !== "https:") {
    throw new Error("TA_PORTAL_PUBLIC_API_BASE_URL must use HTTPS.");
  }

  const expires = String(Math.floor(Date.now() / 1000) + LINK_TTL_SECONDS);
  url.searchParams.set("expires", expires);
  url.searchParams.set("sig", signatureFor(applicationId, expires).toString("hex"));
  return url.toString();
}

function validClassCalendarLink(applicationId, expires, sig) {
  if (
    typeof expires !== "string" ||
    !/^\d{1,12}$/.test(expires) ||
    typeof sig !== "string" ||
    !/^[a-f0-9]{64}$/.test(sig)
  ) {
    return false;
  }

  if (Number(expires) <= Math.floor(Date.now() / 1000)) return false;

  return timingSafeEqual(
    signatureFor(applicationId, expires),
    Buffer.from(sig, "hex")
  );
}

async function buildClassCalendar(position) {
  const { default: ical } = await import("ical-generator");
  const { getVtimezoneComponent } = await import("@touch4it/ical-timezones");

  // Use the stored calendar date without shifting midnight to the previous day.
  const classDate = (date) =>
    DateTime.fromISO(date.toISOString().slice(0, 10), { zone: ZONE });

  const firstDate = classDate(position.startDate);
  const lastDate = classDate(position.endDate);

  if (lastDate < firstDate || position.jobSchedules.length === 0) return null;

  const title = `${position.courseCode}-${position.sectionNumber} — ${position.course.name} (TA)`;
  const calendar = ical({ name: title });
  calendar.timezone({ name: ZONE, generator: getVtimezoneComponent });

  let meetingSeries = 0;

  for (const slot of position.jobSchedules) {
    const weekday = WEEKDAYS.indexOf(slot.dayOfWeek.trim().toLowerCase()) + 1;
    if (weekday === 0) {
      throw new Error(`Unrecognized weekday for schedule ${slot.id}.`);
    }

    // Example: if the position starts Wednesday, its Monday series starts
    // the following Monday.
    const offset = (weekday - firstDate.weekday + 7) % 7;
    const firstMeeting = firstDate.plus({ days: offset });
    if (firstMeeting > lastDate) continue;

    // Prisma exposes MySQL TIME values as Date objects. Read only the clock.
    const atClassTime = (time) => firstMeeting.set({
      hour: time.getUTCHours(),
      minute: time.getUTCMinutes(),
      second: time.getUTCSeconds(),
      millisecond: 0,
    });

    const start = atClassTime(slot.startTime);
    const end = atClassTime(slot.endTime);

    if (end <= start) {
      throw new Error(`Invalid time range for schedule ${slot.id}.`);
    }

    const daysRemaining = lastDate.diff(firstMeeting, "days").days;
    const occurrences = 1 + Math.floor(daysRemaining / 7);

    calendar.createEvent({
      id: `ta-portal-schedule-${slot.id}@ta-portal`,
      summary: title,
      timezone: ZONE,
      start,
      end,
      repeating: { freq: "WEEKLY", count: occurrences },
    });

    meetingSeries++;
  }

  return meetingSeries > 0 ? calendar.toString() : null;
}

module.exports = {
  buildClassCalendarLink,
  validClassCalendarLink,
  buildClassCalendar,
};