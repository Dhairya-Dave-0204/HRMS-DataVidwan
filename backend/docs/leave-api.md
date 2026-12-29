# Employee Leave API - Stages 10C through 10E

Use Bearer authentication. Routes return Cache-Control no-store and reject unsupported query parameters.
The server takes the employee identity from the authenticated user. No employee selector is accepted.

| Method and path | Permission | Success |
| --- | --- | --- |
| GET /api/v1/leaves/types | LEAVE_READ_OWN | 200 policy and defaults, no body required |
| POST /api/v1/leaves/preview | LEAVE_CREATE_OWN | 200 advisory calculation including conflicts |
| POST /api/v1/leaves | LEAVE_CREATE_OWN | 201 committed pending request |
| GET /api/v1/leaves/balances | LEAVE_READ_OWN | 200 annual balances |
| GET /api/v1/leaves | LEAVE_READ_OWN | 200 history |
| GET /api/v1/leaves/:id | LEAVE_READ_OWN | 200 owned details |
| PATCH /api/v1/leaves/:id/cancel | LEAVE_CANCEL_OWN | 200 cancellation |

Both POSTs require application/json with exactly these five fields.

~~~json
{"leaveType":"CASUAL","startDate":"2027-01-04","endDate":"2027-01-04","durationType":"FIRST_HALF","reason":"Personal commitments."}
~~~

Use exact codes below and a string reason of 5 to 500 characters after trimming.
Use real YYYY-MM-DD dates in ascending order. Half days require identical dates.
One operation timestamp fixes today in Asia/Kolkata across retries. Calendar arithmetic uses UTC
midnight date keys. Both endpoints must be from today through today + 365 days inclusive,
within one calendar year and at most 30 calendar days inclusive. Start on or after the
employee's leaveStartDate, independent of attendanceStartDate.

## Response examples

Success wraps data with success true, statusCode and message. Examples show the data property
for a calendar with no holiday on January 4 and an existing annual allocation of ten days.

### Types

~~~json
{
  "timezone":"Asia/Kolkata","leaveCycle":"CALENDAR_YEAR",
  "leaveTypes":[
    {"code":"CASUAL","name":"Casual Leave","isPaid":true,"annualEntitlementDays":10},
    {"code":"SICK","name":"Sick Leave","isPaid":true,"annualEntitlementDays":5},
    {"code":"EARNED","name":"Earned Leave","isPaid":true,"annualEntitlementDays":5},
    {"code":"UNPAID","name":"Leave Without Pay","isPaid":false,"annualEntitlementDays":null}
  ],
  "durationTypes":["FULL_DAY","FIRST_HALF","SECOND_HALF"],
  "policy":{"maxAdvanceDays":365,"maxRequestCalendarDays":30,"allowHalfDay":true,
    "allowBackdatedRequests":false,"allowCrossYearRequests":false,"sandwichPolicy":false}
}
~~~

### Preview

~~~json
{
  "leaveType":"CASUAL","year":2027,"startDate":"2027-01-04","endDate":"2027-01-04",
  "durationType":"FIRST_HALF","isPaid":true,"calendarDays":1,"chargeableDays":0.5,
  "chargeableDates":[{"date":"2027-01-04","durationType":"FIRST_HALF","days":0.5}],
  "excludedDays":[],"balance":{"allocatedDays":10,"reservedDays":0,"consumedDays":0,
    "availableDays":10,"availableAfterSubmissionDays":9.5},
  "canApply":true,"conflicts":[],"timezone":"Asia/Kolkata","serverTime":"2026-12-29T05:00:00.000Z"
}
~~~

### Submission

~~~json
{
  "request":{"id":"677000000000000000000001","status":"PENDING","reason":"Personal commitments.",
    "leaveType":"CASUAL","year":2027,"startDate":"2027-01-04","endDate":"2027-01-04",
    "durationType":"FIRST_HALF","isPaid":true,"totalDays":0.5,
    "chargeableDates":[{"date":"2027-01-04","durationType":"FIRST_HALF","days":0.5}],
    "createdAt":"2026-12-29T05:01:00.000Z","updatedAt":"2026-12-29T05:01:00.000Z"},
  "balance":{"leaveType":"CASUAL","year":2027,"allocatedDays":10,
    "reservedDays":0.5,"consumedDays":0,"availableDays":9.5}
}
~~~

