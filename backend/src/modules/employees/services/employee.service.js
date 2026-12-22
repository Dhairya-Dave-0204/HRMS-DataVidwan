import { Employee } from "#src/modules/employees/models/employee.model";

import { ApiError } from "#src/utils/ApiError";

import { User } from "#src/modules/users/models/user.model";
import { Role } from "#src/modules/roles/models/role.model";
import { ACCOUNT_STATUS } from "#src/constants/accountStatus";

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

/*
 * Employee directory aggregation helpers.
 */

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/*
 * Join the linked active User account.
 */

const getActiveUserStages = ({ includeEmail = false } = {}) => [
  {
    $lookup: {
      from: User.collection.name,
      localField: "userId",
      foreignField: "_id",
      pipeline: [
        {
          $match: {
            status: ACCOUNT_STATUS.ACTIVE,
          },
        },
        {
          $project: {
            _id: 0,
            roles: 1,
            ...(includeEmail ? { email: 1 } : {}),
          },
        },
      ],
      as: "account",
    },
  },
  {
    $unwind: "$account",
  },
];

/*
 * Retrieve assigned role names.
 */

const getRoleLookupStage = () => ({
  $lookup: {
    from: Role.collection.name,
    localField: "account.roles",
    foreignField: "_id",
    pipeline: [
      {
        $project: {
          _id: 0,
          name: 1,
        },
      },
      {
        $sort: {
          name: 1,
        },
      },
    ],
    as: "assignedRoles",
  },
});

/*
 * Construct the employee's combined name.
 */

const getFullNameStage = () => ({
  $set: {
    name: {
      $trim: {
        input: {
          $concat: [
            { $ifNull: ["$firstName", ""] },
            " ",
            { $ifNull: ["$lastName", ""] },
          ],
        },
      },
    },
  },
});

/*
 * Serialize permitted directory fields.
 */

const serializeDirectoryEmployee = (
  employee,
  { includeDetails = false } = {},
) => ({
  id: employee._id.toString(),

  firstName: employee.firstName,
  lastName: employee.lastName,
  name: employee.name,

  designation: employee.designation ?? null,

  roles: employee.roles ?? [],

  ...(includeDetails
    ? {
        email: employee.email ?? null,
        bio: employee.bio ?? null,
      }
    : {}),
});

/*
 * Retrieve the paginated Employee directory.
 */

export const getEmployeeDirectory = async ({ search, page, limit }) => {
  const skip = (page - 1) * limit;

  const pipeline = [
    {
      $project: {
        _id: 1,
        userId: 1,
        firstName: 1,
        lastName: 1,
        designation: 1,
      },
    },

    getFullNameStage(),
  ];

  /*
   * Apply name-based search only when provided.
   */

  if (search) {
    const searchRegex = new RegExp(escapeRegex(search), "i");

    pipeline.push({
      $match: {
        $or: [
          { firstName: searchRegex },
          { lastName: searchRegex },
          { name: searchRegex },
        ],
      },
    });
  }

  /*
   * Only employees with active accounts are visible.
   */

  pipeline.push(...getActiveUserStages());

  /*
   * Retrieve paginated records and the total count
   * using the same filtered dataset.
   */

  pipeline.push({
    $facet: {
      employees: [
        {
          $sort: {
            firstName: 1,
            lastName: 1,
            _id: 1,
          },
        },
        {
          $skip: skip,
        },
        {
          $limit: limit,
        },

        getRoleLookupStage(),

        {
          $project: {
            _id: 1,
            firstName: 1,
            lastName: 1,
            name: 1,
            designation: 1,
            roles: "$assignedRoles.name",
          },
        },
      ],

      metadata: [
        {
          $count: "totalEmployees",
        },
      ],
    },
  });

  const [result] = await Employee.aggregate(pipeline).collation({
    locale: "en",
    strength: 2,
  });

  const employees = result?.employees ?? [];

  const totalEmployees = result?.metadata?.[0]?.totalEmployees ?? 0;

  return {
    employees: employees.map((employee) =>
      serializeDirectoryEmployee(employee),
    ),

    pagination: {
      page,
      limit,
      totalEmployees,
      totalPages: Math.ceil(totalEmployees / limit),
    },
  };
};

/*
 * Retrieve one employee's directory details.
 */

export const getDirectoryEmployeeById = async (id) => {
  const pipeline = [
    {
      $match: {
        _id: id,
      },
    },

    {
      $project: {
        _id: 1,
        userId: 1,
        firstName: 1,
        lastName: 1,
        designation: 1,
        bio: 1,
      },
    },

    getFullNameStage(),

    ...getActiveUserStages({
      includeEmail: true,
    }),

    getRoleLookupStage(),

    {
      $project: {
        _id: 1,
        firstName: 1,
        lastName: 1,
        name: 1,
        designation: 1,
        email: "$account.email",
        roles: "$assignedRoles.name",
        bio: 1,
      },
    },
  ];

  const [employee] = await Employee.aggregate(pipeline);

  if (!employee) {
    throw new ApiError(404, "Employee not found.");
  }

  return serializeDirectoryEmployee(employee, {
    includeDetails: true,
  });
};
