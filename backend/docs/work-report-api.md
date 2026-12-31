# Employee work report API — Stage 11C

All routes under /api/v1/work-reports use Bearer authentication, additive permissions and
Cache-Control: no-store. Employee identity comes from the authenticated user. Mutations
expect application/json, reject query keys and return { report } in the standard ApiResponse.

| Method and path | Permission (work-report:*:own) | Input | Success |
| --- | --- | --- | --- |
| GET /today | read | no body or query | 200 date, report, eligibility, actions and server time |
| POST / | create | reportDate plus optional sections | 201 DRAFT at version 0 |
| PATCH /:id | update | version and at least one section | 200 updated DRAFT |
| POST /:id/submit | submit | version only | 200 SUBMITTED |

For example POST {"reportDate":"2027-01-04","completedTasks":"Reviewed payroll tests."},
PATCH {"version":0,"challenges":"Awaiting feedback."}, then submit {"version":1}.
Sections are completedTasks, ongoingActivities, pendingWork and challenges. Omission on
PATCH preserves a field. An empty string clears it. Surrounding whitespace is trimmed.
The limit is 2000 characters per section. Submission requires one nonblank section.
Clients receive id, canonical reportDate, sections, status, version, submittedAt, createdAt,
updatedAt and nullable managerFeedback containing only remarks and reviewedAt.

## Calendar and availability

Use actual employee joiningDate and optional DWR_ROLLOUT_DATE. The later calendar date is
the first eligible date. A missing rollout or joining date disables writes. Invalid stored
personnel data is an integrity error. Capture one server operation time and reuse it across
driver retries. submittedAt records acceptance time. The organization date is Asia/Kolkata
and is stored as a UTC-midnight date label. Today and three preceding calendar dates
are in range. Holiday takes precedence over weekly off. The approved Leave coverage service
blocks a full day including two approved opposite halves. Single halves can report.
Pending, rejected and cancelled requests contribute no approved coverage.

GET /today preserves an existing report's status even if later calendar changes block
mutations. It returns configuration, effective start, eligibility, dayType, approved days,
Attendance status, create/update/independent submission flags, reasons, limits and serverTime.
Permissions and storage readiness constrain all action flags. An eligible empty draft can
show the submit action and still fail content validation. No report or Attendance is created
by reading. Active Attendance today permits draft work and blocks independent submission.
Completed sessions and missing Attendance permit reporting. A historical incomplete session
is left open. Previously submitted evidence survives later clock-in.

## Transactions and errors

Each mutation uses the existing employee coordination increment and snapshot/majority
transaction. After acquiring coordination, sequential session-bound reads evaluate ownership,
lifecycle, version, rollout, joining date, date window, holiday, weekday, approved coverage
and Attendance. Independently submitting during an active session conflicts before content
validation. Conditional updates match report ID, employee, DRAFT and expected __v and
increment __v exactly once. Re-read the public state after a conflict or uncertain response.
The driver handles retries. The service never replays an entire ambiguous operation independently.

400 covers invalid input and DWR_EMPTY_REPORT. 401/403 cover authentication and permission.
An unknown or foreign report returns the same 404. 413/415 cover size and media type.
409 reasons include DWR_NOT_CONFIGURED, DWR_JOINING_DATE_MISSING, DWR_ELIGIBILITY_NOT_STARTED,
DWR_FUTURE_DATE, DWR_HISTORICAL_WINDOW_EXCEEDED, DWR_HOLIDAY, DWR_WEEKLY_OFF,
DWR_APPROVED_FULL_DAY_LEAVE, ACTIVE_ATTENDANCE_REQUIRES_CLOCK_OUT, DWR_ALREADY_EXISTS,
DWR_ALREADY_SUBMITTED and DWR_VERSION_CONFLICT. Business codes appear in errors[0].code.
503 with DWR_STORAGE_NOT_READY disables writes when metadata verification fails. Other
transaction availability errors return sanitized 503 responses. Unexpected integrity failures
return 500.

