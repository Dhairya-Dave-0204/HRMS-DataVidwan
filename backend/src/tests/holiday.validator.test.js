import test from "node:test";
import assert from "node:assert/strict";

import {
  getCurrentOrganizationYear,
  validateHolidayQuery,
} from "#src/modules/holidays/validators/holiday.validator";

const validateQuery = (query) => {
  const req = { query };
  let nextCalled = false;

  validateHolidayQuery(req, {}, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);

  return req.validatedQuery;
};

test("Uses the current organization year by default", () => {
  assert.deepEqual(validateQuery({}), {
    year: getCurrentOrganizationYear(),
  });
});

test("Accepts a valid year", () => {
  assert.deepEqual(validateQuery({ year: "2026" }), {
    year: 2026,
  });
});

test("Accepts minimum supported year", () => {
  assert.deepEqual(validateQuery({ year: "1000" }), {
    year: 1000,
  });
});

test("Accepts maximum supported year", () => {
  assert.deepEqual(validateQuery({ year: "9999" }), {
    year: 9999,
  });
});

const invalidYears = [
  "",
  "abc",
  "2026.5",
  "-2026",
  "2e3",
  "026",
  "0999",
  "10000",
  " 2026",
  "2026 ",
  "2026\n",
  ["2026", "2027"],
  { value: "2026" },
  2026,
  null,
];

for (const year of invalidYears) {
  test(`Rejects invalid year: ${JSON.stringify(year)}`, () => {
    assert.throws(
      () => validateQuery({ year }),
      (error) => {
        assert.equal(error.statusCode, 400);
        assert.equal(error.errors[0].field, "year");
        return true;
      },
    );
  });
}

test("Rejects unsupported query parameters", () => {
  assert.throws(
    () =>
      validateQuery({
        year: "2026",
        type: "NATIONAL",
      }),
    (error) => {
      assert.equal(error.statusCode, 400);
      assert.equal(error.errors[0].field, "type");
      return true;
    },
  );
});

test("Uses the old year before midnight in India", () => {
  const date = new Date("2026-12-31T18:29:59.999Z");

  assert.equal(getCurrentOrganizationYear(date), 2026);
});

test("Uses the new year after midnight in India", () => {
  const date = new Date("2026-12-31T18:30:00.000Z");

  assert.equal(getCurrentOrganizationYear(date), 2027);
});
