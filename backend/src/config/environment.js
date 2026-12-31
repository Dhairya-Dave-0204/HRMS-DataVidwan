import { clockOutEnforcement, rolloutDate } from "#src/config/workReport";
import dotenv from "dotenv";

dotenv.config();

export const env = {
  DWR_REQUIRE_ON_CLOCK_OUT: clockOutEnforcement(
    process.env.DWR_REQUIRE_ON_CLOCK_OUT,
  ),
  DWR_ROLLOUT_DATE: rolloutDate(process.env.DWR_ROLLOUT_DATE),
  PORT: process.env.PORT || 3000,
  NODE_ENV: process.env.NODE_ENV || "development",

  MONGO_URI: process.env.MONGODB_URI,
  CLIENT_URL: process.env.CLIENT_URL || "http://localhost:5173",

  JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET,
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET,
  JWT_ACCESS_EXPIRES_IN: process.env.JWT_ACCESS_EXPIRES_IN,
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN,

  // For inital employee seeding into db
  SEED: {
    EMPLOYEE_EMAIL: process.env.SEED_EMPLOYEE_EMAIL,
    EMPLOYEE_PASSWORD: process.env.SEED_EMPLOYEE_PASSWORD,
    EMPLOYEE_CODE: process.env.SEED_EMPLOYEE_CODE,
    EMPLOYEE_FIRST_NAME: process.env.SEED_EMPLOYEE_FIRST_NAME,
    EMPLOYEE_LAST_NAME: process.env.SEED_EMPLOYEE_LAST_NAME,
  },

  AUTH: {
    JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET,
    JWT_ISSUER: process.env.JWT_ISSUER || "hrms-datavidwan",
    JWT_AUDIENCE: process.env.JWT_AUDIENCE || "hrms-datavidwan-client",
    ACCESS_TOKEN_EXPIRY_SECONDS: Number(
      process.env.ACCESS_TOKEN_EXPIRY_SECONDS ?? 900,
    ),
    SESSION_EXPIRY_SECONDS: Number(
      process.env.SESSION_EXPIRY_SECONDS ?? 432000,
    ),
    COOKIE_NAME: process.env.AUTH_COOKIE_NAME || "hrms_refresh_token",
    COOKIE_SAME_SITE: process.env.AUTH_COOKIE_SAME_SITE || "lax",
  },
};

if (!env.MONGO_URI) {
  throw new Error("MONGO_URI is missing in environment variables");
}
