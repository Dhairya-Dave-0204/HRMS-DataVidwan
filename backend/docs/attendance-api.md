# Attendance API — current session and Stage 11E clock-out

Use the existing bearer token. Identity, organization date and operation time come from the
server. Responses are private (Cache-Control no-store). All examples below are JSON envelopes
from the isolated HTTP tests. Each example starts from its own fixture. For requests with a
body set Content-Type to application/json. Supply no query parameters.

## Read or start a session

POST /api/v1/attendance/clock-in retains the empty request and 201 response. The existing
calendar, eligibility, approved Leave and duplicate checks run as usual. For an enabled
organization the later of joiningDate and DWR_ROLLOUT_DATE determines the first eligible
date. Missing or invalid configuration blocks opening. An optional start or a start before
the boundary skips report storage and permission checks. Required starts check read, create,
update and submit own work-report permissions plus storage readiness. The server persists
the Boolean requiresWorkReport with Attendance. A legacy absent value means optional.

GET /api/v1/attendance/today requires ATTENDANCE_READ_OWN. It returns the usual date,
clock state, Leave coverage, policy, server time and actions. Example data.workReport for a
required draft follows.

~~~json
{"requiredForClockOut":true,"status":"DRAFT","reportId":"6b3b2048b8fc00c4e2e03b81","version":2,"requirementSatisfied":false}
~~~

NOT_REQUIRED covers optional and legacy sessions. NOT_STARTED means a successful scoped
lookup found no row. Both carry null reportId and version. DRAFT and SUBMITTED include
reportId and version. Only valid SUBMITTED evidence satisfies a required session. UNAVAILABLE
indicates unknown or inaccessible state, null identity/version and an unsatisfied requirement.
An active unavailable session sets canClockOut false and unavailableReason DWR_UNAVAILABLE.
Today is read-only. These hints can change before the POST. Re-read after clock-in.

## POST /api/v1/attendance/clock-out

ATTENDANCE_CREATE_OWN is mandatory. Required sessions also need WORK_REPORT_READ_OWN.
New content needs WORK_REPORT_SUBMIT_OWN and WORK_REPORT_CREATE_OWN for creation or
WORK_REPORT_UPDATE_OWN for finalizing a draft. Reuse checks read access. An authorized
administrator must restore missing grants or storage for a blocked session. Disabling
enforcement later only changes future starts.

Optional sessions accept an absent body or {}. Supplying workReport to such a session
returns 409. A required session accepts an absent body or {} only with verified submitted
evidence. A nonempty request has exactly one workReport object. Send reportId and expectedVersion
as explicit nulls when expecting absence. For existing reports send the 24-hex ID and a
nonnegative safe integer public version. Send either the complete four-section final form
or just the two reference fields for existing submitted evidence. Draft finalization replaces
all sections, so send the intended final strings including explicit empty strings.
Every section accepts at most 2,000 JavaScript string units before trimming. One section
must contain nonblank text. Express accepts up to 64 KiB (65,536 UTF-8 bytes) of JSON on
POST /api/v1/attendance/clock-out. Count the serialized envelope, including escapes. A larger
body returns 413 before report validation. Clock-in retains the 16 KiB limit.
Reject client identity, policy, lifecycle, feedback, dates, times and statistics.

The success message and Attendance fields are preserved. data.workReport.operation describes
the committed outcome. The nested report is a summary. Only the first two submission paths
write DWR. Each of these sets submittedAt equal to clockOutAt. Existing evidence keeps its
original timestamp and public revision, including manager feedback.

### Legacy or optional

POST /api/v1/attendance/clock-out

Send an empty HTTP body.

HTTP 200

~~~json
{"statusCode":200,"data":{"date":"2027-01-04","leave":null,"timezone":"Asia/Kolkata","dayType":"WORKING_DAY","isEligible":true,"status":"COMPLETED","canClockIn":false,"canClockOut":false,"unavailableReason":"ATTENDANCE_COMPLETED","attendance":{"id":"6b3b2048b8fc00c4e2e03b7a","clockInAt":"2027-01-04T04:30:00.000Z","clockOutAt":"2027-01-04T11:30:00.000Z","workingDurationSeconds":25200,"classification":"PRESENT","isLate":false},"policy":{"expectedClockIn":"10:00","expectedClockOut":"17:00","fullDayMinimumSeconds":25200,"halfDayMinimumSeconds":10800,"lateGraceMinutes":15},"serverTime":"2027-01-04T11:30:00.000Z","workReport":{"requiredForClockOut":false,"requirementSatisfied":false,"operation":"NOT_REQUIRED","report":null,"status":"NOT_REQUIRED","reportId":null,"version":null}},"message":"Clock-out successful.","success":true}
~~~

