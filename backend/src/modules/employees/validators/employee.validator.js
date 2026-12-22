import { ApiError } from "#src/utils/ApiError";

const PHONE_REGEX = /^\+?[0-9]{10,15}$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const EDITABLE_FIELDS = new Set([
  "firstName",
  "lastName",
  "dateOfBirth",
  "phoneNumber",
  "emergencyContact",
  "bio",
  "address",
]);

const EMERGENCY_CONTACT_FIELDS = new Set([
  "name",
  "relationship",
  "phoneNumber",
]);

const isObject = (value) =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.getPrototypeOf(value) === Object.prototype;

/*
 * Validate and normalize text fields.
 */

const validateText = (
  value,
  field,
  maxLength,
  errors,
  { required = false } = {},
) => {
  if (value === null && !required) {
    return null;
  }

  if (typeof value !== "string") {
    errors.push({
      field,
      message: "Must be a string.",
    });

    return undefined;
  }

  const normalized = value.trim();

  if (!normalized) {
    if (required) {
      errors.push({
        field,
        message: "This field is required.",
      });

      return undefined;
    }

    return null;
  }

  if (normalized.length > maxLength) {
    errors.push({
      field,
      message: `Must not exceed ${maxLength} characters.`,
    });

    return undefined;
  }

  return normalized;
};

/*
 * Validate phone numbers.
 */

const validatePhoneNumber = (value, field, errors) => {
  if (typeof value !== "string") {
    errors.push({
      field,
      message: "Phone number is required.",
    });

    return undefined;
  }

  const normalized = value.trim();

  if (!PHONE_REGEX.test(normalized)) {
    errors.push({
      field,
      message:
        "Phone number must contain 10 to 15 digits with an optional leading +.",
    });

    return undefined;
  }

  return normalized;
};

/*
 * Validate a calendar date and normalize it to UTC midnight.
 */

const validateDateOfBirth = (value, errors) => {
  const field = "dateOfBirth";

  if (typeof value !== "string" || !DATE_REGEX.test(value)) {
    errors.push({
      field,
      message: "Date of birth must use YYYY-MM-DD format.",
    });

    return undefined;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  if (
    value.startsWith("0000-") ||
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    errors.push({
      field,
      message: "Please provide a valid calendar date.",
    });

    return undefined;
  }

  if (date.getTime() > Date.now()) {
    errors.push({
      field,
      message: "Date of birth cannot be in the future.",
    });

    return undefined;
  }

  return date;
};

/*
 * Validate the complete emergency contact object.
 */

const validateEmergencyContact = (value, errors) => {
  if (value === null) {
    return null;
  }

  if (!isObject(value)) {
    errors.push({
      field: "emergencyContact",
      message: "Emergency contact must be an object or null.",
    });

    return undefined;
  }

  for (const field of Object.keys(value)) {
    if (!EMERGENCY_CONTACT_FIELDS.has(field)) {
      errors.push({
        field: `emergencyContact.${field}`,
        message: "This field is not allowed.",
      });
    }
  }

  const name = validateText(value.name, "emergencyContact.name", 100, errors, {
    required: true,
  });

  const relationship = validateText(
    value.relationship,
    "emergencyContact.relationship",
    50,
    errors,
    { required: true },
  );

  const phoneNumber = validatePhoneNumber(
    value.phoneNumber,
    "emergencyContact.phoneNumber",
    errors,
  );

  return {
    name,
    relationship,
    phoneNumber,
  };
};

/*
 * Validate own-profile update requests.
 */

export const validateProfileUpdate = (req, res, next) => {
  if (!req.is("application/json")) {
    throw new ApiError(415, "Content-Type must be application/json.");
  }

  if (!isObject(req.body)) {
    throw new ApiError(400, "Invalid request body.");
  }

  const fields = Object.keys(req.body);

  if (fields.length === 0) {
    throw new ApiError(400, "At least one profile field must be provided.");
  }

  const errors = [];
  const validatedBody = {};

  for (const field of fields) {
    if (!EDITABLE_FIELDS.has(field)) {
      errors.push({
        field,
        message: "This field cannot be updated.",
      });

      continue;
    }

    const value = req.body[field];

    switch (field) {
      case "firstName":
      case "lastName":
        validatedBody[field] = validateText(value, field, 100, errors, {
          required: true,
        });
        break;

      case "dateOfBirth":
        validatedBody[field] = validateDateOfBirth(value, errors);
        break;

      case "phoneNumber":
        validatedBody[field] = validatePhoneNumber(value, field, errors);
        break;

      case "emergencyContact":
        validatedBody[field] = validateEmergencyContact(value, errors);
        break;

      case "bio":
      case "address":
        validatedBody[field] = validateText(value, field, 500, errors);
        break;
    }
  }

  if (errors.length > 0) {
    throw new ApiError(400, "Profile validation failed.", errors);
  }

  req.validatedBody = validatedBody;

  return next();
};
