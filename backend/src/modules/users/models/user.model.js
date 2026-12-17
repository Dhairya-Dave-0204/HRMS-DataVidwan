import mongoose from "mongoose";

import {
  ACCOUNT_STATUS,
  ACCOUNT_STATUS_VALUES,
} from "#src/constants/accountStatus";

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: [
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        "Please provide a valid email address.",
      ],
    },

    passwordHash: {
      type: String,
      required: true,
      select: false,
      match: [
        /^\$2[ab]\$\d{2}\$[./A-Za-z0-9]{53}$/,
        "Invalid bcrypt password hash.",
      ],
    },

    roles: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Role",
          required: true,
        },
      ],

      required: true,

      validate: {
        validator: (roles) => {
          if (!Array.isArray(roles) || roles.length === 0) {
            return false;
          }

          const roleIds = roles.map((role) => role.toString());

          return new Set(roleIds).size === roleIds.length;
        },

        message: "At least one unique role must be assigned.",
      },
    },

    status: {
      type: String,
      enum: ACCOUNT_STATUS_VALUES,
      default: ACCOUNT_STATUS.ACTIVE,
      required: true,
    },

    lastLoginAt: {
      type: Date,
      default: null,
    },

    passwordChangedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "users",

    toJSON: {
      transform: (doc, ret) => {
        delete ret.passwordHash;
        delete ret.__v;

        return ret;
      },
    },

    toObject: {
      transform: (doc, ret) => {
        delete ret.passwordHash;
        delete ret.__v;

        return ret;
      },
    },
  },
);

export const User = mongoose.model("User", userSchema);