### Create and submit

POST /api/v1/attendance/clock-out

~~~json
{"workReport":{"reportId":null,"expectedVersion":null,"completedTasks":"done","ongoingActivities":"done","pendingWork":"done","challenges":"done"}}
~~~

HTTP 200

~~~json
{"statusCode":200,"data":{"date":"2027-01-04","leave":null,"timezone":"Asia/Kolkata","dayType":"WORKING_DAY","isEligible":true,"status":"COMPLETED","canClockIn":false,"canClockOut":false,"unavailableReason":"ATTENDANCE_COMPLETED","attendance":{"id":"6b3b2048b8fc00c4e2e03b81","clockInAt":"2027-01-04T04:30:00.000Z","clockOutAt":"2027-01-04T11:30:00.000Z","workingDurationSeconds":25200,"classification":"PRESENT","isLate":false},"policy":{"expectedClockIn":"10:00","expectedClockOut":"17:00","fullDayMinimumSeconds":25200,"halfDayMinimumSeconds":10800,"lateGraceMinutes":15},"serverTime":"2027-01-04T11:30:00.000Z","workReport":{"requiredForClockOut":true,"requirementSatisfied":true,"operation":"CREATED_AND_SUBMITTED","report":{"id":"6b3b82b8b8fc00c4e2e03b82","reportDate":"2027-01-04","status":"SUBMITTED","version":0,"submittedAt":"2027-01-04T11:30:00.000Z"}}},"message":"Clock-out successful.","success":true}
~~~

### Finalize a draft

POST /api/v1/attendance/clock-out

~~~json
{"workReport":{"reportId":"6b3b2048b8fc00c4e2e03b89","expectedVersion":1,"completedTasks":"done","ongoingActivities":"done","pendingWork":"done","challenges":"done"}}
~~~

HTTP 200

~~~json
{"statusCode":200,"data":{"date":"2027-01-04","leave":null,"timezone":"Asia/Kolkata","dayType":"WORKING_DAY","isEligible":true,"status":"COMPLETED","canClockIn":false,"canClockOut":false,"unavailableReason":"ATTENDANCE_COMPLETED","attendance":{"id":"6b3b2048b8fc00c4e2e03b8a","clockInAt":"2027-01-04T04:30:00.000Z","clockOutAt":"2027-01-04T11:30:00.000Z","workingDurationSeconds":25200,"classification":"PRESENT","isLate":false},"policy":{"expectedClockIn":"10:00","expectedClockOut":"17:00","fullDayMinimumSeconds":25200,"halfDayMinimumSeconds":10800,"lateGraceMinutes":15},"serverTime":"2027-01-04T11:30:00.000Z","workReport":{"requiredForClockOut":true,"requirementSatisfied":true,"operation":"FINALIZED_DRAFT","report":{"id":"6b3b2048b8fc00c4e2e03b89","reportDate":"2027-01-04","status":"SUBMITTED","version":2,"submittedAt":"2027-01-04T11:30:00.000Z"}}},"message":"Clock-out successful.","success":true}
~~~

### Reuse a submitted report

POST /api/v1/attendance/clock-out

~~~json
{"workReport":{"reportId":"6b3b2048b8fc00c4e2e03b91","expectedVersion":1}}
~~~

HTTP 200

~~~json
{"statusCode":200,"data":{"date":"2027-01-04","leave":null,"timezone":"Asia/Kolkata","dayType":"WORKING_DAY","isEligible":true,"status":"COMPLETED","canClockIn":false,"canClockOut":false,"unavailableReason":"ATTENDANCE_COMPLETED","attendance":{"id":"6b3b2048b8fc00c4e2e03b92","clockInAt":"2027-01-04T04:30:00.000Z","clockOutAt":"2027-01-04T11:30:00.000Z","workingDurationSeconds":25200,"classification":"PRESENT","isLate":false},"policy":{"expectedClockIn":"10:00","expectedClockOut":"17:00","fullDayMinimumSeconds":25200,"halfDayMinimumSeconds":10800,"lateGraceMinutes":15},"serverTime":"2027-01-04T11:30:00.000Z","workReport":{"requiredForClockOut":true,"requirementSatisfied":true,"operation":"ALREADY_SUBMITTED","report":{"id":"6b3b2048b8fc00c4e2e03b91","reportDate":"2027-01-04","status":"SUBMITTED","version":1,"submittedAt":"2027-01-04T04:00:00.000Z"}}},"message":"Clock-out successful.","success":true}
~~~

