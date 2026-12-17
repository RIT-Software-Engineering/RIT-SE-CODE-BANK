export function isMadeOffer(application) {
  return ["HIRED", "ACCEPTED_OFFER", "PENDING_OFFER"].includes(application.jobApplicationStatus);
}

export function getMadeOffers(positions = []) {
  return positions.reduce((total, position) =>
    total + position.jobPositionApplicationHistory.filter(isMadeOffer).length, 0);
}

export function remainingOffers(position) {
  if (position.jobPositionStatus !== "OPEN") return 0;
  // Extra offers on one class cannot fill vacancies in another.
  return Math.max(0, position.maxTAs - getMadeOffers([position]));
}

export function getOffersToMake(positions = []) {
  return positions.reduce((total, position) => total + remainingOffers(position), 0);
}
