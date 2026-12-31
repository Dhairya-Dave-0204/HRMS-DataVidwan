# Daily Work Report foundation

Employee.joiningDate is an optional canonical UTC-midnight Date. The preceding Employee schema
had only Attendance and Leave eligibility dates. Missing or invalid joining dates block normal
reporting. Never infer employment dates from account creation or either eligibility date.
Existing employees require no schema migration. Obtain verified personnel dates through a
separately authorized administrative process before enabling reporting for them.

## Developer rollout checklist

1. Select the rollout date explicitly. DWR_ROLLOUT_DATE accepts a real YYYY-MM-DD (example
   2027-01-01). Absent or empty means unconfigured. A malformed configured value fails startup.
2. Confirm employee joining dates and use the later of joining and rollout. Compare canonical
   calendar dates to today in Asia/Kolkata. Allow today and three preceding calendar dates inclusive.
3. From backend, run the dedicated development-only permission plan manually:
   `node src/scripts/provisionWorkReportPermissions.js --dry-run`. Review the missing entries.
   Apply with `node src/scripts/provisionWorkReportPermissions.js --apply`. Repeat the plan to
   verify an empty list. This uses the existing isolated CLI connection and adds to the system
   EMPLOYEE role via $addToSet. Existing assignments and additional permissions are preserved.
   HR_ADMIN and SUPER_ADMIN require baseline EMPLOYEE membership under existing assignment rules.
4. Before application writes, separately inspect the target collection for duplicates and arrange
   controlled creation and verification of the two declared indexes. Model autoIndex and autoCreate
   are disabled. Validate duplicate-key behaviour, parallel writes and query plans in isolated storage.
5. Before mandatory clock-out, verify Attendance read/create and work-report read/create/update/submit
   on every affected user's effective permissions. Resolve mismatches before enabling the workflow.

## Storage and ownership

DailyWorkReport has immutable employeeId (Employee) and reportDate (an organization date stored
at UTC midnight), timestamps and status. The unique employeeId ascending, reportDate descending
index supports direct ownership lookup and deterministic daily history. The second index adds
status between employeeId and descending reportDate for filtered history. Date is unique within
one employee. Future manager queries need bounded authorized employee scope and measured plans.

DRAFT defaults to four empty strings. completedTasks, ongoingActivities, pendingWork and challenges
accept trimmed strings up to 2000 characters each. SUBMITTED requires at least one nonblank section
and a server-assigned submittedAt on or after the start of the local report date. Keep actual
submission time even for historical reports. Optional managerFeedback requires remarks (1–500
trimmed characters), reviewedBy (User) and reviewedAt at or after submission. Drafts cannot hold
submission or review metadata. Future reviewers need permission, verified identity and reporting
relationship or authorized organizational scope. Feedback preserves SUBMITTED status.

Document validation and optimistic concurrency protect ordinary document saves. Stage 11C must
allowlist employee input, derive identity and timestamps, load full documents, validate final state
and condition draft updates on owner, status and expected version. Query updates, replacements,
bulk and raw writes can bypass document hooks. Handle duplicate daily creation deterministically.
Employee endpoints must never accept feedback. Draft deletion, reopening, revisions and uploads
are outside scope.

## Calendar and later integration

Reuse existing Holiday and Attendance calendar helpers (Monday–Friday) and Leave coverageForDay.
Holiday, weekly off or full approved coverage including opposite halves blocks normal reporting.
One approved half is compatible. Pending, rejected and cancelled requests do not contribute.
Attendance classification or absence of an Attendance row does not decide eligibility.
Derive NOT_STARTED, DRAFT, SUBMITTED, MISSING, NOT_REQUIRED, NOT_ELIGIBLE and PENDING on read.
Only DRAFT and SUBMITTED are stored. Do not materialize missing days.

Stage 11E joins reports to Attendance by employee and organization date. An active session permits
drafts and requires finalization through clock-out. Under one shared session and employee
coordination update, validate and submit the report and complete Attendance with authoritative
server time. Time spent writing counts as attendance. Reuse an existing valid submission unchanged.
Closing the form leaves the session open. Permit completion for the active session date after a
calendar or eligibility change. Preserve pre-rollout sessions and historical incomplete records.
Historical submission never completes them. No backfill is required.

