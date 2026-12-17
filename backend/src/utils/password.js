import bcrypt from "bcrypt";

const SALT_ROUNDS = 12;
const MAX_PASSWORD_BYTES = 72;

export const hashPassword = async (password) => {
  if (typeof password !== "string" || password.length === 0) {
    throw new TypeError("Password must be a non-empty string.");
  }

  if (Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
    throw new RangeError("Password exceeds the bcrypt byte limit.");
  }

  return bcrypt.hash(password, SALT_ROUNDS);
};

export const verifyPassword = async (password, passwordHash) => {
  if (
    typeof password !== "string" ||
    typeof passwordHash !== "string" ||
    password.length === 0 ||
    Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES
  ) {
    return false;
  }

  return bcrypt.compare(password, passwordHash);
};
