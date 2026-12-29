import test from "node:test";
import assert from "node:assert/strict";
import { User } from "#src/modules/users/models/user.model";
import { submitLeave } from "#src/modules/leaves/services/leave.service";
import { parseApplication } from "#src/modules/leaves/validators/leave.validator";
import {
  approveLeaveRequest,
  rejectLeaveRequest,
  cancelLeaveRequest,
} from "#src/modules/leaves/services/leaveLifecycle.service";
import { fixture, payload, now, id } from "./leaveFixture.js";

async function setup(t, overrides = {}) {
  const db = fixture(t);
  await submitLeave(
    db.userId,
    parseApplication({ ...payload, ...overrides }),
    now,
  );
  db.attempts = db.ended = db.calls.length = 0;
  db.review = true;
  db.reviewer = id();
  db.mock(User, "findOne", async (filter) => {
    assert.equal(filter.status, "ACTIVE");
    return db.inactive || !db.reviewer.equals(filter._id)
      ? null
      : { _id: db.reviewer };
  });
  db.row = db.requests[0];
  db.run = (
    action,
    reviewRemarks,
    reviewerUserId = db.reviewer,
    requestId = db.row._id,
  ) => {
    db.consume = action === "approve";
    if (action === "cancel") return cancelLeaveRequest(db.userId, requestId);
    const review = db.consume ? approveLeaveRequest : rejectLeaveRequest;
    return review({ requestId, reviewerUserId, reviewRemarks });
  };
  return db;
}

const conflict = (code) => (e) =>
  e.statusCode === 409 && e.errors[0].code === code;

for (const [action, status] of Object.entries({
  approve: "APPROVED",
  reject: "REJECTED",
  cancel: "CANCELLED",
})) {
  for (const leaveType of ["CASUAL", "UNPAID"]) {
    test(
      action +
        " " +
        leaveType +
        " once, preserve immutable fields and prevent replay",
      async (t) => {
        t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2030-01-01") });
        const db = await setup(t, { leaveType });
        if (action !== "approve") {
          db.employee.leaveStartDate = null;
          db.attendance = [
            { employeeId: db.employeeId, date: db.row.startDate },
          ];
          db.holidays = [{ date: db.row.startDate }];
        }
        db.balance.allocatedUnits =
          db.balance.reservedUnits + db.balance.consumedUnits;
        const result = await db.run(action, "  Valid explanation  ");
        assert.equal(result.request.status, status);
        assert.ok(
          db.calls.indexOf("Employee.findOneAndUpdate") <
            db.calls.lastIndexOf("LeaveRequest.findOne"),
        );
        assert.equal(
          db.balance.allocatedUnits,
          leaveType === "CASUAL" ? 12 : 6,
        );
        const saved = db.requests[0];
        for (const key of [
          "year",
          "employeeId",
          "reason",
          "totalUnits",
          "chargeableDates",
          "policySnapshot",
          "createdAt",
        ]) {
          assert.deepEqual(saved[key], db.row[key]);
        }
        assert.equal(
          saved.reviewRemarks,
          action === "cancel" ? null : "Valid explanation",
        );
        assert.ok(
          action === "cancel"
            ? saved.cancelledBy.equals(db.userId)
            : saved.reviewedBy.equals(db.reviewer),
        );
        assert.doesNotMatch(
          JSON.stringify(result),
          /reviewedBy|cancelledBy|policySnapshot|Units|employeeId/,
        );
        if (leaveType === "UNPAID") {
          assert.equal(result.balance, null);
          assert.ok(!db.calls.some((x) => x.startsWith("LeaveBalance")));
        } else {
          assert.equal(db.balance.reservedUnits, 2);
          assert.equal(db.balance.consumedUnits, action === "approve" ? 10 : 4);
          assert.equal(
            result.balance.availableDays,
            action === "approve" ? 0 : 3,
          );
        }
        const before = db.balance;
        for (const again of ["approve", "reject", "cancel"]) {
          await assert.rejects(
            db.run(again, "Valid reason"),
            conflict("LEAVE_REQUEST_NOT_PENDING"),
          );
        }
        assert.equal(db.balance, before);
        assert.equal(db.employee.leaveCoordinationVersion, 5);
        assert.equal(db.ended, 4);
      },
    );
  }
}

