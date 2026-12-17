const { prisma } = require('../database/prisma');
const { dispatchNotification } = require('./notifications');

const fields = {
  location: 'location',
  locationType: 'meeting format',
  startDate: 'start date',
  endDate: 'end date',
  maxTAs: 'number of TAs',
  graduateStatusRequirement: 'graduate status requirement',
  gradeRequirement: 'grade requirement',
  courseTakenRequirement: 'course prerequisite',
};

function scheduleKey(slots) {
  // JobSchedule rows are replaced on every edit. Only the stored TIME matters.
  const time = value => value.toISOString().slice(11, 19);
  return JSON.stringify(slots.map(slot => [
    slot.dayOfWeek.trim().toLowerCase(), time(slot.startTime), time(slot.endTime),
  ]).sort());
}

function positionChanges(before, after) {
  const normalize = value => value instanceof Date ? value.toISOString().slice(0, 10) :
    typeof value === 'string' ? value.trim() : value;
  const changes = Object.keys(fields)
    .filter(key => normalize(before[key]) !== normalize(after[key]))
    .map(key => fields[key]);
  if (scheduleKey(before.jobSchedules) !== scheduleKey(after.jobSchedules)) changes.push('schedule');
  return changes;
}

async function previousPosition(tx, jobId) {
  // Serialize competing edits so both requests cannot report the same transition.
  await tx.$queryRaw`SELECT id FROM JobPosition WHERE id = ${jobId} FOR UPDATE`;
  return tx.jobPosition.findUniqueOrThrow({
    where: { id: jobId }, include: { jobSchedules: true },
  });
}

async function notifyPositionChanges(before, position) {
  try {
    const changes = positionChanges(before, position);
    const approved = before.jobPositionStatus === 'PENDING_APPROVAL' &&
      position.jobPositionStatus === 'OPEN';
    const reassigned = before.username !== position.username;
    if (!changes.length && !approved && !reassigned) return;

    const usernames = new Set();
    if (position.username) usernames.add(position.username);
    if (reassigned && before.username) usernames.add(before.username);
    if (changes.length) {
      const applications = await prisma.jobPositionApplicationHistory.findMany({
        where: {
          jobPositionId: position.id,
          jobApplicationStatus: { in: ['APPLIED', 'INTERVIEW', 'ONHOLD', 'PENDING_OFFER', 'ACCEPTED_OFFER', 'HIRED'] },
        },
        select: { username: true },
      });
      applications.forEach(row => usernames.add(row.username));
    }
    const users = await prisma.user.findMany({
      where: { username: { in: [...usernames] } },
      select: {
        username: true, email: true,
        notificationEventPreferences: {
          where: { enabled: false },
          select: { event: true },
        },
      },
    });
    const title = position.courseCode + ' section ' + position.sectionNumber + ' (' + position.semesterCode + ')';
    await Promise.all(users.map(async user => {
      const disabled = user.notificationEventPreferences.map(row => row.event);
      if (reassigned && [before.username, position.username].includes(user.username)) {
        const assigned = user.username === position.username;
        const event = assigned ? 'POSITION_EMPLOYER_ASSIGNED' : 'POSITION_EMPLOYER_REMOVED';
        if (!disabled.includes(event)) {
          const action = assigned ? 'assigned to' : 'removed from';
          try {
            await dispatchNotification(user.username, {
              subject: (assigned ? 'Position assigned: ' : 'Position unassigned: ') + title,
              userEmail: user.email,
              message: 'You have been ' + action + ' ' + title + ' in TA-Portal.',
            });
          } catch (error) {
            console.error('Assignment notification failed:', error.message);
          }
        }
        if (!assigned) return;
      }
      const edited = changes.length && !disabled.includes('POSITION_EDITED');
      const approval = approved && user.username === position.username && !disabled.includes('POSITION_APPROVED');
      if (!edited && !approval) return;
      const action = edited && approval ? 'updated and approved' : edited ? 'updated' : 'approved';
      const subject = 'Position ' + action + ': ' + title;
      const details = edited ? 'Changed details: ' + changes.join(', ') + '. ' : '';
      try {
        await dispatchNotification(user.username, {
          subject, userEmail: user.email,
          message: details + 'Visit TA-Portal to review the position.',
        });
      } catch (error) {
        console.error('Position notification failed:', error.message);
      }
    }));
  } catch (error) {
    // The position and comment already committed. Never report a failed edit here.
    console.error('Could not prepare position notifications:', error.message);
  }
}

module.exports = { previousPosition, notifyPositionChanges };
