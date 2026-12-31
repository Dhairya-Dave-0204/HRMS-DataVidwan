import assert from "node:assert/strict";
import mongoose from "mongoose";
import { Employee } from "#src/modules/employees/models/employee.model";
import { Holiday } from "#src/modules/holidays/models/holiday.model";
import { Attendance } from "#src/modules/attendance/models/attendance.model";
import { LeaveRequest } from "#src/modules/leaves/models/leaveRequest.model";
import { LeaveBalance } from "#src/modules/leaves/models/leaveBalance.model";

export const id = () => new mongoose.Types.ObjectId();
export const payload = {
  startDate: "2027-01-04",
  endDate: "2027-01-06",
  leaveType: "CASUAL",
  durationType: "FULL_DAY",
  reason: "  Personal commitments. ",
};
export const now = new Date("2026-12-29T05:00:00Z");

// Isolated collection doubles exercise real Mongoose queries and document validation.
// A discarded draft simulates rollback, without claiming real database isolation.
export function fixture(t) {
  const userId = id();
  const employeeId = id();
  const db = {
    userId,
    employeeId,
    calls: [],
    attempts: 0,
    ended: 0,
    holidays: [],
    attendance: [],
    employee: {
      userId,
      _id: employeeId,
      leaveStartDate: new Date(payload.startDate),
      leaveCoordinationVersion: 3,
    },
    balance: {
      _id: id(),
      allocatedUnits: 16,
      reservedUnits: 2,
      consumedUnits: 4,
    },
    requests: [],
  };
  let draft;
  class Session {
    inTransaction() {
      return Boolean(draft);
    }
    async withTransaction(work) {
      if (db.unsupported)
        throw Object.assign(new Error("unsupported"), { code: 20 });
      try {
        for (;;) {
          db.attempts++;
          draft = {
            ...(db.reports && { reports: [...db.reports] }),
            attendance: [...db.attendance],
            employee: db.employee && { ...db.employee },
            requests: [...db.requests],
            balance: db.balance && { ...db.balance },
          };
          const result = await work(this);
          if (db.retry && db.attempts === 1) {
            db.retry();
            continue;
          }
          if (db.beforeCommit) throw db.beforeCommit;
          Object.assign(db, draft);
          return result;
        }
      } finally {
        draft = null;
      }
    }
    async endSession() {
      db.ended++;
    }
  }
  const session = new Session();
  t.mock.method(mongoose, "startSession", async () => session);
  function mock(model, method, handle) {
    t.mock.method(model.collection, method, (...args) => {
      const options = args.at(-1);
      assert.equal(options.session ?? null, draft ? session : null);
      if (
        method !== "find" &&
        method !== "findOne" &&
        method !== "countDocuments"
      )
        assert.ok(draft, "preview attempted a write");
      db.calls.push(model.modelName + "." + method);
      return handle(...args);
    });
  }
  mock(Employee, "findOne", async (filter, options) => {
    assert.ok(
      db.review && !filter.userId
        ? employeeId.equals(filter._id)
        : userId.equals(filter.userId),
    );
    if (draft) assert.equal(options.projection.leaveCoordinationVersion, 1);
    return (draft ?? db).employee;
  });
  mock(Employee, "findOneAndUpdate", async (filter, update, options) => {
    assert.ok(
      (userId.equals(filter.userId) || (db.review && !filter.userId)) &&
        employeeId.equals(filter._id),
    );
    assert.equal(options.projection.leaveCoordinationVersion, 1);
    assert.equal(options.returnDocument, "after");
    assert.deepEqual(update, { $inc: { leaveCoordinationVersion: 1 } });
    const version = draft.employee.leaveCoordinationVersion;
    assert.deepEqual(
      filter.leaveCoordinationVersion,
      version ?? { $exists: false },
    );
    if (db.failCoordination) return null;
    draft.employee.leaveCoordinationVersion = (version ?? 0) + 1;
    return draft.employee;
  });
  mock(Holiday, "find", ({ date }) => ({
    toArray: async () =>
      db.holidays.filter((h) => h.date >= date.$gte && h.date < date.$lt),
  }));
  mock(LeaveRequest, "find", (filter, options) => ({
    toArray: async () => {
      assert.ok(employeeId.equals(filter.employeeId));
      if (filter.status === "APPROVED" && filter.startDate) {
        assert.ok(!options.projection.reason && options.projection._id === 0);
        return (draft ?? db).requests.filter(
          (r) =>
            r.employeeId.equals(filter.employeeId) &&
            r.status === "APPROVED" &&
            r.startDate < filter.startDate.$lt &&
            r.endDate >= filter.endDate.$gte,
        );
      }
      if (filter.year) {
        assert.deepEqual(filter, db.countFilter);
        assert.deepEqual(options.sort, { createdAt: -1, _id: -1 });
        assert.ok(
          !options.projection.chargeableDates &&
            !options.projection.reviewRemarks,
        );
        const skip = options.skip ?? 0;
        return history(filter).slice(skip, skip + options.limit);
      }
      assert.deepEqual(filter.status.$in, ["PENDING", "APPROVED"]);
      assert.ok(!options.projection.reason);
      return (draft ?? db).requests.filter(
        (r) =>
          r.employeeId.equals(filter.employeeId) &&
          (!filter._id || !filter._id.$ne.equals(r._id)) &&
          filter.status.$in.includes(r.status) &&
          r.startDate <= filter.startDate.$lte &&
          r.endDate >= filter.endDate.$gte,
      );
    },
  }));
  mock(
    Holiday,
    "findOne",
    async (filter) => db.holidays.find((h) => +h.date === +filter.date) ?? null,
  );
  mock(Attendance, "find", (filter) => ({
    toArray: async () =>
      (draft ?? db).attendance.filter(
        (r) =>
          r.employeeId.equals(filter.employeeId) &&
          (filter.date.$in
            ? filter.date.$in.some((day) => +day === +r.date)
            : r.date >= filter.date.$gte && r.date < filter.date.$lt),
      ),
  }));
  const matches = (r, filter) =>
    r.employeeId.equals(filter.employeeId) && +r.date === +filter.date;
  mock(
    Attendance,
    "findOne",
    async (filter) =>
      (draft ?? db).attendance.find((r) => matches(r, filter)) ?? null,
  );
  mock(Attendance, "insertOne", async (row) => {
    assert.ok(!draft.attendance.some((r) => matches(r, row)));
    draft.attendance.push(row);
    return { acknowledged: true, insertedId: row._id };
  });
  mock(Attendance, "findOneAndUpdate", async (filter, update, options) => {
    assert.equal(options.returnDocument, "after");
    assert.equal(filter.clockOutAt, null);
    const i = draft.attendance.findIndex(
      (r) => matches(r, filter) && r._id.equals(filter._id) && !r.clockOutAt,
    );
    if (db.attendanceMiss || db.miss || i < 0) return null;
    return (draft.attendance[i] = { ...draft.attendance[i], ...update.$set });
  });
  mock(LeaveBalance, "findOne", async (filter) => {
    assert.ok(employeeId.equals(filter.employeeId));
    assert.equal(filter.year, 2027);
    assert.equal(filter.leaveType, "CASUAL");
    return (draft ?? db).balance;
  });
  mock(LeaveBalance, "findOneAndUpdate", async (filter, update, options) => {
    const row = draft.balance;
    assert.ok(employeeId.equals(filter.employeeId));
    assert.equal(options.returnDocument, "after");
    assert.equal(filter.year, 2027);
    assert.equal(filter.leaveType, "CASUAL");
    for (const key of ["allocatedUnits", "reservedUnits", "consumedUnits"]) {
      assert.equal(filter[key], row[key]);
    }
    assert.deepEqual(
      Object.keys(update.$inc),
      db.consume ? ["reservedUnits", "consumedUnits"] : ["reservedUnits"],
    );
    if (db.failReserve) return null;
    draft.balance = {
      ...row,
      reservedUnits: row.reservedUnits + update.$inc.reservedUnits,
    };
    draft.balance.consumedUnits += update.$inc.consumedUnits ?? 0;
    if (db.corrupt) draft.balance.consumedUnits++;
    return draft.balance;
  });
  mock(LeaveRequest, "insertOne", async (row) => {
    if (db.failSave) throw new Error("private persistence detail");
    draft.requests.push(row);
    return { acknowledged: true, insertedId: row._id };
  });
  function history(filter) {
    return db.requests.filter(
      (r) =>
        r.employeeId.equals(filter.employeeId) &&
        r.year === filter.year &&
        (!filter.status || r.status === filter.status) &&
        (!filter.leaveType || r.leaveType === filter.leaveType),
    );
  }
  mock(LeaveRequest, "countDocuments", async (filter) => {
    db.countFilter = filter;
    return history(filter).length;
  });
  mock(LeaveBalance, "find", (filter, options) => ({
    toArray: async () => {
      assert.ok(employeeId.equals(filter.employeeId));
      assert.equal(options.limit, 4);
      assert.deepEqual(filter.leaveType.$in, ["CASUAL", "SICK", "EARNED"]);
      db.year = filter.year;
      return db.rows ?? [];
    },
  }));
  mock(LeaveRequest, "findOne", async (filter, options) => {
    if (!filter.employeeId) {
      assert.ok(db.review && draft && options.projection.employeeId);
    } else assert.ok(employeeId.equals(filter.employeeId));
    return (
      (draft ?? db).requests.find(
        (r) =>
          r._id.equals(filter._id) &&
          (!filter.employeeId || r.employeeId.equals(filter.employeeId)),
      ) ?? null
    );
  });
  mock(LeaveRequest, "findOneAndUpdate", async (filter, update, options) => {
    assert.equal(filter.status, "PENDING");
    assert.ok(employeeId.equals(filter.employeeId));
    assert.equal(options.returnDocument, "after");
    const i = draft.requests.findIndex(
      (r) => r._id.equals(filter._id) && r.status === filter.status,
    );
    if (db.miss || i < 0) return null;
    const saved = { ...draft.requests[i], ...update.$set };
    draft.requests[i] = saved;
    if (db.badState) saved.reason = "Overwritten";
    return saved;
  });
  db.currentState = () => draft ?? db;
  db.mock = mock;
  return db;
}