Test parallel draft creation, update versus submission, standalone submission versus clock-in,
duplicate clock-out, rollback on either write, existing submission reuse, Leave approval races
and changing calendar eligibility. Actual concurrency and index verification remain pending.
Stage 11G can integrate the existing employee DWR page, read-gated route/sidebar and dashboard
widget. The current create control already uses the create permission.

## Stage 11B verification

11 new offline tests exercise policy, window, eligibility, document invariants, indexes and
additive provisioning. Full backend suite 326 passed, auth checks 28 passed, frontend suite
83 passed (437 distinct checks). Database validation remains developer-controlled.

## Stage 11D initial manager feedback

Internal import from src/modules/workReports/feedback.js

~~~js
await recordInitialManagerFeedback({
  reportId, employeeId, reviewerUserId, remarks, session
});
~~~

The future administrative caller must authorize the specific reviewer and employee
relationship or permitted organization scope, including any self-review restrictions.
Pass trusted IDs and a string of 1–500 characters after trimming. The operation checks
an ACTIVE User as an identity integrity condition. Authorization belongs to the caller.
The server captures reviewedAt once before retries. It must be at least submittedAt.
Historical submissions can receive initial feedback regardless of employee eligibility.
The result is { report } using the public employee serializer. A supplied transaction
may still abort after the result is produced. Publish the result only after commit.

When session is omitted the operation verifies the existing five-second storage readiness
policy, opens the existing snapshot/majority transaction, resolves Employee by _id and
acquires leaveCoordinationVersion. When passing a session, the caller must first establish
readiness outside the transaction and acquire the same employee coordination in that
active transaction. The operation checks readiness, requires an active transaction and
reuses it for all dependent reads and the conditional write. Propagate every failure
out of the transaction callback so the driver can retry or abort. Keep authorization
checks authoritative across retries and defer notifications until commit.

The service validates the stored submission, full candidate and returned record. It matches
employee, report ID, SUBMITTED status, existing __v and null or absent managerFeedback.
It sets only the feedback subdocument, allows Mongoose to update updatedAt, and increments
__v once. The public version includes this revision. Original content, date, creation and
submission timestamps and identity stay locked. Concurrent losers must reconcile the
conflict. This operation supports one review for the lifetime of the report.

| Internal failure | Status |
| --- | --- |
| DWR_INVALID_FEEDBACK including time before submission | 400 |
| Missing employee or scoped report, DWR_REVIEWER_NOT_FOUND (also inactive) | 404 |
| DWR_FEEDBACK_REQUIRES_SUBMITTED_REPORT, DWR_FEEDBACK_ALREADY_EXISTS, DWR_VERSION_CONFLICT | 409 |
| Invalid stored report or failed persisted invariants | 500 |
| DWR_STORAGE_NOT_READY, DWR_TRANSACTION_REQUIRED or transaction unavailable | 503 |

History and detail use WORK_REPORT_READ_OWN. See [employee API guide](work-report-api.md)
for examples, permissions and the existing setup sequence. Year and month queries use the
existing dailyworkreports indexes. The history summary projects managerFeedback.reviewedAt
to indicate presence. Full serialization returns remarks and reviewedAt only. An expired
draft stays a draft. Derive reporting compliance separately in a later reporting module.

## Deferred verification

Stage 11F setup requires verified joining dates, a chosen rollout, the intended development
database, effective permissions and the existing DWR initialization and inspection procedure.
Inspect both physical indexes and use explain on representative employee/date and
employee/status/date filters with descending dates and bounded pages. Check examined keys
and documents, blocking sorts and concurrent count/page drift. Verify simultaneous initial
reviews, conditional misses, duplicate prevention, driver retries, session rollback and
the final persisted version on authorized isolated infrastructure. Offline fixtures exercise
service decisions and simulated transaction outcomes. Physical plans and write conflicts
remain pending.

For Stage 11E reuse the owned lookup, content and public version checks, conditional DRAFT
finalization, serializer, storage check and employee coordination. Keep Attendance and
submission in one transaction. A stale public version can reflect a review. Fetch current
details and reconcile existing submitted evidence before deciding whether a retry is needed.