## Decisions and failures

Preview writes nothing and provides no hold. Conflicts set canApply false and suppress the
projected balance. Submission repeats all checks and returns 409 with conflicts in errors.
Each entry contains code and message. Overlaps also include requestId, date, durationType
and status. Attendance conflicts include date.

- BACKDATED_REQUEST, ADVANCE_LIMIT_EXCEEDED, CROSS_YEAR_REQUEST, REQUEST_DURATION_EXCEEDED,
  LEAVE_NOT_CONFIGURED and LEAVE_ELIGIBILITY_NOT_STARTED stop enumeration. Chargeable days
  and balance are null, with empty date lists.
- Exclude HOLIDAY before WEEKLY_OFF, once per date, with no sandwich charging. Workdays
  are Monday through Friday. Each full day costs two integer units and each half one.
  NO_CHARGEABLE_DATES returns zero days and skips downstream checks.
- OVERLAPPING_LEAVE compares actual chargeable slots across all types for this employee's
  PENDING and APPROVED requests. Full days intersect either half. Opposite halves coexist.
- ATTENDANCE_EXISTS blocks full days with any attendance on a charged date.
- BALANCE_NOT_PROVISIONED and INSUFFICIENT_BALANCE prevent paid submission.
  Use the stored allocation for the requested year and type less reserved and consumed.
  Never create missing balances. UNPAID skips balance access and returns null.

Other failures include 400 invalid input, 401 authentication, 403 permission, 404 missing employee,
413 oversized payload, 415 unsupported media, 500 integrity or unexpected failure and
503 unavailable database or transaction service. Errors have success false and data null.

## Transaction and remaining work

Submission uses one session and sequential operations with snapshot reads and majority writes.
Read the employee version and conditionally increment it before eligibility and calendar checks.
Match missing legacy fields by absence, reject malformed or exhausted versions and use the
updated employee. This common write covers unpaid and different paid types alike.
Repeat holiday, active slot, attendance and applicable balance reads in the session.
Validate the pending document and snapshot paid status, timezone, units per day, working days,
sandwich rule and maximum range. Match balance identity and all three checked counters,
increment reserved units only and verify the result. Save the request in the same transaction.
Abort rolls back all three writes. The driver handles transient retries and commit retries.
An unresolved commit result requires reconciliation before resubmission. Never assume an abort
on an ambiguous result. End the session on exit.

## Annual balances and history

GET /balances accepts only year. GET / accepts year, status, leaveType, page and limit.
These paths are relative to /api/v1/leaves. Both default to the current Asia/Kolkata year.
Use a single four-digit year from 1000 through 9999. Duplicate, bracketed, empty and
unknown parameters fail with 400. Historical reads and pending cancellation remain available
with absent or future eligibility. A missing Employee yields 404.

Balances include year, timezone, eligibility (leaveStartDate or null and isConfigured),
balances in types order and summary. Each balance has leaveType, name, isPaid, isProvisioned,
allocatedDays, reservedDays, consumedDays and availableDays. One bounded query retrieves
actual historical allocations. Availability equals allocation less reservations and consumption.
Duplicate balances, invalid counters and unsafe totals fail with 500. Missing paid rows have
isProvisioned false and null counters. UNPAID has null provisioning and counters, and remains
subject to application rules. No balances are created. Example partial summary follows.

~~~json
{"isFullyProvisioned":false,"totalAllocatedDays":null,"totalReservedDays":null,
 "totalConsumedDays":null,"totalAvailableDays":null}
~~~

Complete summaries total the three paid types. History uses the stored entitlement year even
for requests submitted the previous December. Optional status accepts PENDING, APPROVED,
REJECTED or CANCELLED. Optional leaveType accepts one exact code from types. Page defaults
to 1 and limit to 20 (maximum 100). Require positive safe integers and a safe skip offset.

