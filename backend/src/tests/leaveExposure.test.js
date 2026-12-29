import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { Employee } from "#src/modules/employees/models/employee.model";
import { Role } from "#src/modules/roles/models/role.model";
import { User } from "#src/modules/users/models/user.model";
import { Session } from "#src/modules/auth/models/session.model";
import { validateProfileUpdate } from "#src/modules/employees/validators/employee.validator";
import {
  getEmployeeProfile, updateEmployeeProfile, getEmployeeDirectory, getDirectoryEmployeeById,
} from "#src/modules/employees/services/employee.service";
import { SYSTEM_ROLE_DEFINITIONS } from "#src/constants/roles";

const userId = new mongoose.Types.ObjectId();
const employee = {
  _id: new mongoose.Types.ObjectId(), userId, firstName: "Test", lastName: "Employee",
  employeeCode: "TEST", leaveStartDate: new Date("2026-01-01"), leaveCoordinationVersion: 12,
};
const privateFields = ["leaveStartDate", "leaveCoordinationVersion"];

function checkPublic(row) {
  assert.equal(row.firstName, employee.firstName);
  for (const key of privateFields) assert.ok(!Object.hasOwn(row, key));
}

test("profile input rejects both internal employee fields", () => {
  for (const field of privateFields) {
    assert.throws(() => validateProfileUpdate({
      is: () => true, body: { [field]: employee[field] },
    }, {}, () => {}), (error) => error.errors.some((item) => item.field === field));
  }
});

test("mocked profile and directory reads and profile updates omit leave fields", async (t) => {
  const lookup = () => ({ select: () => ({ lean: async () => employee }) });
  t.mock.method(Employee, "findOne", lookup);
  t.mock.method(Employee, "findOneAndUpdate", lookup);
  checkPublic(await getEmployeeProfile({ userId }));
  checkPublic(await updateEmployeeProfile({ userId }, { bio: "Example" }));
  t.mock.method(Employee, "aggregate", () => ({ collation: async () =>
    [{ employees: [employee], metadata: [{ totalEmployees: 1 }] }] }));
  const list = await getEmployeeDirectory({ search: "", page: 1, limit: 20 });
  checkPublic(list.employees[0]);
  t.mock.method(Employee, "aggregate", async () => [employee]);
  checkPublic(await getDirectoryEmployeeById(employee._id));
});

test("mocked login and current-user serializers omit leave fields", async (t) => {
  process.env.NODE_ENV = "test";
  process.env.JWT_ACCESS_SECRET = randomBytes(64).toString("hex");
  process.env.MONGODB_URI = "mongodb://127.0.0.1:1/unused";
  const { loginEmployee, getCurrentUser } = await import("#src/modules/auth/services/auth.service");
  const { hashPassword } = await import("#src/utils/password");
  const password = randomBytes(16).toString("hex");
  const role = { _id: new mongoose.Types.ObjectId(), ...SYSTEM_ROLE_DEFINITIONS.EMPLOYEE };
  const user = { _id: userId, status: "ACTIVE", roles: [role._id], passwordHash: await hashPassword(password) };
  t.mock.method(User.collection, "findOne", async () => user);
  t.mock.method(Role.collection, "find", () => ({ toArray: async () => [role] }));
  t.mock.method(Employee.collection, "findOne", async () => employee);
  t.mock.method(mongoose, "startSession", async () => ({
    withTransaction: async (work) => work(), endSession: async () => {},
  }));
  t.mock.method(User, "updateOne", async () => ({ matchedCount: 1 }));
  t.mock.method(Session.prototype, "save", async () => {});
  checkPublic((await loginEmployee({ email: "test@example.test", password })).user.employee);
  checkPublic((await getCurrentUser({ userId })).employee);
});