### Reuse without a body

POST /api/v1/attendance/clock-out

Send an empty HTTP body.

HTTP 200

~~~json
{"statusCode":200,"data":{"date":"2027-01-04","leave":null,"timezone":"Asia/Kolkata","dayType":"WORKING_DAY","isEligible":true,"status":"COMPLETED","canClockIn":false,"canClockOut":false,"unavailableReason":"ATTENDANCE_COMPLETED","attendance":{"id":"6b3b2048b8fc00c4e2e03b9a","clockInAt":"2027-01-04T04:30:00.000Z","clockOutAt":"2027-01-04T11:30:00.000Z","workingDurationSeconds":25200,"classification":"PRESENT","isLate":false},"policy":{"expectedClockIn":"10:00","expectedClockOut":"17:00","fullDayMinimumSeconds":25200,"halfDayMinimumSeconds":10800,"lateGraceMinutes":15},"serverTime":"2027-01-04T11:30:00.000Z","workReport":{"requiredForClockOut":true,"requirementSatisfied":true,"operation":"ALREADY_SUBMITTED","report":{"id":"6b3b2048b8fc00c4e2e03b99","reportDate":"2027-01-04","status":"SUBMITTED","version":1,"submittedAt":"2027-01-04T04:00:00.000Z"}}},"message":"Clock-out successful.","success":true}
~~~

## Failure and reconciliation

Only the operation timestamp captured by the server counts. A form opened at 16:45 and
confirmed at 17:00 accrues time through 17:00. Use Asia/Kolkata for today's identity.
A request first received after midnight cannot complete yesterday's incomplete record.
A retry inside a transaction accepted before midnight uses its original day and instant.
The existing snapshot governs classification, whole elapsed seconds and arrival lateness.
The current full and half thresholds are 25,200 and 10,800 seconds.

| HTTP | Interpretation and response |
| --- | --- |
| 400 | Invalid input including DWR_INVALID_REPORT_CONTENT, unknown fields, invalid reference or blank content. Correct the request. |
| 401 / 403 | Authenticate again or restore grants. DWR_CLOCK_OUT_PERMISSIONS_REQUIRED blocks the combined workflow. |
| 404 | Employee missing or DWR_REPORT_NOT_FOUND for absent, foreign or wrong-date references. |
| 409 | DWR_CLOCK_OUT_CONFIGURATION_INVALID at clock-in, DWR_REQUIRED_FOR_CLOCK_OUT, DWR_ALREADY_EXISTS, DWR_ALREADY_SUBMITTED, DWR_CLOCK_OUT_STATE_CONFLICT or DWR_VERSION_CONFLICT. Also covers ordinary duplicate, missing, inconsistent or completed sessions. Refresh the authoritative state. |
| 413 / 415 | Reduce encoded size or use application/json. |
| 500 | Stored integrity fault or unexpected persistence error. Preserve the form and investigate. |
| 503 | DWR_STORAGE_NOT_READY or unavailable transaction infrastructure. Reconcile before acting. |

Example of the standard mandatory rejection when evidence is absent

~~~json
{"statusCode":409,"data":null,"message":"DWR_REQUIRED_FOR_CLOCK_OUT","success":false,"errors":[{"code":"DWR_REQUIRED_FOR_CLOCK_OUT"}]}
~~~

After a network interruption, 409, timeout or uncertain commit, keep unsaved input and fetch
GET /api/v1/attendance/today plus GET /api/v1/work-reports/today. Compare the session ID,
organization date, status, report ID and public version. Use GET /api/v1/work-reports/:id
for a known report after midnight or to reconcile feedback. Completed Attendance with a
satisfied requirement is success. If still active, resolve stale content with the employee,
then use the refreshed ID and version on explicit confirmation. A prior-day open record needs
separate resolution. A repeated committed clock-out returns the existing completion conflict.
There is no request replay key. Reconciliation is necessary even when the server timed out.

## Future employee UX

The current frontend sends a bodyless POST. Keep enforcement off during normal use.
Stage 11G should fetch Attendance today, open confirmation, then load DWR today when required.
Reuse the DWR editor with a blank form or the latest draft. Skip editing submitted evidence.
The requiresClockOutSubmission hint can remain true after ordinary eligibility changes.
Availability for standalone saving and submission is separate. A cancellation must only close
the form. Keep the timer running and preserve form content during conflicts. Disable duplicate
submission and send one request. Refresh both today endpoints and affected Attendance history.
Stop the timer only after confirmed completion. Keep the standalone page for routine drafts
and historical submissions.