test("trusted reviewer, strict identifiers and remarks", async (t) => {
  const db = await setup(t);
  for (const bad of [
    null,
    undefined,
    "",
    "    ",
    "1234",
    123,
    {},
    "x".repeat(501),
  ]) {
    await assert.rejects(db.run("reject", bad), { statusCode: 400 });
  }
  for (const bad of [true, 4, [], "x".repeat(501)]) {
    await assert.rejects(db.run("approve", bad), { statusCode: 400 });
  }
  await assert.rejects(db.run("approve", null, "bad"), { statusCode: 400 });
  await assert.rejects(db.run("cancel", null, null, "bad"), {
    statusCode: 400,
  });
  assert.equal(db.attempts, 0);
  await assert.rejects(
    db.run("approve", null, db.userId),
    conflict("SELF_REVIEW_NOT_ALLOWED"),
  );
  await assert.rejects(db.run("reject", "Valid reason", id()), {
    statusCode: 403,
  });
  db.inactive = true;
  await assert.rejects(db.run("approve"), { statusCode: 403 });
  db.inactive = false;
  assert.equal((await db.run("approve", "   ")).request.reviewRemarks, null);
});

test("approval checks changed eligibility and same-total calendar swaps", async (t) => {
  const db = await setup(t);
  db.employee.leaveStartDate = null;
  await assert.rejects(db.run("approve"), conflict("LEAVE_NOT_CONFIGURED"));
  db.employee.leaveStartDate = db.row.endDate;
  await assert.rejects(
    db.run("approve"),
    conflict("LEAVE_ELIGIBILITY_NOT_STARTED"),
  );
  db.employee.leaveStartDate = db.row.startDate;
  db.holidays = [{ date: db.row.startDate }];
  await assert.rejects(db.run("approve"), conflict("LEAVE_CALENDAR_CHANGED"));
  db.row.endDate = new Date("2027-01-07");
  await assert.rejects(db.run("approve"), conflict("LEAVE_CALENDAR_CHANGED"));
  db.holidays = [];
  await assert.rejects(db.run("approve"), conflict("LEAVE_CALENDAR_CHANGED"));
  assert.equal(db.balance.reservedUnits, 8);
  assert.equal(db.row.status, "PENDING");
});

for (const durationType of ["FULL_DAY", "FIRST_HALF", "SECOND_HALF"]) {
  test(
    "approval checks active slots and attendance for " + durationType,
    async (t) => {
      const db = await setup(t, { durationType, endDate: payload.startDate });
      const other = { ...db.row, _id: id(), status: "APPROVED" };
      db.requests.push(other);
      await assert.rejects(db.run("approve"), conflict("OVERLAPPING_LEAVE"));
      if (durationType === "FULL_DAY") db.requests.pop();
      else
        other.chargeableDates = [
          {
            ...db.row.chargeableDates[0],
            durationType:
              durationType === "FIRST_HALF" ? "SECOND_HALF" : "FIRST_HALF",
          },
        ];
      if (durationType !== "FULL_DAY")
        other.durationType = other.chargeableDates[0].durationType;
      for (const classification of [null, "PRESENT", "INCOMPLETE"]) {
        db.attendance = [
          { employeeId: db.employeeId, date: db.row.startDate, classification },
        ];
        await assert.rejects(
          db.run("approve"),
          conflict(
            durationType === "FULL_DAY"
              ? "ATTENDANCE_EXISTS"
              : "HALF_DAY_ATTENDANCE_REVIEW_REQUIRED",
          ),
        );
      }
      db.attendance = [{ employeeId: id(), date: db.row.startDate }];
      assert.equal((await db.run("approve")).request.status, "APPROVED");
    },
  );
}

for (const [name, change] of Object.entries({
  missing: (db) => {
    db.balance = null;
  },
  insufficient: (db) => {
    db.balance.reservedUnits = 5;
  },
  malformed: (db) => {
    db.balance.reservedUnits = 7.5;
  },
  metadata: (db) => {
    db.row.reviewRemarks = "Unexpected";
  },
  charges: (db) => {
    db.row.totalUnits--;
  },
  snapshot: (db) => {
    db.row.policySnapshot.unitsPerDay = 3;
  },
  coordination: (db) => {
    db.employee.leaveCoordinationVersion = Number.MAX_SAFE_INTEGER;
  },
  stale: (db) => {
    db.failCoordination = true;
  },
  balance: (db) => {
    db.failReserve = true;
  },
  corrupt: (db) => {
    db.corrupt = true;
  },
  transition: (db) => {
    db.miss = true;
  },
  verification: (db) => {
    db.badState = true;
  },
  commit: (db) => {
    db.beforeCommit = new Error("failed");
  },
  ambiguous: (db) => {
    db.beforeCommit = {
      hasErrorLabel: (label) => label === "UnknownTransactionCommitResult",
    };
  },
  unsupported: (db) => {
    db.unsupported = true;
  },
})) {
  test("mock transaction abort and cleanup for " + name, async (t) => {
    const db = await setup(t);
    change(db);
    const { balance, employee } = db;
    const statusCode = ["unsupported", "ambiguous"].includes(name)
      ? 503
      : name === "transition"
        ? 409
        : 500;
    for (const action of ["cancel", "approve", "reject"]) {
      await assert.rejects(db.run(action, "Review remarks"), { statusCode });
      assert.equal(db.balance, balance);
      assert.equal(db.employee, employee);
      assert.equal(db.requests[0].status, "PENDING");
    }
    assert.equal(db.ended, 3);
    assert.equal(db.attempts, db.unsupported ? 0 : 3);
  });
}