~~~json
{"year":2027,"requests":[],"pagination":{"page":1,"limit":20,"totalRequests":0,"totalPages":0}}
~~~

A page beyond the end returns actual totals and an empty list. Count and projected lean
find share Employee and filters. Concurrent changes can cause temporary pagination drift.
The existing employeeId, createdAt descending, _id descending index supports stable initial
ordering. Consider inserting year after employeeId only if measured scans justify a separately
approved index. The status and date index remains useful for overlap checks.

Each list item contains id, leaveType, year, startDate, endDate, durationType, totalDays,
historical isPaid, reason, status, createdAt, updatedAt, reviewedAt and cancelledAt.
GET /:id returns data.request with these fields plus stored chargeableDates and reviewRemarks.
Optional values are null. Reviewer and canceller identities remain private. Detail and cancel
require a 24-character hexadecimal ID and no query parameters. Both scope the lookup by
Employee and request ID. Missing and unowned requests produce the same 404.

## Lifecycle

PATCH /:id/cancel accepts no body or an empty JSON object. It returns data.request in detail
format and data.balance with updated paid counters, type and year or null for UNPAID.
Example selected cancellation fields follow.

~~~json
{"status":"CANCELLED","cancelledAt":"2027-01-03T06:00:00.000Z","reviewedAt":null,"reviewRemarks":null}
~~~

Only PENDING requests can transition. All terminal states are final. Replays return 409
LEAVE_REQUEST_NOT_PENDING. No automatic transitions or deletions occur.

| Operation | Result | Paid balance effect |
| --- | --- | --- |
| Owner cancellation | CANCELLED with authenticated actor and timestamp | Release stored reservation |
| Internal rejection | REJECTED with reviewer, timestamp and reason | Release stored reservation |
| Internal approval | APPROVED with reviewer, timestamp and optional remarks | Move reservation to consumed |

approveLeaveRequest and rejectLeaveRequest take an object with requestId, reviewerUserId and
reviewRemarks and return request and balance. These are internal services only. Future trusted
HR callers must check permission and organizational scope and derive reviewer identity from
authentication. An active User is required and alone confers no authority. Self-review fails
with SELF_REVIEW_NOT_ALLOWED. Trim remarks to validate 5 through 500 characters for rejection.
Approval allows up to 500, with omitted, null and blank values stored as null.

Past dates do not prevent transitions. Only approval rechecks current leave eligibility and
compares current working days and holidays over the original interval against every stored
date, duration and unit count. LEAVE_CALENDAR_CHANGED keeps the original request pending.
The original maximum duration and entitlement year apply. Exclude the target from active slot
checks. The Attendance compatibility rules below apply at preview, submission and approval.
Review is internal until HR authorization and organizational scope checks are implemented.

Every transition reuses the submission transaction and Employee version guard, including UNPAID.
Internal review first locates the Employee, then rereads the authoritative owned request
after coordination. Validate stored and proposed full documents. Preserve submission fields
and policy. Use the snapshot paid flag and original units, year and type. UNPAID skips balances.
A missing or short reservation fails with 500. Match all original counters before decrementing
reserved and, on approval only, incrementing consumed by the same amount. Approval preserves
availability even at zero. Verify counters, conditionally update only pending lifecycle metadata
and updatedAt by ID, Employee, status and stored terms, then verify the result. Failures roll
back all writes. Driver retries revalidate using the same captured event time.

## Attendance integration (Stage 10E)

GET /api/v1/attendance/today and successful POST clock-in and clock-out responses include
data.leave. GET /api/v1/attendance/history includes leave on every calendar entry.
It is null for no approved coverage. A single full-day charge produces one FULL_DAY segment.
One FIRST_HALF or SECOND_HALF produces HALF_DAY coverage. Opposite approved halves produce
FULL_DAY coverage in slot order. For example, mixed paid and unpaid halves appear as follows.

