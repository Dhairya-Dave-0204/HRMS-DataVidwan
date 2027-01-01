# Daily Work Report • Stage 11G

## Employee workflow

Open Dashboard → Daily Work Report. The dashboard reads today's status separately from the other cards and links to the existing route. The editor, report dialog, history and attendance form use the existing design tokens. A report belongs to the authenticated employee. There is no employee selector. Read access gates the page and dashboard card. Creation, editing and independent submission require their respective own permissions and the API's action flags. The server checks historical creation eligibility at save when there is no record to inspect.

The server supplies the organization date in Asia/Kolkata. Today and the preceding three calendar dates are selectable. Monthly lookup checks up to two pages of 20 summaries before treating a date as empty, then retrieves the matching record. Failed lookup blocks creation until resolved. Each section accepts 2,000 UTF-16 units. An empty draft is allowed. Final content requires one nonblank section.

Save Draft creates the record explicitly. Editing sends the version and changed fields, including empty strings for cleared fields. Independent submission requires a saved draft and confirmation. Save pending changes first, then submit the server-returned version only if the content still matches. Active Attendance blocks today's independent submission. Submitted details are read-only. History filters reset the page and use server pagination. Details display the four sections, timestamps and manager remarks and review time without reviewer identity. Eligible drafts can reopen from details.

The editor keeps unsaved text in component memory. Report selection, reload of conflicting content and dialog cancellation prompt before discarding edits. A dirty form warns on browser unload. The page's own navigation links check for edits. Global sidebar and browser history navigation can bypass these prompts. Save before leaving. Background refresh compares the saved ID, status and version with local state. After an ambiguous write, check the current record before retrying. A failed final submission can leave a confirmed draft. Compare conflicting text and explicitly reload before reapplying changes. The app never automatically replays a report mutation.

## Integration map and API

All paths use the existing authenticated client under /api/v1. Source paths below are relative to frontend/src/employee.

- daily-work-report/DailyWorkReport.jsx owns selection and refresh. hooks/useWorkReport.js scopes and cancels reads, refreshes on focus, visibility and IST rollover, and handles unload warnings. Account and permission changes remount the editor and Attendance workflow. No report content goes into browser storage. The demo dataset, attachment helpers and obsolete export file were removed. Calendar tasks are separate.
- components/ReportSummary.jsx shows today's state. ReportEditor.jsx owns save and confirmation. ReportForm.jsx supplies the four fields and read-only content. ReportHistory.jsx uses the employee pagination control. ReportDialog.jsx wraps a native modal. utils/reports.js handles dates, validation, field changes, permission checks, status and safe errors.
- services/workReportService.js exposes getTodayWorkReport (GET /work-reports/today), getWorkReportHistory (GET /work-reports with year, month, status, page, limit), getWorkReportById (GET /work-reports/:id) and lookupReport. createWorkReport posts reportDate and four fields to /work-reports. updateWorkReport patches /work-reports/:id with version and changes. submitWorkReport posts version to /work-reports/:id/submit. Reads accept AbortSignal.
- attendance/Attendance.jsx, ClockControls.jsx and useTodayAttendance.js retain confirmation, live duration and calendar refresh. ClockOutWorkReport.jsx reuses the editor fields. useReportClockOut.js coordinates verification and action locking. utils/reportClock.js checks session identity, reporting evidence, access, byte length, completion and reconciliation. attendanceService.js sends the combined body when supplied.
- dashboard/hooks/useDashboard.js, config/dashboard.config.js and components/DashboardCard.jsx use the real status, timestamps and feedback availability. Each page fetches its own authoritative state.
- Production changes are confined to these three features. tests/auth.test.js replaces the old submitted-only title and Create-implies-Submit assertion. tests/workReport.test.js checks the current action gates, HTTP contracts, rendered markup and workflow helpers.

## POST /attendance/clock-out

The persisted session requirement controls this flow. Confirm clock-out, then recheck Attendance. Optional and legacy sessions send **no body** and need no report lookup. The expected operation is NOT_REQUIRED. For required sessions the UI checks the Attendance and report snapshots on opening and again before sending. Attendance creation and report read are required. New content also needs create or update as appropriate and submit. Ordinary calendar restrictions do not override a persisted required session.

Exact sample request bodies follow in order for a new report, a draft at version 2 and a submitted report at version 3. Replace the example values with the employee's trimmed text and the server's actual ID and version. All four strings are present for creation and draft finalization, including clears.

~~~json
{"workReport":{"reportId":null,"expectedVersion":null,"completedTasks":"Done","ongoingActivities":"","pendingWork":"","challenges":""}}
~~~

~~~json
{"workReport":{"reportId":"6b3b2048b8fc00c4e2e03b89","expectedVersion":2,"completedTasks":"Done","ongoingActivities":"","pendingWork":"","challenges":""}}
~~~

~~~json
{"workReport":{"reportId":"6b3b2048b8fc00c4e2e03b91","expectedVersion":3}}
~~~

The first operation creates and submits, the second finalizes a draft, and the third retains the submission. All use one POST. The timer runs until confirmed completion, including time spent editing. Cancel before sending leaves the session active. The server supplies the final duration, submission time and version. Reconcile ambiguous outcomes against Attendance and report evidence. A changed version requires review. Unknown state blocks retry until verified. A failed secondary read after confirmed success cannot undo completion. At midnight refresh the current day and contact HR about unresolved earlier sessions.

