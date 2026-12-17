import { ApiError } from "#src/utils/ApiError";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const validateLogin = (req, res, next) => {
  if (!req.is("application/json")) {
    throw new ApiError(415, "Content-Type must be application/json.");
  }

  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
    throw new ApiError(400, "Invalid request body.");
  }

  const { email, password } = req.body;

  const errors = [];

  /*
   * Email validation.
   */

  let normalizedEmail;

  if (typeof email !== "string" || !email.trim()) {
    errors.push({
      field: "email",
      message: "Email is required.",
    });
  } else {
    normalizedEmail = email.trim().toLowerCase();

    if (normalizedEmail.length > 254 || !EMAIL_REGEX.test(normalizedEmail)) {
      errors.push({
        field: "email",
        message: "Please provide a valid email address.",
      });
    }
  }

  /*
   * Password validation.
   */

  if (typeof password !== "string" || password.length === 0) {
    errors.push({
      field: "password",
      message: "Password is required.",
    });
  } else if (Buffer.byteLength(password, "utf8") > 72) {
    errors.push({
      field: "password",
      message: "Password exceeds the maximum allowed length.",
    });
  }

  /*
   * Return all validation errors together.
   */

  if (errors.length > 0) {
    throw new ApiError(400, "Login validation failed.", errors);
  }

  /*
   * Forward only validated fields.
   */

  req.validatedBody = {
    email: normalizedEmail,
    password,
  };

  next();
};