~~~json
{
  "coverage":"FULL_DAY","approvedDays":1,"paidDays":0.5,"unpaidDays":0.5,
  "segments":[
    {"leaveType":"CASUAL","durationType":"FIRST_HALF","days":0.5,"isPaid":true},
    {"leaveType":"UNPAID","durationType":"SECOND_HALF","days":0.5,"isPaid":false}
  ]
}
~~~

Only APPROVED requests contribute, using stored chargeableDates and snapshot paid status.
The range selects candidates, while stored charges determine coverage. No recalculation,
merging, entitlement adjustment or synthetic Attendance occurs. Overlapping approved slots,
invalid units or inconsistent recorded charges fail with 500. Coverage omits reasons, remarks,
reviewers, identifiers, raw snapshots, coordination fields and internal counters.

### Attendance compatibility for preview, submission and review

| Actual session | Full day or proposed second approved half | Single half |
| --- | --- | --- |
| None | Allowed | Allowed |
| Active or historical incomplete | Block | Block |
| Completed PRESENT | Block | Block |
| Completed HALF_DAY | Block | Allowed |
| Completed INSUFFICIENT_HOURS | Block | Allowed |

Full-day conflicts use ATTENDANCE_EXISTS. Incompatible half requests, including a proposed
second half with actual attendance, use HALF_DAY_ATTENDANCE_REVIEW_REQUIRED. Preview reports
conflicts, while submission and review reject with 409. Opposite pending halves may coexist.
A pending opposite half does not count as approved. Review rechecks eligibility, exact calendar,
active overlaps excluding the target, approved coverage, attendance and original reservation.

### Daily lifecycle and coordination

Eligibility, calendar restrictions and existing lifecycle states retain precedence.
On an eligible working day without attendance, full approved coverage leaves status
NOT_CLOCKED_IN and both actions disabled. The unavailableReason and 409 error detail code
are APPROVED_FULL_DAY_LEAVE. The message is "Clock-in is unavailable during approved full-day leave."
One approved half permits normal clock-in. Slots impose no time windows. Existing active sessions
can close on the same organization date even after eligibility, calendar or coverage changes.
Actual elapsed time, snapshot thresholds and lateness are unchanged. PRESENT and an approved
half can coexist without automatic refunds or negative absence.

Both clock operations use the same leaveCoordinationVersion conditional Employee increment
as all four Leave mutations. Each captures one timestamp outside the driver retry callback.
After coordination, sequential reads and the validated insert or guarded completion use the
same session. Duplicate inserts abort with a conflict on the employee/date unique key.
Failures abort the transaction. An ambiguous commit requires reconciliation without an
independent replay. No transaction fallback exists. GETs never write. Concurrent Holiday
administration remains outside the protocol and can race a calendar read.

Today uses one employee lookup and bounded attendance, holiday and approved request reads.
History uses one employee lookup plus one query per collection for the month, with date maps
in memory. The existing employee/status/start/end index supports the candidate query.
Leave evaluation uses its active-slot query for approved coverage too, plus one attendance
lookup over charged dates. No query plan has been measured. Check examined versus returned
documents on authorized representative fixtures before proposing additional indexes.

### Calendar and statistics

Classification precedence is actual session, NOT_ELIGIBLE, HOLIDAY, WEEKLY_OFF, ON_LEAVE
for full coverage, then ABSENT for past dates or PENDING otherwise. Open sessions remain
INCOMPLETE in the past and CLOCKED_IN today. ON_LEAVE is derived only. A single half
retains ABSENT or PENDING without attendance. Approved metadata and entitlement totals survive
later changes to holidays, weekdays and eligibility.

- onLeaveDays counts only ON_LEAVE classifications. Include it once in the totalDays reconciliation.
- approvedLeaveDays equals paidLeaveDays plus unpaidLeaveDays for all stored charges in the month.
  This includes future dates and dates with overriding calendar or actual classifications.
- uncoveredAbsenceDays sums max(0, 2 - worked units - approved units) divided by two.
  PRESENT contributes two work units, HALF_DAY one, and ABSENT, INSUFFICIENT_HOURS and
  ON_LEAVE zero. Include only past eligible working dates. Exclude current and future dates,
  holidays, weekly offs, ineligible dates, INCOMPLETE and CLOCKED_IN sessions. This partial
  administrative metric cannot infer morning or afternoon work from one session or determine payroll.
  Existing working-duration and classification counters retain their definitions.

