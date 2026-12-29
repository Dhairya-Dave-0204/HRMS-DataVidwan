# Stage 10B leave foundation

## Owner-run development rollout

Run from the repository's `backend` directory with the approved development database configured.
Confirm the Atlas project and database before writing. The commands require development mode.
Use the project's Node 22.23.2 environment or a compatible version with ES module `import.meta.main` support.
The tools use the existing validated MongoDB URI and the MongoDB driver bundled with Mongoose.
They use the same development DNS resolvers and connection options as the backend. They open an isolated client after parsing arguments and close it on errors too.
No model initialization, collection creation or index builds run in previews.

Choose the independent leave rollout date. Replace YYYY-MM-DD before running the following commands.
Run each preview first, check its output and stop on errors or unexpected scope.

```powershell
npm.cmd run migrate:leave-eligibility -- --date=YYYY-MM-DD --dry-run
npm.cmd run migrate:leave-eligibility -- --date=YYYY-MM-DD
npm.cmd run migrate:leave-permission -- --dry-run
npm.cmd run migrate:leave-permission
npm.cmd run provision:leave-balances -- --year=2026 --dry-run
```

* Eligibility reports pending, configured and invalid records. The conditional update sets only absent or BSON-null values.
  Existing non-null dates and malformed values stay untouched. Investigate invalid values separately.
  Expect zero pending after a successful run with no concurrent employee additions.
* The permission migration targets the existing system EMPLOYEE role and adds only `leave:cancel:own`.
  Expect one match and zero or one modification. It never creates a replacement role.
* The provisioning preview lists missing types and expected units. An absent balance collection is a valid empty preview.
  Review skipped counts by reason, allocation discrepancies and integrity issues before authorizing inserts.
  Every employee with canonical eligibility by December 31 qualifies, including those starting midyear.
  Account status has no effect. Use an Employee document ObjectId to narrow scope if needed.

For explicitly approved index initialization and 2026 provisioning run the following in order.

```powershell
npm.cmd run init:leave
npm.cmd run provision:leave-balances -- --year=2026
```

Initialization calls createIndex for the declared indexes, creating missing collections as needed.
It checks the catalog and never drops an index. Stop and inspect incompatible definitions or duplicates manually.
Provisioning alone also initializes and verifies the required unique balance index after checking topology,
sessions and a read-only transaction. Request indexes require the explicit initialization step.
Provisioning aborts on unsupported deployments. No fallback writes occur.

Each eligible employee's missing rows are validated and inserted together in a transaction with snapshot reads
and majority write concern. Existing rows are read only. A competing identity insert triggers one fresh
transaction on a recognized duplicate. Unrelated failures terminate the run. Earlier employee commits stand.
A malformed balance blocks that employee's inserts and triggers a nonzero final result.
Review partial results and rerun the same approved scope after resolving any issues.
Check that verified equals eligible, failed is zero, and created equals previously missing balances in a quiet run.
A second preview should show zero missing, no new permissions needed and no pending eligibility.
An approved rerun should report zero employee and role modifications and zero new balances.
Compare existing allocations, counters and timestamps before and after.

Only with separate 2027 approval:

```powershell
npm.cmd run provision:leave-balances -- --year=2027 --dry-run
npm.cmd run provision:leave-balances -- --year=2027
```

For one employee append `--employee-id=EMPLOYEE_OBJECT_ID` to both provisioning commands after the npm separator.
Never substitute a User ID or employee code.

## Expected Atlas state

Inspect Documents and Indexes in the selected Atlas database.

* In `employees`, check UTC-midnight leaveStartDate, unchanged attendanceStartDate and profile information.
  Missing leaveCoordinationVersion is valid for legacy records. It defaults to zero on new documents.
* In `roles`, inspect the system EMPLOYEE role. The new grant should occur once alongside all existing permissions.
* In `leavebalances`, expect a unique, non-sparse, non-partial index on
  `{ employeeId: 1, year: 1, leaveType: 1 }`. Filter by the approved year and employee ObjectId.
  Each eligible pair should have exactly CASUAL 20, SICK 10 and EARNED 10 units for new allocations,
  with reservedUnits and consumedUnits zero on insert. Preserve any custom allocations.
  The filter `{ leaveType: "UNPAID" }` should return no rows.
* In `leaverequests`, expect the two nonunique indexes
  `{ employeeId: 1, createdAt: -1, _id: -1 }` and
  `{ employeeId: 1, status: 1, startDate: 1, endDate: 1 }`.
  No rollout command creates applications. The indexes support lookup only.
* Compare existing `attendances` records and counts with the pre-rollout state.

## Future transaction contract

Stage 10C will calculate chargeable dates, holiday exclusions, employee eligibility, same-day and
365-day advance limits, backdating and conflicts. Calculate the snapshot explicitly at submission.
Stage 10D will enforce authorized conditional transitions from PENDING only. Pending requests reserve units,
approval moves reserved units to consumed, and rejection or pending cancellation releases them.
Whitelist writable metadata. Employees cannot edit submitted applications. Approved cancellation is deferred.

1. Start a session and transaction. Resolve the authorized Employee.
2. Before any dependent reads, conditionally increment the common Employee leaveCoordinationVersion.
   A missing field is initialized to one by MongoDB $inc. Require a missing value or a nonnegative
   integral numeric value strictly below Number.MAX_SAFE_INTEGER. Reject invalid, null or exhausted
   versions and require one matched document. Never use an upsert for this operation.
3. In the same session recheck eligibility, attendance conflicts, calendar rules and active overlaps.
   Different leave types write different balances, so snapshot reads alone can allow write skew.
   The common employee write causes conflicting operations to serialize or retry.
4. For paid leave conditionally update the exact balance with safe integer deltas, lifecycle predicates
   and sufficient available or reserved units. Validate the resulting counters. Query updates and $inc
   do not provide document-level cross-field validation. Unpaid leave still requires the other checks.
5. Create or conditionally transition the application, require the expected result and commit together.
   Abort on any failure. Execute all reads and writes sequentially on that session. Repeat business checks
   on transient transaction retries and keep external side effects outside retryable callbacks.
6. Stage 10E must coordinate Attendance clock-in through the same employee write while retaining the
   employee-date unique index and conditional atomic clock-out. Cross-module protection is pending.
