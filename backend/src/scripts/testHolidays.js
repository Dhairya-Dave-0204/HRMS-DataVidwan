import test from "node:test";
import assert from "node:assert/strict";
import { HOLIDAY_TYPES } from "#src/constants/holidayTypes";
import { PERMISSIONS, PERMISSION_VALUES } from "#src/constants/permissions";
import { ROLES, SYSTEM_ROLE_DEFINITIONS } from "#src/constants/roles";
import { Role } from "#src/modules/roles/models/role.model";
import {
  Holiday,
  parseHolidayDate,
} from "#src/modules/holidays/models/holiday.model";
import { holidays } from "#src/scripts/data/holidays";
import { migrateHolidayPermission } from "#src/scripts/migrateHolidayPermission";
import {
  insertHoliday,
  seedHolidays,
  validateHolidays,
} from "#src/scripts/seedHolidays";

const sample = {
  name: "Republic Day",
  date: "2027-01-26",
  type: HOLIDAY_TYPES.NATIONAL,
};
const quiet = () => {};

test("all approved holiday types validate and strings normalize", async () => {
  for (const type of Object.values(HOLIDAY_TYPES)) {
    const holiday = new Holiday({
      ...sample,
      type,
      name: " Day ",
      description: "  ",
    });
    await holiday.validate();
    assert.equal(holiday.name, "Day");
    assert.equal(holiday.description, null);
    assert.equal(holiday.date.toISOString(), "2027-01-26T00:00:00.000Z");
  }
  assert.equal(new Holiday(sample).description, null);
  assert.equal(
    new Holiday({ ...sample, description: " abc " }).description,
    "abc",
  );
});

test("invalid holiday fields fail model validation", async () => {
  for (const [field, values] of Object.entries({
    name: [undefined, "", " ", "x".repeat(101)],
    description: ["x".repeat(501)],
    type: [undefined, "Optional"],
    date: [
      undefined,
      null,
      "",
      0,
      "2027-02-29",
      new Date(NaN),
      new Date("2027-01-26T00:00:00.001Z"),
    ],
  })) {
    for (const value of values) {
      await assert.rejects(
        new Holiday({ ...sample, [field]: value }).validate(),
        (error) => Boolean(error.errors[field]),
      );
    }
  }
});

test("holiday index is unique, ascending and declared only once", () => {
  const indexes = Holiday.schema.indexes();
  assert.equal(indexes.length, 1);
  assert.deepEqual(indexes[0][0], { date: 1 });
  assert.equal(indexes[0][1].unique, true);
  assert.equal(Holiday.collection.name, "holidays");
});

test("historical, leap and future dates retain UTC midnight", () => {
  for (const date of ["1900-01-01", "2024-02-29", "2027-01-26", "2100-12-31"]) {
    assert.equal(parseHolidayDate(date).toISOString(), date + "T00:00:00.000Z");
  }
});

test("seed parser rejects rollovers, timestamps and malformed inputs", () => {
  for (const date of [
    "0000-01-01",
    "2027-02-29",
    "2027-02-30",
    "2027-04-31",
    "2026-13-01",
    "2026-00-01",
    "2026-01-00",
    "2026-01-32",
    "2027-1-2",
    "01/26/2027",
    "",
    "2027-01-26T00:00:00.000Z",
    "2027-01-26T05:30:00+05:30",
    new Date(),
    null,
  ]) {
    assert.throws(() => parseHolidayDate(date));
  }
});

test("all invalid input is reported before any database initialization", async () => {
  await assert.rejects(validateHolidays({}), /array/);
  const rows = [
    sample,
    sample,
    { ...sample, extra: true },
    null,
    { ...sample, date: "2026-01-01", type: "other" },
    { ...sample, date: "2026-02-01", description: 2 },
  ];
  const { errors } = await validateHolidays(rows);
  assert.equal(errors.length, 5);
  assert.match(errors[0], /Record 2: Duplicate/);
  const result = await seedHolidays(rows, { log: quiet });
  assert.equal(result.invalid, 5);
  assert.equal(result.inserted, 0);
});

test("multi-year seed dry run validates without writes", async (t) => {
  const save = t.mock.method(Holiday.prototype, "save", () => assert.fail());
  const result = await seedHolidays(holidays, { dryRun: true, log: quiet });
  assert.equal(result.validated, holidays.length);
  assert.equal(result.failures, 0);
  assert.equal(save.mock.callCount(), 0);
  assert.equal(
    (await validateHolidays([sample, { ...sample, date: "2000-02-29" }]))
      .records.length,
    2,
  );
});

test("reruns skip identical records and preserve conflicts", async (t) => {
  let existing = null;
  t.mock.method(Holiday, "findOne", () => ({ lean: async () => existing }));
  t.mock.method(Holiday.prototype, "save", function () {
    existing = this.toObject();
  });
  assert.equal(await insertHoliday(new Holiday(sample)), "inserted");
  assert.equal(await insertHoliday(new Holiday(sample)), "skipped");
  assert.equal(
    await insertHoliday(new Holiday({ ...sample, name: "Changed" })),
    "conflicts",
  );
  assert.equal(existing.name, sample.name);
});

test("concurrent duplicate date is rechecked and unrelated errors propagate", async (t) => {
  let existing = null;
  t.mock.method(Holiday, "findOne", () => ({ lean: async () => existing }));
  const save = t.mock.method(Holiday.prototype, "save", async () => {
    existing = { ...sample, description: "Existing" };
    throw Object.assign(new Error(), { code: 11000 });
  });
  assert.equal(await insertHoliday(new Holiday(sample)), "conflicts");
  existing = null;
  save.mock.mockImplementation(() => {
    throw new Error("interrupted");
  });
  await assert.rejects(insertHoliday(new Holiday(sample)), /interrupted/);
});

test("permission registry and system role accept the new permission", async () => {
  assert.ok(PERMISSION_VALUES.includes("holiday:read:all"));
  const role = new Role(SYSTEM_ROLE_DEFINITIONS[ROLES.EMPLOYEE]);
  await role.validate();
  assert.ok(role.permissions.includes(PERMISSIONS.HOLIDAY_READ_ALL));
});

test("migration preserves permissions across repeated runs", async (t) => {
  const permissions = [PERMISSIONS.DIRECTORY_READ_ALL];
  t.mock.method(Role, "findOne", (filter) => {
    assert.deepEqual(filter, { name: ROLES.EMPLOYEE, isSystemRole: true });
    return { select: () => ({ lean: async () => ({ _id: "test" }) }) };
  });
  t.mock.method(Role, "updateOne", async (filter, update, options) => {
    assert.equal(filter.isSystemRole, true);
    assert.equal(options.runValidators, true);
    assert.deepEqual(update, {
      $addToSet: { permissions: PERMISSIONS.HOLIDAY_READ_ALL },
    });
    const permission = update.$addToSet.permissions;
    const changed = !permissions.includes(permission);
    if (changed) permissions.push(permission);
    return { matchedCount: 1, modifiedCount: Number(changed) };
  });
  t.mock.method(Role, "exists", ({ permissions: value }) =>
    permissions.includes(value),
  );
  assert.equal(await migrateHolidayPermission(), true);
  assert.equal(await migrateHolidayPermission(), false);
  assert.deepEqual(permissions, [
    PERMISSIONS.DIRECTORY_READ_ALL,
    PERMISSIONS.HOLIDAY_READ_ALL,
  ]);
});

test("migration stops when the system role is absent", async (t) => {
  t.mock.method(Role, "findOne", () => ({
    select: () => ({ lean: async () => null }),
  }));
  await assert.rejects(migrateHolidayPermission(), /system role not found/);
});
