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

Stage 11D can reuse the serializer and indexes for bounded owned history and detail queries.
For Stage 11E extract session-bound submission into the combined clock-out transaction. Share
one accepted timestamp and employee coordination update, reuse existing submitted evidence,
validate active-session exceptions and abort both writes on failure. Future feedback writers
must participate in report versioning. Existing clock-out remains bodyless in Stage 11C.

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

