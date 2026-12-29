# Employee Leave API - Stage 10C

Use Bearer authentication. Routes return Cache-Control no-store and reject all query parameters.
The server takes the employee identity from the authenticated user. No employee selector is accepted.

| Method and path | Permission | Success |
| --- | --- | --- |
| GET /api/v1/leaves/types | LEAVE_READ_OWN | 200 policy and defaults, no body required |
| POST /api/v1/leaves/preview | LEAVE_CREATE_OWN | 200 advisory calculation including conflicts |
| POST /api/v1/leaves | LEAVE_CREATE_OWN | 201 committed pending request |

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

Stages 10D and 10E still need review decisions, cancellation and balance transitions,
half-day working-hour and attendance compatibility, and coordination with concurrent attendance
writes. Pending requests do not block clock-in. Calendar and attendance writers currently do
not share the employee coordination protocol, so their concurrent changes can escape the snapshot.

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

For every case verify no overlapping active slots, orphan requests or reservations,
unchanged consumption, exact nonnegative availability and a version increment only per commit.
Mocked tests cannot establish these database guarantees.
