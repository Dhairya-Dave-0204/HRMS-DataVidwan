import mongoose from "mongoose";

import { PERMISSION_VALUES } from "#src/constants/permissions";

const roleSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      minlength: 2,
      maxlength: 50,
      match: /^[A-Z][A-Z0-9_]*$/,
    },

    displayName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },

    permissions: {
      type: [
        {
          type: String,
          enum: PERMISSION_VALUES,
        },
      ],

      required: true,
      default: [],

      validate: {
        validator: (permissions) => {
          return new Set(permissions).size === permissions.length;
        },
        message: "Role permissions must not contain duplicates.",
      },
    },

    isSystemRole: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    collection: "roles",
  },
);

export const Role = mongoose.model("Role", roleSchema);