## Developer-controlled initialization

Review employee joining dates and explicitly choose a rollout date before enabling reporting.
Using a deliberately selected development database, run these commands from backend, reviewing
the dry run before each apply. Neither initializer is part of application startup.

~~~powershell
node src/scripts/provisionWorkReportPermissions.js --dry-run
node src/scripts/provisionWorkReportPermissions.js --apply
node src/scripts/provisionWorkReportPermissions.js --dry-run
node src/scripts/initWorkReports.js --dry-run
node src/scripts/initWorkReports.js --apply
node src/scripts/initWorkReports.js --dry-run
~~~

The metadata plan reports database, model collection, existing keys, missing definitions and
conflicts. Apply rejects incompatible metadata, creates a missing collection, then adds only
missing indexes. DDL can succeed partially. Inspect the reported state on failure and rerun
the plan. Resolve duplicates separately under explicit authorization. No automatic data repair.
Verify an empty missing/conflict list and ready=true. The approved indexes are unique
(employeeId ascending, reportDate descending) and nonunique (employeeId ascending, status
ascending, reportDate descending). Runtime inspection caches success for five seconds per
connection and database. Disconnect invalidates the entry. Failures are retried on the next
request. Coordinate external DDL during maintenance because changes can escape a cached check.

## Controlled verification and next stages

In an authorized disposable replica set verify physical indexes and duplicate-key enforcement.
Race duplicate creation, same-version edits, update vs submission, two submissions, submission
vs clock-in and Leave approval vs DWR writes. Read the persisted report, __v, employee coordination
version, Attendance and Leave after each race. Inject aborts and driver retries before commit,
and check that only committed changes survive. Offline fixture tests simulate these behaviours.

For current history and details see Stage 11D below. For combined submission see Stage 11E and the [Attendance guide](attendance-api.md).

## HTTP examples

Illustrative authenticated requests and standard JSON responses for one employee. Base path /api/v1/work-reports.

### GET /today

HTTP 200

~~~json
{
  "statusCode": 200,
  "data": {
    "date": "2027-01-04",
    "timezone": "Asia/Kolkata",
    "isConfigured": true,
    "effectiveStartDate": "2027-01-01",
    "isEligible": true,
    "dayType": "WORKING_DAY",
    "status": "NOT_STARTED",
    "attendanceStatus": "NOT_CLOCKED_IN",
    "approvedLeaveCoverage": {
      "days": 0
    },
    "canCreateDraft": true,
    "canUpdateDraft": false,
    "canSubmitIndependently": false,
    "unavailableReason": null,
    "independentSubmissionUnavailableReason": null,
    "report": null,
    "policy": {
      "maxSectionLength": 2000,
      "maxHistoricalDays": 3
    },
    "serverTime": "2027-01-04T04:30:00.000Z"
  },
  "message": "Today's work report retrieved successfully.",
  "success": true
}
~~~

### POST /

~~~json
{"reportDate":"2027-01-04","completedTasks":"Reviewed payroll tests."}
~~~

HTTP 201

~~~json
{
  "statusCode": 201,
  "data": {
    "report": {
      "id": "6a0000000000000000000001",
      "reportDate": "2027-01-04",
      "completedTasks": "Reviewed payroll tests.",
      "ongoingActivities": "",
      "pendingWork": "",
      "challenges": "",
      "status": "DRAFT",
      "version": 0,
      "submittedAt": null,
      "managerFeedback": null,
      "createdAt": "2027-01-04T04:30:00.000Z",
      "updatedAt": "2027-01-04T04:30:00.000Z"
    }
  },
  "message": "Work report draft created successfully.",
  "success": true
}
~~~

### PATCH /6a0000000000000000000001

~~~json
{"version":0,"challenges":"Awaiting feedback."}
~~~

HTTP 200