**Request size.** Stage 11F aligned POST /api/v1/attendance/clock-out with standalone report creation and editing. Each accepts up to 64 KiB (65,536 bytes) of JSON. Version-only submission retains its existing parser and schema. Clock-in retains 16 KiB. The dialog measures the UTF-8 byte length of JSON.stringify(body) including escapes and metadata. It preserves oversized text for editing and stops before the POST. Each of the four sections still permits 2,000 JavaScript string units. An oversized transport returns 413. Invalid section content within the transport budget returns 400. Optional clock-out still sends no body and submitted evidence still uses only its ID and version.

## Developer verification

Use an authorized isolated development account and approved database configuration. Verify Stage 11F storage readiness, own permissions, physical indexes, actual joining dates, the reporting start date and frontend availability. Retain DWR_REQUIRE_ON_CLOCK_OUT=false for normal usage. The developer controls any temporary mandatory test setting. New eligible sessions persist the requirement. Existing optional and required sessions retain their original setting across changes. Resolve every required test session, restore the development setting and obtain explicit developer approval before general activation.

1. Check read-denied and read-only accounts, then grant the correct employee permissions in the test fixture. Compare Dashboard, today's report and Attendance. Switch accounts with requests outstanding and check that previous content disappears.
2. Create an empty draft, fill and clear fields, test the character boundary and refresh. Check independent confirmation, dirty draft save, active-session blocking, locked submission, history filters, pagination, expired drafts and feedback. Verify today, three days ago, holidays and leave against server decisions.
3. Check optional and legacy clock-out with no body. Exercise required sessions from each of the three report states above. Inspect the network for a single clock-out write, verify Attendance history and report timestamps, then compare Dashboard after navigation.
4. Cancel and reopen, edit in another tab, force a stale version, and simulate delayed reads, missing permissions, storage errors and a dropped response after commit. Check text retention, deliberate reconciliation and duplicate-click protection. Test a full multibyte draft against the byte guard. Verify timer continuity and the organization midnight boundary.
5. Check phone, tablet and desktop widths, zoom, keyboard focus, Escape, dialog focus return, labels, counters, error announcements and contrast. Record browser evidence and sanitized request outcomes for handoff.

## Verification scope

Stage 11E reported 411 backend tests, 28 auth checks and 83 frontend tests. The offline baseline matched. Stage 11G adds 19 tests. Mocked Axios requests, pure helpers and React server rendering cover contract and markup regressions. Browser interactions, live persistence, Postman runs, physical indexes, transaction races and mandatory rollout require developer evidence.

Run these commands separately from the respective package directories with isolated test settings. Repeat the attendance and work report tests under each timezone listed above.

~~~powershell
# frontend
node --test --test-concurrency=1 tests/*.test.js
npm.cmd run lint
npm.cmd run build

# backend
node --test src/tests/*.test.js src/scripts/testHolidays.js
npm.cmd run test:auth

# repository
git diff --check
~~~

Use node --check on changed JavaScript modules. The Vite build checks the JSX imports and syntax.

| Gates | Status | Scope |
| --- | --- | --- |
| G1–G4 | PASS — STATIC REVIEW | Repository, matching baseline and existing design conventions |
| G5–G24 | PASS — MOCKED | API contracts, permissions and report UI through adapters, helpers and server rendering |
| G25–G26 | PASS — STATIC REVIEW | Report demo removed and unrelated storage retained |
| G27–G46 | PASS — STATIC REVIEW | Editor and Attendance orchestration, account isolation and Dashboard, with selected mocked helper checks |
| G47–G48 | PASS — STATIC REVIEW | Responsive classes, semantic form fields and dialogs. Device and assistive technology checks pending |
| G49–G55 | PASS | Regression suites, lint, build, timezone and integration notes |
| G56 | PREPARED — MANUAL EXECUTION REQUIRED | Manual guide above |
| G57–G58 | PASS | Enforcement and database safety |
| G59 | PENDING — MANUAL FRONTEND VERIFICATION | Developer browser and live API evidence required |
| G60 | PREPARED — MANUAL EXECUTION REQUIRED | Record developer-controlled browser, database and concurrency checks before closure |

## Stage 11F compatibility verification

The approved frontend change covers the clock-out size helper and message, the work report test suite and this guide. The request-size tests use serialized Gujarati, Hindi, mixed emoji and escaped JSON. The backend HTTP fixture separates 2,001-unit section rejection from the 65,536 and 65,537 byte transport boundary. Check the dialog in a developer-controlled browser with a large multilingual report and verify one clock-out request, one submitted report and one completed session.

The pre-11G main chunk measured 494.03 kB minified with the same local tooling. The Stage 11G baseline reached 515.93 kB (157.36 kB gzip). Vite issued “Some chunks are larger than 500 kB after minification.” The default warning threshold is 500 kB. The build succeeded. Carry bundle optimization into the application-wide performance review. Manual browser and isolated database verification remain pending.

Offline verification after the approved compatibility fix passed 418 backend tests, 28 authentication checks and 104 frontend tests. The 541-check baseline grew by seven backend cases and two frontend cases to 550 distinct checks. The 50 date-sensitive checks in each timezone are reruns. F60 through F68 cover the preserved standalone routes, aligned clock-out parser and frontend, approved scope, retained text, baseline, build warning and 11G regression coverage. These checks use isolated HTTP fixtures, client adapters and static review. Browser behavior, live persistence and transaction concurrency still require independent evidence.