test("driver retry revalidates calendar and discards prior consumption", async (t) => {
  const db = await setup(t);
  delete db.employee.leaveCoordinationVersion;
  db.retry = () => {
    db.holidays = [{ date: db.row.endDate }];
  };
  await assert.rejects(db.run("approve"), conflict("LEAVE_CALENDAR_CHANGED"));
  assert.equal(db.attempts, 2);
  assert.equal(db.balance.reservedUnits, 8);
  assert.equal(db.employee.leaveCoordinationVersion, undefined);
  assert.equal(db.requests[0].status, "PENDING");
});

test("historical pending requests retain original terms across retries", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2030-05-01") });
  const db = await setup(t);
  db.row.policySnapshot.maxRequestCalendarDays = 60;
  delete db.employee.leaveCoordinationVersion;
  const expected = new Date().toISOString();
  db.retry = () => t.mock.timers.tick(1000);
  const result = await db.run("approve");
  assert.equal(result.request.reviewedAt, expected);
  assert.equal(db.employee.leaveCoordinationVersion, 1);
  assert.equal(db.balance.consumedUnits, 10);
});

test("changed weekday policy blocks approval without changing the original calendar", async (t) => {
  const db = await setup(t);
  const saturday = new Date("2027-01-09");
  db.row.policySnapshot.workingDays = [1, 2, 6];
  db.row.endDate = saturday;
  db.row.chargeableDates[2].date = saturday;
  await assert.rejects(db.run("approve"), conflict("LEAVE_CALENDAR_CHANGED"));
  assert.equal(db.requests[0].chargeableDates[2].date, saturday);
});

test("historical 32-day range, weekend holiday and attendance on excluded dates", async (t) => {
  const db = await setup(t, { leaveType: "UNPAID" });
  db.row.policySnapshot.maxRequestCalendarDays = 32;
  db.row.endDate = new Date("2027-02-04");
  db.row.chargeableDates = [];
  for (let day = 4; day <= 35; day++) {
    const date = new Date(Date.UTC(2027, 0, day));
    if ([1, 2, 3, 4, 5].includes(date.getUTCDay())) {
      db.row.chargeableDates.push({ date, units: 2, durationType: "FULL_DAY" });
    }
  }
  db.row.totalUnits = db.row.chargeableDates.length * 2;
  db.holidays = [
    { date: new Date("2027-01-09") },
    { date: new Date("2027-02-05") },
  ];
  db.attendance = [{ employeeId: db.employeeId, date: db.holidays[0].date }];
  assert.equal((await db.run("approve")).request.totalDays, 24);
});

test("mock competing cancellation wins before approval retry", async (t) => {
  const db = await setup(t);
  db.retry = () => {
    db.requests[0] = {
      ...db.row,
      status: "CANCELLED",
      cancelledAt: now,
      cancelledBy: db.userId,
    };
    db.balance.reservedUnits -= 6;
    db.employee.leaveCoordinationVersion++;
  };
  await assert.rejects(
    db.run("approve"),
    conflict("LEAVE_REQUEST_NOT_PENDING"),
  );
  assert.equal(db.balance.reservedUnits, 2);
  assert.equal(db.balance.consumedUnits, 4);
  assert.equal(db.employee.leaveCoordinationVersion, 5);
  assert.equal(db.attempts, 2);
});

test("missing request, employee and reviewer fail safely", async (t) => {
  const db = await setup(t);
  await assert.rejects(
    rejectLeaveRequest({
      requestId: db.row._id,
      reviewRemarks: "Not approved",
    }),
    { statusCode: 400 },
  );
  await assert.rejects(
    db.run("reject", "Conflict", db.userId),
    conflict("SELF_REVIEW_NOT_ALLOWED"),
  );
  await assert.rejects(db.run("approve", null, db.reviewer, id()), {
    statusCode: 404,
  });
  db.employee = null;
  for (const action of ["cancel", "approve", "reject"]) {
    await assert.rejects(db.run(action, "Valid remarks"), { statusCode: 404 });
  }
  assert.equal(db.balance.reservedUnits, 8);
});