~~~json
{
  "statusCode": 200,
  "data": {
    "report": {
      "id": "6a0000000000000000000001",
      "reportDate": "2027-01-04",
      "completedTasks": "Reviewed payroll tests.",
      "ongoingActivities": "",
      "pendingWork": "",
      "challenges": "Awaiting feedback.",
      "status": "DRAFT",
      "version": 1,
      "submittedAt": null,
      "managerFeedback": null,
      "createdAt": "2027-01-04T04:30:00.000Z",
      "updatedAt": "2027-01-04T05:00:00.000Z"
    }
  },
  "message": "Work report draft updated successfully.",
  "success": true
}
~~~

### POST /6a0000000000000000000001/submit

~~~json
{"version":1}
~~~

HTTP 200

~~~json
{
  "statusCode": 200,
  "data": {
    "report": {
      "id": "6a0000000000000000000001",
      "reportDate": "2027-01-04",
      "completedTasks": "Reviewed payroll tests.",
      "ongoingActivities": "",
      "pendingWork": "",
      "challenges": "Awaiting feedback.",
      "status": "SUBMITTED",
      "version": 2,
      "submittedAt": "2027-01-04T06:00:00.000Z",
      "managerFeedback": null,
      "createdAt": "2027-01-04T04:30:00.000Z",
      "updatedAt": "2027-01-04T06:00:00.000Z"
    }
  },
  "message": "Work report submitted successfully.",
  "success": true
}
~~~


## Stage 11D employee history and details

Both GET routes require WORK_REPORT_READ_OWN, use the same authenticated employee scope as
today and return Cache-Control: no-store. Send a bearer token and omit the request body.
Only stored DRAFT and SUBMITTED documents appear. Missing dates have no synthetic records.
Read access survives changes to rollout, joining dates, calendars, Leave and Attendance.

### History

GET /api/v1/work-reports?year=2027&month=01&status=SUBMITTED&page=1&limit=20

~~~json
{
  "statusCode": 200,
  "data": {
    "year": 2027,
    "month": 1,
    "status": "SUBMITTED",
    "timezone": "Asia/Kolkata",
    "reports": [{
      "id": "6a0000000000000000000001",
      "reportDate": "2027-01-04",
      "status": "SUBMITTED",
      "version": 3,
      "submittedAt": "2027-01-04T11:30:00.000Z",
      "createdAt": "2027-01-04T06:00:00.000Z",
      "updatedAt": "2027-01-05T07:00:00.000Z",
      "hasManagerFeedback": true
    }],
    "pagination": {"page":1,"limit":20,"totalReports":1,"totalPages":1},
    "serverTime": "2027-01-06T04:30:00.000Z"
  },
  "message": "Work report history retrieved successfully.",
  "success": true
}
~~~

year defaults to the Kolkata year and accepts four digits 1000 through 9999. month accepts
1 through 12 including 01 through 09. status accepts exact DRAFT or SUBMITTED. Both omitted
filters return null in the response. page and limit are positive decimal integers without
leading zeros, default 1 and 20. The maximum limit is 100. Page and offset must be safe integers.
The year or month starts inclusively at UTC midnight and ends exclusively at the next boundary.
History sorts by reportDate descending. Empty results have zero pages. A page past the end
preserves the requested page and actual totals. Count and page are separate reads, so concurrent
changes may cause drift. The two existing employee-first indexes match the unfiltered and
status-filtered sorts. Only summary fields and the nested review time are selected. A draft
has submittedAt null. No per-row eligibility queries run.

### Owned details

GET /api/v1/work-reports/6a0000000000000000000001

