import mongoose from "mongoose";
import { env } from "#src/config/environment";
import dns from "node:dns";

// Temporary DNS workaround for local development
dns.setServers(["8.8.8.8", "8.8.4.4"]);

export const connectDB = async () => {
  try {
    await mongoose.connect(env.MONGO_URI);

    console.log("MongoDB connected successfully");
  } catch (error) {
    console.error("MongoDB connection failed:", error.message);
    throw error;
  }
};
