import mongoose from "mongoose";
import dns from "node:dns";
import { setTimeout as delay } from "node:timers/promises";

import { env } from "#src/config/environment";

const MAX_ATTEMPTS = 5;
const INITIAL_RETRY_DELAY = 2000;
const MAX_RETRY_DELAY = 15000;

// Temporary DNS workaround for local development
if (env.NODE_ENV === "development") {
  dns.setServers(["8.8.8.8", "8.8.4.4"]);
}

// Disable Mongoose query buffering
mongoose.set("bufferCommands", false);

/*
 * ===============================================
 * Database Connection Events
 * ===============================================
 */

mongoose.connection.on("connected", () => {
  console.log("[Database] MongoDB connected successfully.");
});

mongoose.connection.on("disconnected", () => {
  console.warn("[Database] MongoDB disconnected.");
});

mongoose.connection.on("reconnected", () => {
  console.log("[Database] MongoDB reconnected successfully.");
});

mongoose.connection.on("error", (error) => {
  console.error("[Database] Connection error:", error.message);
});

/*
 * ===============================================
 * Database Connection
 * ===============================================
 */

export const connectDB = async ({ signal } = {}) => {
  if (mongoose.connection.readyState === 1) {
    return;
  }

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    signal?.throwIfAborted();

    try {
      console.log(
        `[Database] Connecting to MongoDB (${attempt}/${MAX_ATTEMPTS})...`,
      );

      await mongoose.connect(env.MONGO_URI, {
        serverSelectionTimeoutMS: 10000,
        connectTimeoutMS: 10000,
        maxPoolSize: 10,
        minPoolSize: 0,
        maxIdleTimeMS: 60000,
      });

      signal?.throwIfAborted();

      return;
    } catch (error) {
      signal?.throwIfAborted();

      console.error(
        `[Database] Connection attempt ${attempt}/${MAX_ATTEMPTS} failed:`,
        error.message,
      );

      // Do not retry known configuration or authentication errors
      if (
        error.name === "MongoParseError" ||
        error.name === "MongoInvalidArgumentError" ||
        error.code === 18 ||
        error.codeName === "AuthenticationFailed"
      ) {
        throw error;
      }

      if (attempt === MAX_ATTEMPTS) {
        throw new Error("Maximum database connection attempts reached.", {
          cause: error,
        });
      }

      const retryDelay = Math.min(
        INITIAL_RETRY_DELAY * 2 ** (attempt - 1),
        MAX_RETRY_DELAY,
      );

      console.log(`[Database] Retrying in ${retryDelay / 1000} seconds...`);

      await delay(retryDelay, undefined, { signal });
    }
  }
};

/*
 * ===============================================
 * Database Disconnection
 * ===============================================
 */

export const disconnectDB = async () => {
  await mongoose.disconnect();

  console.log("[Database] Connection pool closed.");
};

/*
 * ===============================================
 * Database Connection Status
 * ===============================================
 */

export const isDBConnected = () => {
  return mongoose.connection.readyState === 1;
};
