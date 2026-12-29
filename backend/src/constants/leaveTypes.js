export const LEAVE_TYPES = Object.freeze({
  CASUAL: "CASUAL",
  SICK: "SICK",
  EARNED: "EARNED",
  UNPAID: "UNPAID",
});

export const PAID_LEAVE_TYPES = Object.freeze(
  Object.values(LEAVE_TYPES).filter((type) => type !== LEAVE_TYPES.UNPAID),
);
