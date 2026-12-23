import { ApiError } from "#src/utils/ApiError";

export const getCurrentOrganizationYear = (date = new Date()) => {
  return Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
    }).format(date),
  );
};

export const validateHolidayQuery = (req, res, next) => {
  const query = req.query;
  const errors = [];

  // Reject unsupported query parameters.
  for (const key of Object.keys(query)) {
    if (key !== "year") {
      errors.push({
        field: key,
        message: "Unsupported query parameter.",
      });
    }
  }

  let year = getCurrentOrganizationYear();

  // Validate the year when explicitly provided.
  if (Object.hasOwn(query, "year")) {
    const value = query.year;

    if (
      typeof value !== "string" ||
      !/^[1-9][0-9]{3}$/.test(value) ||
      value.length !== 4
    ) {
      errors.push({
        field: "year",
        message: "Year must be a four-digit integer between 1000 and 9999.",
      });
    } else {
      year = Number(value);
    }
  }

  if (errors.length > 0) {
    throw new ApiError(400, "Validation failed.", errors);
  }

  req.validatedQuery = { year };

  return next();
};
