import mongoose from "mongoose";

const sessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    refreshTokenHash: {
      type: String,
      required: true,
      unique: true,
      select: false,
      match: [/^[a-f0-9]{64}$/, "Invalid refresh token hash."],
    },

    expiresAt: {
      type: Date,
      required: true,
    },

    revokedAt: {
      type: Date,
      default: null,
    },

    lastUsedAt: {
      type: Date,
      default: Date.now,
    },

    userAgent: {
      type: String,
      maxlength: 512,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "sessions",

    toJSON: {
      transform: (doc, ret) => {
        delete ret.refreshTokenHash;
        delete ret.__v;

        return ret;
      },
    },

    toObject: {
      transform: (doc, ret) => {
        delete ret.refreshTokenHash;
        delete ret.__v;

        return ret;
      },
    },
  },
);

/*
 * Automatically delete expired sessions.
 */

sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Session = mongoose.model("Session", sessionSchema);
