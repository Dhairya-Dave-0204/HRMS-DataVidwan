import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {
  REPORT_POLICY,
  REPORT_SECTIONS,
  rolloutDate,
  reportingEligibility,
  withinReportingWindow,
} from "#src/config/workReport";
import { DailyWorkReport as Report } from "#src/modules/workReports/models/dailyWorkReport.model";
import {
  parseMode,
  provision,
} from "#src/scripts/provisionWorkReportPermissions";
import { SYSTEM_ROLE_DEFINITIONS } from "#src/constants/roles";

const employeeId = new mongoose.Types.ObjectId();
const base = { employeeId, reportDate: "2028-01-01" };
const submitted = {
  ...base,
  status: "SUBMITTED",
  submittedAt: "2027-12-31T18:30:00Z",
};
const review = {
  remarks: "Reviewed",
  reviewedBy: employeeId,
  reviewedAt: submitted.submittedAt,
};
test("policy and strict optional rollout", () => {
  assert.equal(REPORT_POLICY.timezone, "Asia/Kolkata");
  assert.equal(REPORT_POLICY.maxSectionLength, 2000);
  assert.equal(REPORT_POLICY.historicalDays, 3);
  for (const value of [undefined, ""]) assert.equal(rolloutDate(value), null);
  for (const value of ["2027-02-29", "27-01-01", " "])
    assert.throws(() => rolloutDate(value));
  assert.equal(rolloutDate("2028-02-29").getUTCDate(), 29);
});
test("joining date and rollout determine the first eligible calendar date", () => {
  const rollout = rolloutDate("2028-01-01");
  for (const date of ["2027-12-31", "2028-01-01", "2028-02-29"]) {
    const eligibility = reportingEligibility(date, rollout);
    assert.equal(+eligibility.start, Math.max(+new Date(date), +rollout));
    assert.equal(
      withinReportingWindow(eligibility.start, eligibility.start, eligibility),
      true,
    );
    assert.equal(
      withinReportingWindow(
        new Date(+eligibility.start - 86400000),
        eligibility.start,
        eligibility,
      ),
      false,
    );
  }
  for (const value of [null, "2028-02-30", new Date(NaN)])
    assert.equal(
      reportingEligibility(value, rollout).state,
      "INVALID_JOINING_DATE",
    );
  assert.equal(reportingEligibility(null, null).state, "NOT_CONFIGURED");
});
test("window crosses IST midnight, year and weekend", () => {
  const eligibility = reportingEligibility(
    "2020-01-01",
    rolloutDate("2021-01-01"),
  );
  const now = new Date("2028-01-02T18:30:00Z");
  for (const [i, date] of [
    "2028-01-03",
    "2028-01-02",
    "2028-01-01",
    "2027-12-31",
    "2027-12-30",
    "2028-01-04",
  ].entries())
    assert.equal(withinReportingWindow(date, now, eligibility), i < 4);
  assert.throws(() => withinReportingWindow("2028-02-31", now, eligibility));
});
test("empty, partial and full drafts validate", async () => {
  for (const count of [0, 1, 4]) {
    const report = new Report({
      ...base,
      ...Object.fromEntries(
        REPORT_SECTIONS.slice(0, count).map((k) => [k, "  task "]),
      ),
    });
    await report.validate();
    assert.equal(report.status, "DRAFT");
    assert.equal(report.completedTasks, count ? "task" : "");
  }
});
for (const key of REPORT_SECTIONS)
  test("submission with only " + key, async () => {
    await new Report({
      ...submitted,
      [key]: "x".repeat(2000),
      managerFeedback: review,
    }).validate();
    for (const value of ["x".repeat(2001), {}, 42, null])
      await assert.rejects(
        new Report({ ...submitted, [key]: value }).validate(),
      );
  });
test("invalid drafts, submissions and feedback fail document validation", async () => {
  for (const fields of [
    { employeeId: null },
    { employeeId: "bad" },
    { reportDate: null },
    { reportDate: "2027-02-30" },
    { submittedAt: submitted.submittedAt },
    { managerFeedback: review },
    { status: "REVIEWED" },
    { ...submitted },
    { ...submitted, pendingWork: "   " },
    { ...submitted, pendingWork: "x", submittedAt: null },
    { ...submitted, pendingWork: "x", submittedAt: "bad" },
    { ...submitted, pendingWork: "x", submittedAt: "2027-12-31T18:29:59Z" },
    ...[
      { remarks: "ok" },
      { ...review, remarks: " " },
      { ...review, reviewedAt: "2020-01-01T00:00:00Z" },
    ].map((managerFeedback) => ({
      ...submitted,
      pendingWork: "x",
      managerFeedback,
    })),
  ]) {
    await assert.rejects(new Report({ ...base, ...fields }).validate());
  }
});
test("loaded submitted content is locked and declared history indexes are bounded by owner", async () => {
  const report = Report.hydrate(
    new Report({ ...submitted, pendingWork: "done" }).toObject(),
  );
  report.pendingWork = "other";
  await assert.rejects(report.validate());
  const indexes = Report.schema.indexes();
  assert.deepEqual(
    indexes.map(([keys]) => keys),
    [
      { employeeId: 1, reportDate: -1 },
      { employeeId: 1, status: 1, reportDate: -1 },
    ],
  );
  assert.equal(indexes[0][1].unique, true);
});
test("permission provisioning is explicit, additive and repeatable", async () => {
  const permissions = ["existing"];
  let writes = 0;
  const db = {
    collection: () => ({
      findOne: async () => ({ _id: employeeId, permissions }),
      updateOne: async (_, update) => {
        writes++;
        permissions.push(...update.$addToSet.permissions.$each);
        return { matchedCount: 1, modifiedCount: 1 };
      },
    }),
  };
  assert.throws(() => parseMode([]));
  for (const mode of ["--dry-run", "--apply", "--apply"])
    await provision(db, parseMode([mode]), () => {});
  assert.equal(writes, 1);
  assert.deepEqual(
    permissions.slice(1).sort(),
    ["create", "read", "submit", "update"].map(
      (a) => "work-report:" + a + ":own",
    ),
  );
  assert.ok(
    permissions
      .slice(1)
      .every((p) => SYSTEM_ROLE_DEFINITIONS.EMPLOYEE.permissions.includes(p)),
  );
});