### Stage 10G frontend requirements

Under frontend/src/employee/attendance, add ON_LEAVE to data/attendance.js with a label and
style for the calendar, legend and DayDetails. utils/calendar.js currently rejects unknown
classifications in validEntry, so a month containing ON_LEAVE fails validation. Keep it out
of finalized work classifications. Require null attendance and full leave for ON_LEAVE.
todaySnapshot tolerates the extra field. Validate nullable coverage, ordered segments,
paid/unpaid splits and totals in both response paths. The current metrics list ignores new
fields. Validate onLeaveDays as an integer and the other four as nonnegative half-day multiples.
Include onLeaveDays once when reconciling classification counts. Update ClockControls.jsx
with the unavailable reason and coverage display, retain server action flags, and refresh
today/history after conflicts. Show segments independently of attendance in DayDetails.jsx
and AttendanceCalendar.jsx. Extend AttendanceSummary.jsx with distinct classification,
entitlement and partial absence metrics. Add frontend contract fixtures and regression tests.
No frontend integration or live compatibility verification has been performed here.

## Pending replica-set verification

Use only a separately approved disposable replica set. Reset synthetic employee, calendar,
balances and version between cases. Start paired requests behind a barrier on separate sessions.
Read committed state independently after both settle.

1. Identical paid requests should yield one commit and one conflict.
2. Different paid types for one slot should reserve only the winning type.
3. Two overlapping unpaid requests should create one request and change no balance.
4. Paid and unpaid for one slot should reserve only if paid wins.
5. Separate dates individually affordable but jointly excessive should permit only one.
6. Opposite halves with sufficient funds should both commit and reserve one day total.
7. Inject failure after reservation before save. Expect unchanged state.
8. Inject failure after save before commit. Expect unchanged state.
9. Race two cancellations. Expect one release.
10. Race two approvals. Expect one conversion.
11. Race two rejections. Expect one release.
12. Race approval and cancellation. Expect one terminal outcome.
13. Race approval and rejection. Expect one terminal outcome.
14. Race cancellation and rejection. Expect one release.
15. Race same-slot application and cancellation. Only a released slot may be reused.
16. Race new application with balance release. Only committed funds may be spent.
17. Transition separate requests sharing a balance. Verify both deltas.
18. Transition across types. Verify independent counters.
19. Fail after release before transition. Expect rollback.
20. Fail after conversion before transition. Expect rollback.
21. Fail after transition before commit. Expect rollback.
22. Approve opposite halves concurrently. Verify both slots and one day total.
23. Race unpaid transitions. Verify single transition per request and unchanged paid balances.
24. Race clock-in and full-day approval in both orders. Exactly one can commit.
25. Race clock-in and second opposite-half approval. Forbid full coverage with a new clock-in.
26. Race clock-out and half-day approval. Recheck actual completion and classification on retry.
27. Race duplicate clock-ins. Verify one real session and one conflict.
28. Race duplicate clock-outs. Verify one completion, unchanged start and one conflict.
29. Inject transient conflicts and aborts after each clock write. Verify timestamp stability,
    full rollback and no independent replay on uncertain commit.
30. Trace session IDs for Employee, Attendance, Holiday, Leave and balance operations within
    each transaction. Confirm retry reads see competing commits and only successful writes advance
    coordination. Use exclusively separately authorized disposable replica-set fixtures.

Check no duplicate transition, release or conversion, overlapping active slots, orphan
reservation, missing terminal balance change, over-reservation or negative counter.
Verify one Employee increment per commit and no aborted writes. On consistent fixtures
without manual adjustments, reconcile each Employee, year and paid type. Reserved units
must equal summed PENDING units and consumed units must equal summed APPROVED units.
Aggregate counters cannot prove individual reservations. No production repair is performed.
Mocked tests cannot establish real database isolation. All replica-set cases remain pending.
