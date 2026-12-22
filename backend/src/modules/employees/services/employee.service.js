import { Employee } from "#src/modules/employees/models/employee.model";

import { ApiError } from "#src/utils/ApiError";

const PROFILE_FIELDS = [
  "_id",
  "employeeCode",
  "firstName",
  "lastName",
  "designation",
  "dateOfBirth",
  "phoneNumber",
  "emergencyContact",
  "bio",
  "address",
].join(" ");

/*
 * Construct a safe and consistent profile response.
 */

const serializeProfile = (employee, auth) => ({
  id: employee._id.toString(),

  employeeCode: employee.employeeCode,

  firstName: employee.firstName,
  lastName: employee.lastName,

  email: auth.email,
  roles: auth.roles,

  designation: employee.designation ?? null,

  dateOfBirth: employee.dateOfBirth
    ? employee.dateOfBirth.toISOString().slice(0, 10)
    : null,

  phoneNumber: employee.phoneNumber ?? null,

  emergencyContact: employee.emergencyContact
    ? {
        name: employee.emergencyContact.name,
        relationship: employee.emergencyContact.relationship,
        phoneNumber: employee.emergencyContact.phoneNumber,
      }
    : null,

  bio: employee.bio ?? null,

  address: employee.address ?? null,
});

/*
 * Retrieve the authenticated employee's profile.
 */

export const getEmployeeProfile = async (auth) => {
  const employee = await Employee.findOne({
    userId: auth.userId,
  })
    .select(PROFILE_FIELDS)
    .lean();

  if (!employee) {
    throw new ApiError(404, "Employee profile not found.");
  }

  return serializeProfile(employee, auth);
};

/*
 * Update the authenticated employee's profile.
 */

export const updateEmployeeProfile = async (auth, updates) => {
  const employee = await Employee.findOneAndUpdate(
    {
      userId: auth.userId,
    },
    {
      $set: updates,
    },
    {
      returnDocument: "after",
      runValidators: true,
    },
  )
    .select(PROFILE_FIELDS)
    .lean();

  if (!employee) {
    throw new ApiError(404, "Employee profile not found.");
  }

  return serializeProfile(employee, auth);
};
