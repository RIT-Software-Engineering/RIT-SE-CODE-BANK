const { prisma } = require('../database/prisma');

const statusEvents = {
  APPLIED: 'APPLICATION_SUBMITTED',
  INTERVIEW: 'APPLICATION_INTERVIEW',
  ONHOLD: 'APPLICATION_ON_HOLD',
  REJECTED: 'APPLICATION_REJECTED',
  PENDING_OFFER: 'OFFER_EXTENDED',
  ACCEPTED_OFFER: 'OFFER_ACCEPTED',
  DECLINED_OFFER: 'OFFER_DECLINED',
  HIRED: 'APPLICATION_HIRED',
  INACTIVE: 'APPLICATION_INACTIVE',
};

function supportedEvents({ role, employer }) {
  const common = [...Object.values(statusEvents), 'POSITION_EDITED'];
  if (role === 'EMPLOYER' || (role === 'ADMIN' && employer?._count.jobPositions > 0)) {
    return [...common, 'POSITION_APPROVED', 'POSITION_EMPLOYER_ASSIGNED', 'POSITION_EMPLOYER_REMOVED'];
  }
  if (role === 'ADMIN') return ['OFFER_ACCEPTED', 'APPLICATION_HIRED'];
  return ['CANDIDATE', 'EMPLOYEE'].includes(role) ? common : [];
}

async function getUserNotificationEventPreferences(user) {
  const rows = await prisma.notificationEventPreference.findMany({
    where: { username: user.username },
  });
  const values = new Map(rows.map(row => [row.event, row.enabled]));
  return Object.fromEntries(supportedEvents(user).map(event => [event, values.get(event) ?? true]));
}

async function upsertUserNotificationEventPreferences(user, patch) {
  const { username } = user;
  await prisma.$transaction(Object.entries(patch).map(([event, enabled]) =>
    prisma.notificationEventPreference.upsert({
      where: { username_event: { username, event } },
      create: { username, event, enabled },
      update: { enabled },
    })
  ));
  return getUserNotificationEventPreferences(user);
}

// Resolve legacy email-only recipients against the portal before dispatch.
async function resolveRecipient(userId, email, event) {
  const user = await prisma.user.findUnique({
    where: userId ? { username: userId } : { email },
    select: {
      username: true, email: true,
      notificationEventPreferences: { where: { event }, select: { enabled: true } },
    },
  });
  if (!user || user.notificationEventPreferences[0]?.enabled === false) return null;
  return user;
}

function eventForTemplate(event, context) {
  const key = String(event).trim().toUpperCase();
  if (key === 'ADMIN_HIRE_NOTIFICATION') return 'OFFER_ACCEPTED';
  if (key === 'APPLICATION_STATUS_CHANGED') {
    const status = String(context?.status?.new).trim().toUpperCase();
    if (!Object.hasOwn(statusEvents, status)) throw new Error('Unknown application status');
    return statusEvents[status];
  }
  if ([...Object.values(statusEvents), 'POSITION_EDITED', 'POSITION_APPROVED', 'POSITION_EMPLOYER_ASSIGNED', 'POSITION_EMPLOYER_REMOVED'].includes(key)) return key;
  return null;
}

module.exports = {
  supportedEvents, getUserNotificationEventPreferences,
  upsertUserNotificationEventPreferences, resolveRecipient, eventForTemplate,
};