~~~json
{
  "statusCode": 200,
  "data": {
    "report": {
      "id": "6a0000000000000000000001",
      "reportDate": "2027-01-04",
      "completedTasks": "Completed API integration.",
      "ongoingActivities": "",
      "pendingWork": "",
      "challenges": "",
      "status": "SUBMITTED",
      "version": 3,
      "submittedAt": "2027-01-04T11:30:00.000Z",
      "managerFeedback": {"remarks":"Good progress.","reviewedAt":"2027-01-05T07:00:00.000Z"},
      "createdAt": "2027-01-04T06:00:00.000Z",
      "updatedAt": "2027-01-05T07:00:00.000Z"
    },
    "availability": {
      "canUpdateDraft": false,
      "canSubmitIndependently": false,
      "unavailableReason": "DWR_ALREADY_SUBMITTED",
      "independentSubmissionUnavailableReason": "DWR_ALREADY_SUBMITTED"
    },
    "today": "2027-01-06",
    "timezone": "Asia/Kolkata",
    "serverTime": "2027-01-06T04:30:00.000Z"
  },
  "message": "Work report retrieved successfully.",
  "success": true
}
~~~

The static /today route precedes the ID route. Details accepts exactly 24 hexadecimal digits
and zero query parameters. The employee serializer returns managerFeedback null before review
and exposes only remarks and reviewedAt afterwards. Submitted reports skip calendar and readiness
lookups. Expired drafts retain DRAFT and return DWR_HISTORICAL_WINDOW_EXCEEDED. The two draft
actions require their own effective permissions. An active clock today blocks independent
submission alone. An incomplete historical session permits otherwise eligible submission.
Missing permissions can disable an action even with a null policy reason. Clients must check
the booleans. Unknown optional context returns DWR_AVAILABILITY_UNAVAILABLE with both actions
disabled. Missing indexes produce DWR_STORAGE_NOT_READY for otherwise eligible drafts.

400 covers unsupported input, repeated keys, malformed IDs and unsafe offsets. Authentication
and permission failures return 401 and 403. A missing Employee returns 404. Foreign and unknown
reports share the same 404. Invalid stored report data returns 500. Required database availability
failures return 503. A confirmed empty result remains a successful read.

## Stage 11E reconciliation

After a stale edit, another tab's submission, lost response or ambiguous commit, read the
owned details and compare the public version and status before retrying. Rediscover today's
identity through /today if needed. On the eventual combined write re-read the authoritative
report in the coordinated Attendance session. Reuse valid submitted evidence or conditionally
finalize the draft using the shared content rules and expected version. Preserve feedback
and serialize the resulting revision. Roll back both operations together on failure.

## Stage 11E report finalization during Attendance clock-out

The combined workflow uses [the existing Attendance clock-out endpoint](attendance-api.md).
The linked guide includes full request and response examples for optional completion, new
submission, replacement of the final draft content and both previously submitted forms.
Use the public version as expectedVersion. A reference-only request cannot finalize a draft.
All four sections form a complete replacement during finalization. Explicit ordinary draft
saving still supports partial updates. The server rejects submitted-content changes.
Independent submission remains blocked by an active session today regardless of the stored flag.

GET /api/v1/work-reports/today keeps its established serializer and availability rules.
The additive data.requiresClockOutSubmission is true while an active required session still
needs finalization. It becomes false for existing submitted evidence or an inactive session.
Use Attendance today for authoritative availability and the session requirement. If metadata
or lookup fails, UNAVAILABLE must never be interpreted as NOT_STARTED. After a stale response
reload Attendance today, DWR today and the scoped details by ID. Manager feedback increments
the report version. Re-reading an already submitted document during clock-out leaves its
version, review and timestamps intact.

Example data extensions on the two reads for an active required session with a draft

~~~json
{"workReport":{"requiredForClockOut":true,"status":"DRAFT","reportId":"6b3b2048b8fc00c4e2e03b89","version":1,"requirementSatisfied":false}}
~~~

~~~json
{"requiresClockOutSubmission":true}
~~~

A newly created submission starts at version zero. A finalized draft advances once.
Only a same-day required active session can finalize after ordinary reporting eligibility
changes. Ordinary work report creation, editing, history, details and feedback retain their
existing boundaries. No DWR-only request can complete Attendance. See the
[rollout and database verification plan](work-report-foundation.md).
