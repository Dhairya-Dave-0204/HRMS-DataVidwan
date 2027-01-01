# Daily Work Report verification · Stage 11F continuation

**Prepared for a developer-controlled run.** This document records the contract review, an offline simulation and pending manual checks. A green simulated case is evidence about the scripts. It says nothing about a development employee, the live server or the physical database. Keep enforcement off by default.

## Artifacts and inspection

The existing [report API](work-report-api.md), [report foundation](work-report-foundation.md), [Attendance API](attendance-api.md) and [employee integration notes](../../frontend/docs/work-report-integration.md) contain contracts and partial manual checklists. The current employee client includes versioned drafts, locked submissions, employee-only history, dashboard reads, conditional combined clock-out and the corrected byte check. The scoped parser is shared by report mutations and Attendance clock-out. This continuation adds the remaining verification materials.

- [Collection v2.1](../postman/HRMS_Stage11F_Daily_Work_Report_API.postman_collection.json)
- [Blank development environment](../postman/HRMS_Stage11F_Development.postman_environment.json)
- [Execution matrix](#request-register-and-execution-matrix) below. Use a single request at a time. Do not run complete folders or the full collection.
- [Combined API and browser plan](#combined-api-and-browser-plan) and [acceptance checklist](#acceptance-checklist).

| Folder | Scope | All | GET | Guarded | Fixture † |
| --- | --- | ---: | ---: | ---: | ---: |
| 01 | Setup and Authentication | 6 | 5 | 1 | 0 |
| 02 | DWR Read-Only Endpoints | 5 | 5 | 0 | 0 |
| 03 | Query and Request Validation | 18 | 10 | 8 | 1 |
| 04 | Standalone Draft Lifecycle | 10 | 3 | 7 | 10 |
| 05 | Independent Submission and Report Locking | 5 | 2 | 3 | 5 |
| 06 | History and Individual Details | 5 | 5 | 0 | 5 |
| 07 | Ownership and Permission Verification | 9 | 4 | 5 | 9 |
| 08 | Optional Attendance Regression | 11 | 6 | 5 | 11 |
| 09 | Mandatory Attendance Without Existing Report | 13 | 7 | 6 | 13 |
| 10 | Mandatory Attendance With Existing Draft | 14 | 7 | 7 | 14 |
| 11 | Mandatory Attendance With Submitted Report | 13 | 7 | 6 | 13 |
| 12 | Version Conflicts and State Reconciliation | 10 | 5 | 5 | 10 |
| 13 | Historical DWR and Eligibility | 11 | 5 | 6 | 11 |
| 14 | Holiday and Approved Leave Compatibility | 9 | 5 | 4 | 9 |
| 15 | Unicode and Request-Body Limits | 19 | 10 | 9 | 19 |
| 16 | Final Read-Only Regression | 7 | 7 | 0 | 1 |
| **Total** | | 165 | 93 | 72 | 131 |

Of 165 sends, 93 are reads. 72 are guarded, including one session creation and 71 domain-write attempts. 131 have extra fixture dependencies. 58 cases deliberately expect a non-success response. Numeric references identify the exact collection rows. Login and health are counted once per definition even when reused.

A fixture marker counts a request once if its definition needs a named scenario, tracked report or additional external fixture. It overlaps the method columns. Login creates a session, so 01.03 is guarded. Some GETs save local verification state. Even invalid POSTs and PATCHes require explicit approval. No request deletes, resets, provisions, approves leave or creates manager feedback.

## Development preparation

These are operator instructions for an authorized isolated development database. No database command in this guide was executed during preparation. Use a disposable development tenant with transaction support and synthetic employee data. Never attach a loopback process to a production database or a proxy to another service.

### Verify the target before writes

1. With services stopped, open a new PowerShell session in the repository's **backend** directory. Read the deployment inventory, verify the approved organization, project, cluster, database, developer identity and private connection method independently. Check that the URI explicitly selects the approved database name in its path. Check process-level overrides as well as the local configuration. The CLI obtains the default database from the selected connection. An omitted name can select a default database. Stop on any mismatch. Protect secrets, never paste or publish the URI. Use an approved development principal with the necessary metadata and transaction privileges.
2. Confirm Node supports the repository's import aliases and import.meta.main (for example, a supported Node 22.x release with import.meta.main support). Use the existing dependencies. Inspect the approved replica-set or equivalent transaction-capable development deployment using its management UI. Before proceeding, confirm primary availability, access restriction, a recoverable baseline, and that no production users share the database. Inspect the employee system role and its current grants. Record the joining and Attendance start dates, role assignments, working week, holidays, leave and current Attendance/report rows for each approved test identity. Use synthetic text and identifiers only in this workflow.
3. Check **Employee.joiningDate** on the linked employee profile using the authorized HR fixture administration process. Verify against an approved source. It must be a BSON Date at UTC midnight for the intended calendar date. The model applies a calendar-date setter. Check the stored type and round trip. Do not infer joining from account creation or set everyone's date to rollout day. Keep the missing-date negative fixture separate. Resolve invalid stored dates before ordinary verification. Confirm attendanceStartDate independently. One report and one Attendance session are possible per employee/organization date.
4. Select an approved reporting start date. The effective reporting date is the later of joining and rollout. The default environment is optional. Verify the exact keys in src/config/environment.js and policy parsing in src/config/workReport.js. Use an isolated development process. Keep the existing protected URI, client origin and authentication settings local. Example PowerShell setup below prompts for a verified date and never edits a tracked environment file.

~~~powershell
node --version
$env:NODE_ENV = 'development'
$env:DWR_ROLLOUT_DATE = Read-Host 'Verified development reporting start YYYY-MM-DD'
$env:DWR_REQUIRE_ON_CLOCK_OUT = 'false'
~~~

If the date or database is unverified, stop here. Check the name in the development database console before any apply. Do not start with mandatory reporting or rely on an apply command to determine the database.

### Provisioning and storage

Run these individually from backend. Review every plan before proceeding. Stop on a failed command, missing role, unexpected target, extra proposed changes, index conflict or duplicate identity. The development-only runner uses a MongoDB client and the database selected in the URI. A dry run is still a database connection.

~~~powershell
node src/scripts/provisionWorkReportPermissions.js --dry-run
~~~

Compare the system Employee role with work-report:read:own, work-report:create:own, work-report:update:own and work-report:submit:own from src/constants/permissions.js. The script finds the system employee role by name and isSystemRole and adds missing DWR values via $addToSet. Keep restricted permission fixtures independent of this role. Only apply the reviewed missing grants.

~~~powershell
node src/scripts/provisionWorkReportPermissions.js --apply
node src/scripts/provisionWorkReportPermissions.js --dry-run
~~~

Require an empty missing list and no further changes planned. Reauthenticate to verify effective grants in 01.04. Do not grant negative-test accounts additional rights to make the suite pass.

~~~powershell
node src/scripts/initWorkReports.js --dry-run
~~~

Examine collection presence, proposed indexes and conflicts. Stop if an existing definition differs. Initialization is additive and can partially complete. Never drop or rebuild an index from this guide. With explicit approval of the selected development database and plan only, run the following one command at a time.

~~~powershell
node src/scripts/initWorkReports.js --apply
node src/scripts/initWorkReports.js --dry-run
~~~

Require ready=true, the intended DB and collection, no missing definitions and no conflicts. If a command fails, inspect its partial result and rerun dry-run before any further decision. Verify the physical deployment in Atlas Data Explorer on the selected development cluster. Open the exact database → dailyworkreports → Indexes. Compare actual field order, direction, options and uniqueness with the model and storage inspector. Expect the default _id_ and these two full indexes.

| Key order | Unique | Purpose |
| --- | --- | --- |
| employeeId 1, reportDate -1 | Yes | One employee/date |
| employeeId 1, status 1, reportDate -1 | No | Status history in descending report date |

Verify that neither index is sparse, partial, hidden or TTL. Verify normal collection options and a sample of expected employee/report references, BSON date types, version and status without copying content. Record only redacted metadata and readiness. Confirm existing auth, employee, Attendance, leave and holiday prerequisites. Storage readiness checks may be cached briefly. After any approved DDL wait for cache expiry or restart the isolated process and recheck. A health check alone cannot prove report indexes.

### Start only the verified development process

~~~powershell
node src/server.js
~~~

Keep this terminal dedicated to the selected development process. Verify the listener and its database privately before authorizing any requests. Use the configured PORT. An example loopback target is http://127.0.0.1:3000 without a slash or /api/v1. The frontend uses VITE_API_BASE_URL and its existing authenticated client. For the browser phase, use the existing trusted client origin and existing local dependencies in a separate terminal from frontend.

~~~powershell
npm.cmd run dev
~~~

## Import and safety

Use a current Postman desktop client with pm.execution.skipRequest and mutation of local environment values supported. Use a private, local-only workspace, disabled sync for sensitive data, disabled proxying and disabled redirects. First inspect collection-level pre-request and post-response scripts. Import the two JSON files above as a collection and an environment. Select a **new private copy for each employee/scenario**. Leave exported values blank or false. Never share populated environments, cookies, screenshots with contents, tokens, localState, console output or response dumps. Use developer-controlled accounts with no real data.

1. Confirm the local process points to the intended development database. Postman cannot verify that fact. Set **baseUrl** to the loopback HTTP origin including port, for example http://127.0.0.1:3000. Set **approvedTarget** to the exact text **DEVELOPMENT http://127.0.0.1:3000** with your chosen host and port. Only localhost or 127.0.0.1 and ports 1–65535 are allowed. Keep origin blank for the development Postman exception or use an exact allowlisted loopback browser origin from CLIENT_URL. No remote hostname, cloud runner, tunnel, redirect, untrusted proxy, data-file override or imported global variables. Set **allowRequests** to the string true only after review. Leave **allowMutations** false.
2. Choose **scenario** exactly as shown in the register, for example draft. Accepted values are draft, review, other, noRead, noCreate, noUpdate, noSubmit, optional, legacy, required, withDraft, submitted, conflict, history, prestart, missingDate, preRollout, holiday, weeklyOff, fullLeave, halfLeave, unicode, unicodeDraft, read. Use read for general GETs only. Enter the expected employee profile ObjectId, lowercase 24 hex, in **employeeId**. This is the employee document ID, distinct from the user ID and employee code. Set **approvedDate** to the confirmed organization day YYYY-MM-DD. IST is UTC+05:30. Scripts calculate today independently of the workstation timezone and compare the API clock. Stop on date skew. Dates are calendar dates, timestamps are instants.
3. Send 01.01 and 01.02. Enter only the chosen test employee's local **email** and **password**. Keep credentials, **accessToken** and **localState** private. Disable inherited auth and cookie persistence. The collection supplies Bearer headers at runtime. The login response can create a server-side session. Send 01.03 only after one-shot authorization below. Login invalidates any previously tracked fixture and clears the password on success. Then send 01.04 to confirm user, employee and effective permissions. For noRead jump directly to 07.05 after 01.04. Others run 01.05 then 01.06 where Attendance read is granted. The noUpdate/noSubmit fixtures must have an owned unsubmitted draft for today. Supply **draftId**, **draftVersion** and **draftDate** from independently verified fixture records before 01.04.
4. Every POST and PATCH, including login, negative cases and clock-in, consumes **allowMutations=true** and the exact **approval** line below before transmission. Use a single space between values and replace all placeholder words. No brackets, literal variable expressions or shared approvals. Approve only the next reviewed request number in the active lane. Check that the switch returned to false and approval cleared after sending. Never re-arm after timeout until both resources have been reconciled.

~~~text
NN.NN scenario employeeId YYYY-MM-DD
~~~

The employee, scenario, IST day, loopback origin and bound session must agree. The approval includes the employee ID even for login. A read login permits no further writes. After 15 minutes refresh 01.04 and 01.05. After two minutes repeat the relevant Attendance read before clock-in or clock-out. Refresh 01.05 and the group’s active Attendance GET after any outside change. Do not send over IST midnight. The guard stops ordinary writes within two minutes of rollover. Never backdate Attendance. A full collection run is unsafe because the fixtures and policy states are mutually exclusive. Skipped requests are not passes. If your client cannot skip or run scripts, stop. The URL placeholder resolves locally only after all checks. Request descriptions and the register show the actual routes. The local JSON string is injected into the raw body. Never substitute production URLs, use Send Again, disable assertions or follow a failed guard with a manual bypass.

5. Use **absentId** for a developer-verified nonexistent 24-hex report ID, **foreignId** and **foreignVersion** for another employee's existing draft, **reviewedId** for the current owner's reviewed submission. Verify the foreign owner out of band. Use 07.01 before either foreign write. Do not substitute a real third party. Set **historicalDate** and **preStartDate** to canonical dates for the corresponding fixtures. All other date math, URLs, payloads, report references and current/stale versions are generated locally from validated responses. Treat localState as sensitive, immutable script state. It is not a fixture input. Do not hand-edit report versions for a retry.
6. The scripts check each exact status, success/statusCode envelope, stable error where available, identity, chronological dates and timestamps, own-report state, privacy, history projections, conflicts and the completion evidence. They use the actual report version from the previous success. Errors never advance versions. Verify no-write claims separately with GET snapshots and developer-side evidence. One-shot approval protects ordinary manual sends, not an intentionally edited collection or a misconfigured local service. Review the test results after each Send. Stop at the first unexpected response. Re-read 01.05, 01.06 and the matching detail or history before a decision. When identity expires or assertions clear the binding, log in again, then use only reads to reconcile. Do not replay a possibly committed action. After work, disable both switches, empty approval, credentials and all local identifiers, token and state in the private testing environment, and follow the developer's normal session-expiry procedure. Never delete business records.

## Scenario allocation and order

Start each new employee or lane with 01.03 → 01.04 → 01.05 → 01.06 after the initial target checks. For a missing permission, omit unrelated setup reads that would themselves be denied. Use the exact scenario labels in the register. Test users need a valid profile and effective own permissions. The standard actor has all four work-report grants and both attendance:read:own and attendance:create:own. For denial fixtures withhold only the stated permission, retaining the other three work-report grants. The employee role provisioner can invalidate a denial fixture. Verify additive grants from all roles. Keep a separate sanitized ledger of date, scenario, request, actor alias, HTTP, domain code, report alias, version, session state, evidence and reviewer. Leave actual verification rows pending until observed.

| Execution order | Required fixture and decision |
| --- | --- |
| 01.01–01.06 → 02.01–02.05 → 03.01–03.18 | Use draft with a fresh eligible working date for the negative POST probes. 03.10 needs absentId. Ensure report and attendance snapshots are unchanged before 04.01. |
| 04.01–04.10 → 05.01–05.05 → 06.01–06.04 | One employee/day, no active Attendance. Start blank, reject duplicate, empty and stale actions, fill and clear sections, submit once and prove locking. Keep this record for history. For 06.05 switch to the review fixture with actual manager feedback. |
| 07.01–07.04 → 07.09 | other has full own permissions. The foreign draft must belong to an independent owner. Pause its edits during the checks. Read it again as owner afterward to confirm the same version and content. 07.05, 07.06, 07.07 and 07.08 each require a separate restricted fixture. Use a fresh employee/day for noCreate. Use an independently prepared draft for missing update or submit. |
| 08.01–08.09, then 08.10–08.11 separately | Enforcement off. Ordinary eligible optional employee, no report or session. Confirm bodyless completion, no report and restart conflict. Legacy needs a real previously opened optional session lacking the persisted field. Do not manufacture one by editing storage. |
| 12.01–12.10 | New employee/day. Record v0, write v1, reject stale edit and submit, compare latest draft and Attendance, reapply only after review. Keep the draft. These are sequential stale-version checks. |
| 13.01–13.08 | Use history with effective eligibility at least four days earlier, no report today, no active Attendance, and an unused working historicalDate within the preceding three calendar days. Verify the chosen past month including year crossings. If all recent dates are blocked, defer until an eligible day. |
| 13.09 / 13.10 / 13.11 | Three separate employees or configurations. Select a preStartDate one to three days before today and strictly before the effective start. Use an authorized missing joining date fixture for 13.10. For 13.11 select an employee before their effective start, with verified joining date. |
| 14.01–14.02 / 14.03–14.04 / 14.05–14.06 then 14.09 / 14.07–14.08 | Separate holiday, weekly off, approved full-day and approved half-day cases. Use the same fullLeave actor for 14.09 before changing actors. Full and partial leave dates must otherwise be eligible working days. Day type is organization-wide. Use separate dates or fully separate authorized development databases. |
| 15.13–15.19 | Use unicodeDraft on a fresh working day. Create and update a large standalone report and confirm the retained draft after parser failures. 15.19 is the unrelated clock-in transport control. Verify no new Attendance session. |
| 09.01–09.13 / 10.01–10.14 / 11.01–11.13 / 15.01–15.12 | Only during the developer-approved mandatory window. Four different fresh employee/date pairs, in that order. Inspect each successful close before switching. For 09.07 supply absentId. 09.13 is an explicit completed-session rejection check after 09.10, never a timeout retry. |
| 16.01–16.07 | After restoring safe configuration, reuse the required or submitted account. Keep the same organization date, employee and scenario. Rebind with 01.03–01.06 if needed. 16.06 needs a tracked report. A no-report fixture skips that row. |

Do not combine independent submission, active Attendance and draft modification on a single locked day. Starting a session persists its reporting requirement. Toggling the flag later affects newly opened eligible sessions. It cannot convert an optional session into a mandatory one or release an existing mandatory session. One employee cannot start a second session that day. New date means recheck eligibility and provision a separate approved fixture where necessary. Reserve different dates for holiday and weekly-off tests. Never manipulate the server clock.

### Controlled mandatory sessions

After permissions, indexes, dates, preflight and the optional flow are verified, obtain explicit developer authorization for a dedicated test process. Stop that process normally. In the isolated development terminal only, use the temporary process-level commands below. Confirm the database and date again before startup. This guide does not activate anything.

~~~powershell
$env:DWR_REQUIRE_ON_CLOCK_OUT = 'true'
node src/server.js
~~~

For every clock-in check the immediate response and then GET Attendance today. The employee can be blocked even when a report exists if access or storage is unavailable. Absence of workReport on a new mandatory clock-in response is possible. Treat the subsequent GET as authoritative. Require the expected session, evidence and version before confirmation. If an expected error occurs, verify the original session remains active and that report status and version are preserved. Confirm successful operations against Attendance today and DWR today and own detail. Do not use a standalone submit as a shortcut. Keep an unresolved report in view and reconcile timeouts before another action. Never leave a required development session abandoned. Escalate an unresolved rollover or integrity failure to the developer.

After all required sessions are checked, stop that isolated process, restore the approved optional configuration and restart it. Recheck active sessions and the final read-only group. Keep the combined parser, storage and grants available for any previously required session. Any future employee-wide enablement needs separate developer approval.

~~~powershell
$env:DWR_REQUIRE_ON_CLOCK_OUT = 'false'
node src/server.js
~~~

## Wire contract and frontend compatibility

Use the current employee access token with the existing API client. All application routes below are relative to /api/v1. Health probes use /api/health/live outside that prefix. The success envelope is {statusCode, data, message, success:true}. Failures have success:false, data:null and an errors array. Assertions use one expected HTTP status per request. A stable domain code is checked in both the message and errors[].code when supplied by the domain. General validation, ownership 404, authentication failures, completed-session conflicts, media types and parser errors are not assigned invented DWR codes. The collection deliberately omits bearer credentials from 01.02 and supplies a deliberately malformed bearer for 07.09.

| Frontend capability | Method and endpoint | Contract under test | Verdict and proof |
| --- | --- | --- | --- |
| Existing auth context and API client | POST /auth/login, GET /auth/me | 200, data.accessToken, user.employee.id then data.employee.id and user.permissions. Auth payload email and password only. | Compatible by inspection. 01.03–01.04 |
| Dashboard card and today's availability | GET /work-reports/today | 200, date, timezone, serverTime, policy, status, report or null, active session and action booleans. Read grant gates the page. | 02.01, 04.10, 05.05, 16.02 |
| Date editor | GET /work-reports with year, month, page, limit then GET /work-reports/:id | Calendar day and availability determine editing. The client searches up to two 20-row pages of a month, follows a matching ID, retains unknown state on lookup failure. The server decides historical creation eligibility. | 06.01–06.04, 13.03–13.08 |
| Explicit creation | POST /work-reports | 201, reportDate and optional text sections. Capture data.report.id, reportDate, status DRAFT and version zero. No automatic creation. | 04.01–04.04 |
| Changed content | PATCH /work-reports/:id | 200, current integer version and at least one changed section. Omission preserves and empty string clears. Successful version advances exactly once. | 04.05–04.10, 12.02–12.10 |
| Independent submission | POST /work-reports/:id/submit | 200, version only. Save dirty fields first, submit the returned version. Active same-day session prevents independent submission. A successful submission locks the record. | 05, 10.06, 12.05 |
| History and detail | GET /work-reports and GET /work-reports/:id | 200. Year defaults to organization year. Optional month 1–12 and exact DRAFT or SUBMITTED. Positive page and limit with maximum 100. Default 1/20. Summaries omit section content and feedback text. Detail contains editable availability and safe feedback. Foreign detail returns 404. | 02, 03, 06, 07 |
| Attendance and confirmation | GET /attendance/today, POST /attendance/clock-in | 200 and 201, organization date, serverTime, classification, policy snapshot, server action flags. Clock-in has no body. A required clock-in can omit workReport on the POST. Follow with GET today before deciding. | 08–11, 15 |
| Session completion | POST /attendance/clock-out | 200. Bodyless optional or a single workReport object. No preliminary submit in the combined flow. Version, identity and persisted requirement control the terminal operation. | 08–11 and 15.01–15.12 |
| Reconciliation | GET /attendance/today, /attendance/history, /work-reports/today and /work-reports/:id | Use matching session ID, date, clock times, report ID, version, status and submission instant. The server owns duration and classification. | 09.10–09.12, 10.12–10.14, 11.11–11.13, 16 |
| Payload size | JSON create, PATCH and combined clock-out | Existing 64 KiB parser, 2,000 UTF-16 units per section. Standalone validates trimmed lengths. Combined validates lengths before trimming. Editor and dialog enforce the four per-field bounds. | 03.14, 15.05–15.19, scoped parser in src/middleware/reportJson.js |

The four content fields in source order are `completedTasks`, `ongoingActivities`, `pendingWork`, `challenges`. Do not include identity, status, policy, timestamps, manager reviews or persistence fields in a legitimate mutation. The sections and date are synthetic. Credentials are read only at runtime. No ordinary report content should be pasted into an environment variable. A saved ID is scoped to the authenticated employee and selected date. On result success the tests check ID continuity, integer version progression, exact trimmed content and the lock state. A conflict leaves the previous reference intact until a verified response is compared. The previous version is retained for 12.04–12.05. Use the draft owner before and after 07 to verify cross-employee privacy. Detail and history must omit employee keys, internal document metadata and reviewer identity. A reviewed owned report exposes only safe remarks and review time. Preserve original submittedAt including during reuse. Sorting is by reportDate descending with no same-day duplicate.

### Body recipes

The last column of the register gives the expected code when one is stable, or an expected success operation/state or reason. Read the request name and assertions for any other expectation. The pre-request script builds each payload locally. For authenticated calls the Authorization header is inserted by the script. There is no body on ordinary clock-in, missing-evidence probes, optional and legacy completion or any GET.

- **credentials** is the private login object. **create** sends reportDate plus the first text field. **blank** sends only reportDate. **fill** adds all four fields with version. **edit** and **merge** include the known version and first field. **clear** sends version and the third section as an empty string. **version** sends only the stored version. **wrongVersion** uses current+1 for the invalid version. **stalePatch** and **staleSubmit** replay the recorded old version. The owner-negative recipes use the independently selected foreign reference. PATCH and submit never accept a client-supplied report date.
- **future** and **old** are today+1 and today−4 IST. **historical** and **prestart** enforce the previous three calendar days on user-supplied organization dates. The validation folder includes noncanonical dates, surplus properties, bad types, oversized sections, text/plain, malformed JSON and forbidden query parameters. A date four days old must already be after the employee's effective start or the earlier eligibility rule can take precedence.
- **new** and **unicodeCombined** send workReport with reportId:null, expectedVersion:null and all four sections. **draftBody** sends the saved reportId, expectedVersion and four replacement strings. **reference** sends the two reference fields only. **wrongCombined** deliberately changes the expected version. **wrongId** uses absentId. **blankCombined** contains four blank sections. **badCombined** omits sections for a null reference. The [Attendance contract](attendance-api.md) and [integration guide](../../frontend/docs/work-report-integration.md) contain concrete bodies.
- An ordinary bodyless completion must return NOT_REQUIRED without creating a report. For new evidence require CREATED_AND_SUBMITTED and version 0. Draft completion requires the same ID, one higher version and the draft-finalization operation in 10.11. For ALREADY_SUBMITTED expect identical ID, version and original submission time. A newly committed submission has submittedAt equal to clockOutAt. Check 09.10–09.12, 10.12–10.14, 11.11–11.13 and 15.10–15.12 for persistence after the POST.
- All Unicode recipes fill the four sections with Gujarati, Devanagari, surrogate-pair emoji and escaped whitespace. Counts are based on the exact string after JSON serialization, including the outer envelope. Use a UTF-8 Postman client. The script checks actual bytes with percent-encoded UTF-8 and never logs the content. These are the offline **wire body** sizes. Content-Length, when available, should agree for uncompressed JSON. An HTTP 413 is a parser failure before validation. HTTP 400 plus DWR_INVALID_REPORT_CONTENT at 15.06 is a section rule failure. Confirm the session remains active, the report stays absent and the clock continues. No double mutation should appear.

| Case | Encoded bytes | What to expect |
| --- | ---: | --- |
| 15.05 | 65,671 | 413 combined |
| 15.06 | 19,134 | 400 because one section contains 2,001 units |
| 15.09 | 19,131 | 200 combined create-and-submit |
| 15.14 | 19,103 | 201 standalone |
| 15.15 | 19,089 | 200 PATCH with expected version |
| 15.16 | 65,584 | 413 standalone create |
| 15.17 | 65,570 | 413 standalone edit |
| 15.19 | 16,396 | 413 ordinary clock-in |

These counts apply to the generated recipes, including a 24-character report identity for the edit. The script checks the actual length every send. Normal four-section text cannot always reach 64 KiB, even when all four fields are full. Deliberate transport failures use synthetic raw overflow. The accepted transport boundary is 65,536 bytes inclusive. The separate API regression fixture exercises 65,536 and 65,537 with JSON whitespace padding. A 2,001-unit input can be rejected below that boundary. Never interpret a 413 as a section validation result.

## Combined API and browser plan

The API client and the browser access the same development data. Check the exact client base URL, identity, clock, active policy and selected database privately, then sign in using the matching test employee. Use different browser profiles for independent accounts. A new login can affect existing credentials. If a session expires, rebind and refresh state before judging a failure.

| Reuse after Postman | Browser read confirmation | Preserve |
| --- | --- | --- |
| 05.05, 06.01–06.05 | Today, submitted detail, pagination, filters, reviewed remarks and timestamp. Compare Dashboard and history. Inspect the reviewer projection and verify content is plain text. | Locked version and date |
| 07.01–07.09 | Restricted menu, route access denial, action buttons by permission, no cross-employee detail or retained text after logout or identity switch. | Owner baseline |
| 08.07, 09.10–09.12, 10.12–10.14, 11.11–11.13 | Completed history, duration and classification. Compare the submitted time and the single evidence reference. Optional employee should have no generated DWR. | Original sessions |
| 12.10, 13.07, 14.08, 15.18 | Reopen a saved draft, view historical details, verify disabled dates and original content. Check a multibyte draft at full length. Keep the draft for later reads. | Versions, synthetic sections and leave state |
| 15.10–15.12, 16.01–16.07 | Compare text, date-only display in IST, feedback, count, status and authentication after navigation. Check browser console and request count without retaining secrets. | One completed clock-out |

Reserve a fresh employee/day B1 for UI-only draft entry and edit, validation, dirty selection warning, server save, reload and cancellation. Leave it as a draft unless independent browser submission itself is under review. For one independent-submit confirmation, use a separate eligible unlocked draft such as 12.10 after the conflict evidence is captured. Inspect save with the latest server version and one submission. Use B2 for a new optional session only if bodyless browser compatibility is being tested. For mandatory UI verification reserve B3 for a fresh required session or offer the browser a controlled handoff after 09.08, 10.10 or 11.09. Stop the Postman mutation path at that point. The browser owns the single remaining close. Use read-only group 16 and the result-specific detail GETs to validate it. Mark the browser-owned POST as manual equivalent, never as a passed Postman Send. Do not run the same irreversible mutation twice. If all Postman sends are required individually, use separate B3 fixtures only for distinct UI mutation paths that require browser evidence.

Open the required dialog, verify countdown or elapsed time is live during loading and editing, cancel with dirty text, re-open and inspect clock-in identity. Test a version change after the browser has loaded the latest draft by a controlled sequential edit in a second authorized client. Check explicit reconciliation, no automatic retry, version continuity, keyboard focus and text preservation. Validate the organization-day change, login expiry, mobile and desktop widths, disabled double-click, session loss, focus return and reconnect after an uncertain response. The frontend measures serialized UTF-8 and keeps oversized input for revision. Do not bypass the form's character caps to simulate transport overflow. Use the Postman overflow cases or offline helper checks. A browser network timeout requires a read of both states before the next decision. Sign out between fixtures and stop if previously viewed content survives.

### Reconciliation, fixtures and deferred evidence

Use 01.05 + 01.06 or 16.02 + 16.03 after any denied mutation, unexpected response or uncertain outcome. Check the employee's exact date via filtered history and own detail. Compare the prior ID, version, report status, submission time, session identity and recorded start. A still-active session plus unchanged draft permits reviewed recovery. A completed session plus matching submitted evidence confirms a successful combined operation. Mixed or missing evidence requires developer review. A fresh successful GET cannot prove transaction isolation. The request list never races live writes.

The following are conditional external fixture checks, not commands to run storage or policy failures. Record unavailable fixtures as pending. For approved fault injection on an isolated clone only, plan these additional observations separately. Never damage an index, employee profile or grant on a shared system to force an error.

| Controlled evidence | Expected check | Status |
| --- | --- | --- |
| Identity with no read or invalid token | 01.02, 07.05 and 07.09, no report fields. Confirm response times and versions reveal nothing about a foreign record. | Pending |
| Disabled configuration or missing storage metadata | 01.05 or 02.01 reflects the applicable restriction. In the isolated missing-storage fixture a permitted mutation fails with 503 and DWR_STORAGE_NOT_READY. Restore approved readiness before any other work. | Pending |
| No content-specific access for a required session | In a separately authorized simulation expect 403 DWR_CLOCK_OUT_PERMISSIONS_REQUIRED. Verify inaccessible evidence cannot authorize a write. Restore fixture access and close required sessions in the same organization day under developer control. | Pending |
| Persisted requirement across process restart | After 09.04 check the required state again after restoring false in a dedicated restart. Finish the already-required session by the approved path. In a separate optional lane check 08.04 after an approved policy transition. Use only one closing action for each. | Pending |
| Session rollover and policy change | Check historical incomplete state is read-only, and that a persisted eligible requirement survives a subsequent approved calendar change. Use a controlled fixture with a preapproved recovery plan. No clock manipulation or live calendar edits. | Pending |
| Concurrent creates, version races, two simultaneous completions, transaction abort and post-commit disconnect | A dedicated developer-controlled replica-set exercise must prove one employee/date, one final report, one Attendance finalization, matched timestamps, no partial write and no accidental replay. A sequential 409 proves optimistic conflict handling only. | Pending |

## Offline evidence and acceptance

JSON was parsed locally, the two inherited scripts were compiled and exercised in isolated Node VM contexts with stubbed Postman objects and synthetic data. The scaffolding used source section names, stable application codes, route methods and role constants. No script receives a live credential from the template. The run verified all request names, method and body pairings, request numbering, disabled redirects and cookies, guard behavior, generated bodies and URL substitutions, positive contract responses, unexpected HTTP failures, injected internal metadata, and mismatched stable codes. Counts below are script exercises, not new application tests or live API results.

- Both exports parsed as UTF-8 JSON. Checked v2.1 structure, 16 unique folder prefixes, 165 unique request numbers, method/body combinations, empty secret fields, redirect and cookie protections and script syntax. Both inherited scripts ran for all requests. One simulated envelope per route was accepted and 165 wrong-status and 165 private-field injections were rejected. Stable-code cases also rejected substituted codes.
- 983 guard refusals across the collection included default-disabled sends, non-loopback or unapproved targets, wrong profiles and missing or mismatched one-shot approvals. Authorized synthetic cases resolved to loopback URLs. All writes consumed the local arm. No server or network requests were used. These are harness invocations, not additional regression cases.
- The collection was examined structurally and against the checked-in routes. Postman SDK and GUI import behavior still require verification on the developer’s machine. No installation was required.

The existing automated baseline remains the previously reported 418 backend, 28 authentication and 104 frontend checks (550 unique). Timezone reruns are separate. No application suite was rerun or changed for this documentation-only continuation. Browser interaction, direct Postman import, a development server, physical indexes, joining dates, transactions and real concurrency remain unverified. The accepted build size warning remains deferred. No production controller, policy, component, export logic, database connection or rollout setting was changed here.

### Acceptance checklist

| Check | Current evidence or required developer sign-off |
| --- | --- |
| Existing standalone create/edit 64 KiB and version-only submit preserved | Source inspection and earlier regression results. Verify 15.14–15.18 in development. |
| Combined 64 KiB route and frontend byte-count alignment | Source inspection, prior boundary checks and current offline payload sizes. 15.05–15.12 pending live. |
| Approved frontend scope, oversized input retention, 11G UI, 2,000-unit limits | Prior approval and tests retained. Browser evidence pending. |
| 550 baseline and original build warning | Recorded above. No additional application tests or performance work. |
| All 16 folders, HTTP status, route and scenario mapping | Prepared below. Compare imported counts to this register. |
| Default locks, no credentials, exact loopback, identity confirmation and one-shot write binding | Checked against local mock execution. Verify skip in the chosen Postman client before enabling any send. |
| Provisioned role plus account-specific permissions | Pending dry-run review, authorized apply, repeated dry run and 01.04. |
| Approved database, transaction support, storage, physical collection and indexes | Pending developer checks. Require two expected index definitions and ready=true. |
| Joining and Attendance dates, rollout, working dates and separate leave/holiday fixture lanes | Pending HR or developer evidence. Record effective dates in a private ledger. |
| API read, ownership, validation, lifecycle, history, reviewed feedback and lock outcomes | Pending 01–07 and 12–14. |
| Optional, legacy and conditional session behavior with all three evidence states | Pending 08–11 and 15. Review preflight and same-day completion. |
| Atomicity and concurrency in actual storage | Pending separate developer-controlled evidence and rollback checks. |
| API-to-UI cross-verification, dirty text, accessibility, session and timezone behavior | Pending browser evidence and the final reads. |
| Safe restoration, no unresolved test session, sanitized evidence | Pending operator confirmation. Flag initially and finally false. |
| Mandatory employee rollout and later optimization | Deferred for separate approval and review. Stop at Stage 11F preparation. |

Suggested evidence header:

~~~text
case | fixture alias | organization day | pre-state | expected HTTP/code | observed HTTP/code | version before/after | session/evidence | redacted evidence reference | PASS / FAIL / BLOCKED / PENDING | owner
~~~

### One-shot safety and offline scope

Use Postman desktop with a dedicated unsynced development environment. The imported keys are `baseUrl`, `origin`, `allowRequests`, `approvedTarget`, `employeeId`, `scenario`, `approvedDate`, `allowMutations`, `approval`, `email`, `password`, `accessToken`, `localState`, `absentId`, `foreignId`, `foreignVersion`, `reviewedId`, `historicalDate`, `preStartDate`, `draftId`, `draftVersion`, `draftDate`. Blank fields are intentional. The scenario label, employee profile ID, approved date and one-shot approval are local inputs. The runtime constructs the trusted URL, authorization header and JSON payload. Replacing a URL, moving a request outside this collection, overriding variables or editing the scripts invalidates this procedure.

Clock-out operations in order of the terminal request are 08.06 and 08.11 NOT_REQUIRED, 09.09 CREATED_AND_SUBMITTED, 10.11 FINALIZED_DRAFT, 11.10 ALREADY_SUBMITTED and 15.09 CREATED_AND_SUBMITTED. A required session is identified by its saved requirement and the latest Attendance GET. An old local toggle cannot override the stored session evidence.

The separate offline harness compiled both scripts and simulated 165 accepted request contexts. Each synthetic case tested the specified response, an unexpected 500 and a forbidden storage field. 25 cases also checked rejection of a substituted application error code. The raw request register, script metadata and environment were cross-checked. The transport tests used UTF-8 JSON and compared measured sizes against the two scoped thresholds.

### Section 43 amendments

| Gate | Preparation status and evidence |
| --- | --- |
| F60 | Existing standalone contract preserved. See 15.14–15.18. |
| F61 | Combined correction covered by the earlier mocked HTTP boundary checks. Live 15.05–15.12 pending. |
| F62 | Frontend helper inspected in reportClock.js. UTF-8 measurement uses the serialized envelope. |
| F63 | Prior scoped frontend and backend approvals recorded in the implementation handoff. No further production edit. |
| F64 | 64 KiB client and API aligned in source. Clock-in control stays at 16 KiB. |
| F65 | Text retention covered by earlier offline tests. Interactive evidence pending. |
| F66 | Prior verified 541 plus nine regression checks equals 550. This preparation did not add application tests. |
| F67 | Build-size warning documented in the frontend guide. Optimization deferred. |
| F68 | Stage 11G preserved. Manual browser, database and transaction verification remain open. |

For each acceptance item above append an operator result in a separate redacted ledger after authorized execution. Treat a skipped request, a missing fixture, a client-side guard and a disabled policy as pending for the corresponding live evidence.

## Request register and execution matrix

Numbers are stable. Send in ascending numeric order within each fixture lane below. A star uses the current authenticated lane. A dagger marks a dedicated fixture or tracked report dependency. Every POST and PATCH requires its own one-shot approval, including expected failures. A dash in the code column means no domain code is asserted. Routes are relative to the trusted host. ID is the locally tracked report, FOREIGN is the other owner’s draft, REVIEW is the reviewed fixture, ABSENT is a verified absent ObjectId. YEAR, MONTH and DAY use the current organization day. RYEAR and RMONTH use the saved report date.

### 01 — Setup and Authentication

| ID | Fixture | Request and expected effect | Method and resolved route template | Body recipe | HTTP | Stable code / operation |
| --- | --- | --- | --- | --- | ---: | --- |
| 01.01 | * | Local API liveness | `GET /api/health/live` | — | 200 | — |
| 01.02 | * | Anonymous report denied | `GET /api/v1/work-reports/today` | — | 401 | — |
| 01.03 | * | Authenticate isolated fixture | `POST /api/v1/auth/login` | credentials | 200 | — |
| 01.04 | * | Bind authenticated employee and permissions | `GET /api/v1/auth/me` | — | 200 | — |
| 01.05 | * | Anchor organization date and state | `GET /api/v1/work-reports/today` | — | 200 | — |
| 01.06 | * | Snapshot Attendance | `GET /api/v1/attendance/today` | — | 200 | — |

### 02 — DWR Read-Only Endpoints

| ID | Fixture | Request and expected effect | Method and resolved route template | Body recipe | HTTP | Stable code / operation |
| --- | --- | --- | --- | --- | ---: | --- |
| 02.01 | * | Today and reporting policy | `GET /api/v1/work-reports/today` | — | 200 | — |
| 02.02 | * | History defaults | `GET /api/v1/work-reports` | — | 200 | — |
| 02.03 | * | Current month | `GET /api/v1/work-reports?year=YEAR&month=MONTH&page=1&limit=20` | — | 200 | — |
| 02.04 | * | Attendance evidence | `GET /api/v1/attendance/today` | — | 200 | — |
| 02.05 | * | History page beyond available rows | `GET /api/v1/work-reports?year=YEAR&page=500&limit=20` | — | 200 | — |

### 03 — Query and Request Validation

| ID | Fixture | Request and expected effect | Method and resolved route template | Body recipe | HTTP | Stable code / operation |
| --- | --- | --- | --- | --- | ---: | --- |
| 03.01 | * | Reject month=13 | `GET /api/v1/work-reports?month=13` | — | 400 | — |
| 03.02 | * | Reject year=20 | `GET /api/v1/work-reports?year=20` | — | 400 | — |
| 03.03 | * | Reject status=draft | `GET /api/v1/work-reports?status=draft` | — | 400 | — |
| 03.04 | * | Reject page=0 | `GET /api/v1/work-reports?page=0` | — | 400 | — |
| 03.05 | * | Reject limit=101 | `GET /api/v1/work-reports?limit=101` | — | 400 | — |
| 03.06 | * | Reject employeeId=me | `GET /api/v1/work-reports?employeeId=me` | — | 400 | — |
| 03.07 | * | Reject month=1&month=2 | `GET /api/v1/work-reports?month=1&month=2` | — | 400 | — |
| 03.08 | * | Reject today query | `GET /api/v1/work-reports/today?date=DAY` | — | 400 | — |
| 03.09 | * | Malformed identifier | `GET /api/v1/work-reports/bad-id` | — | 400 | — |
| 03.10 | * † | Valid absent identifier | `GET /api/v1/work-reports/ABSENT` | — | 404 | — |
| 03.11 | * | Reject calendar rollover | `POST /api/v1/work-reports` | badDate | 400 | — |
| 03.12 | * | Reject employee identity injection | `POST /api/v1/work-reports` | extra | 400 | — |
| 03.13 | * | Reject non-string content | `POST /api/v1/work-reports` | nonString | 400 | — |
| 03.14 | * | Reject section over 2,000 units | `POST /api/v1/work-reports` | tooLong | 400 | — |
| 03.15 | * | Reject wrong media type | `POST /api/v1/work-reports` | plain | 415 | — |
| 03.16 | * | Reject malformed JSON | `POST /api/v1/work-reports` | broken | 400 | — |
| 03.17 | * | Reject query on create | `POST /api/v1/work-reports?status=DRAFT` | create | 400 | — |
| 03.18 | * | Reject malformed combined input | `POST /api/v1/attendance/clock-out` | badCombined | 400 | DWR_INVALID_REPORT_CONTENT |

### 04 — Standalone Draft Lifecycle

| ID | Fixture | Request and expected effect | Method and resolved route template | Body recipe | HTTP | Stable code / operation |
| --- | --- | --- | --- | --- | ---: | --- |
| 04.01 | draft † | Check report NOT_STARTED | `GET /api/v1/work-reports/today` | — | 200 | NOT_STARTED |
| 04.02 | draft † | Explicit empty draft | `POST /api/v1/work-reports` | blank | 201 | — |
| 04.03 | draft † | Duplicate day | `POST /api/v1/work-reports` | create | 409 | DWR_ALREADY_EXISTS |
| 04.04 | draft † | Reject empty submission | `POST /api/v1/work-reports/ID/submit` | version | 400 | DWR_EMPTY_REPORT |
| 04.05 | draft † | Reject stale edit | `PATCH /api/v1/work-reports/ID` | wrongVersion | 409 | DWR_VERSION_CONFLICT |
| 04.06 | draft † | Reject empty patch | `PATCH /api/v1/work-reports/ID` | version | 400 | — |
| 04.07 | draft † | Populate all four sections | `PATCH /api/v1/work-reports/ID` | fill | 200 | — |
| 04.08 | draft † | Clear a section and preserve omissions | `PATCH /api/v1/work-reports/ID` | clear | 200 | — |
| 04.09 | draft † | Check draft details | `GET /api/v1/work-reports/ID` | — | 200 | DRAFT |
| 04.10 | draft † | Check report DRAFT | `GET /api/v1/work-reports/today` | — | 200 | DRAFT |

### 05 — Independent Submission and Report Locking

| ID | Fixture | Request and expected effect | Method and resolved route template | Body recipe | HTTP | Stable code / operation |
| --- | --- | --- | --- | --- | ---: | --- |
| 05.01 | draft † | Submit current draft | `POST /api/v1/work-reports/ID/submit` | version | 200 | — |
| 05.02 | draft † | Check submitted details | `GET /api/v1/work-reports/ID` | — | 200 | SUBMITTED |
| 05.03 | draft † | Locked edit | `PATCH /api/v1/work-reports/ID` | edit | 409 | DWR_ALREADY_SUBMITTED |
| 05.04 | draft † | Repeat submit | `POST /api/v1/work-reports/ID/submit` | version | 409 | DWR_ALREADY_SUBMITTED |
| 05.05 | draft † | Check report SUBMITTED | `GET /api/v1/work-reports/today` | — | 200 | SUBMITTED |

### 06 — History and Individual Details

| ID | Fixture | Request and expected effect | Method and resolved route template | Body recipe | HTTP | Stable code / operation |
| --- | --- | --- | --- | --- | ---: | --- |
| 06.01 | draft † | Submitted month and ordering | `GET /api/v1/work-reports?year=YEAR&month=MONTH&status=SUBMITTED&page=1&limit=10` | — | 200 | — |
| 06.02 | draft † | Draft-only summaries | `GET /api/v1/work-reports?year=YEAR&status=DRAFT&limit=1&page=1` | — | 200 | — |
| 06.03 | draft † | Second page | `GET /api/v1/work-reports?year=YEAR&page=2&limit=1` | — | 200 | — |
| 06.04 | draft † | Check submitted details | `GET /api/v1/work-reports/ID` | — | 200 | SUBMITTED |
| 06.05 | review † | Reviewed owned submission | `GET /api/v1/work-reports/REVIEW` | — | 200 | — |

### 07 — Ownership and Permission Verification

| ID | Fixture | Request and expected effect | Method and resolved route template | Body recipe | HTTP | Stable code / operation |
| --- | --- | --- | --- | --- | ---: | --- |
| 07.01 | other † | Foreign report stays hidden | `GET /api/v1/work-reports/FOREIGN` | — | 404 | — |
| 07.02 | other † | Foreign draft update denied | `PATCH /api/v1/work-reports/FOREIGN` | foreignPatch | 404 | — |
| 07.03 | other † | Foreign submit denied | `POST /api/v1/work-reports/FOREIGN/submit` | foreignVersion | 404 | — |
| 07.04 | other † | History excludes foreign identity | `GET /api/v1/work-reports` | — | 200 | — |
| 07.05 | noRead † | Missing read permission | `GET /api/v1/work-reports/today` | — | 403 | — |
| 07.06 | noCreate † | Missing create permission | `POST /api/v1/work-reports` | create | 403 | — |
| 07.07 | noUpdate † | Missing update permission | `PATCH /api/v1/work-reports/ID` | edit | 403 | — |
| 07.08 | noSubmit † | Missing submit permission | `POST /api/v1/work-reports/ID/submit` | version | 403 | — |
| 07.09 | other † | Invalid bearer rejected | `GET /api/v1/work-reports/today` | — | 401 | — |

### 08 — Optional Attendance Regression

| ID | Fixture | Request and expected effect | Method and resolved route template | Body recipe | HTTP | Stable code / operation |
| --- | --- | --- | --- | --- | ---: | --- |
| 08.01 | optional † | Check report NOT_STARTED | `GET /api/v1/work-reports/today` | — | 200 | NOT_STARTED |
| 08.02 | optional † | Check Attendance NOT_CLOCKED_IN | `GET /api/v1/attendance/today` | — | 200 | NOT_CLOCKED_IN |
| 08.03 | optional † | Clock in · optional | `POST /api/v1/attendance/clock-in` | — | 201 | — |
| 08.04 | optional † | Check Attendance CLOCKED_IN | `GET /api/v1/attendance/today` | — | 200 | CLOCKED_IN |
| 08.05 | optional † | Reject attached report on optional session | `POST /api/v1/attendance/clock-out` | new | 409 | DWR_CLOCK_OUT_STATE_CONFLICT |
| 08.06 | optional † | Clock out · NOT_REQUIRED | `POST /api/v1/attendance/clock-out` | — | 200 | NOT_REQUIRED |
| 08.07 | optional † | Check Attendance COMPLETED | `GET /api/v1/attendance/today` | — | 200 | COMPLETED |
| 08.08 | optional † | Check report NOT_STARTED | `GET /api/v1/work-reports/today` | — | 200 | NOT_STARTED |
| 08.09 | optional † | Completed session cannot restart | `POST /api/v1/attendance/clock-in` | — | 409 | — |
| 08.10 | legacy † | Check Attendance CLOCKED_IN | `GET /api/v1/attendance/today` | — | 200 | CLOCKED_IN |
| 08.11 | legacy † | Finish optional legacy session without a body | `POST /api/v1/attendance/clock-out` | — | 200 | — |

### 09 — Mandatory Attendance Without Existing Report

| ID | Fixture | Request and expected effect | Method and resolved route template | Body recipe | HTTP | Stable code / operation |
| --- | --- | --- | --- | --- | ---: | --- |
| 09.01 | required † | Check report NOT_STARTED | `GET /api/v1/work-reports/today` | — | 200 | NOT_STARTED |
| 09.02 | required † | Check Attendance NOT_CLOCKED_IN | `GET /api/v1/attendance/today` | — | 200 | NOT_CLOCKED_IN |
| 09.03 | required † | Clock in · required | `POST /api/v1/attendance/clock-in` | — | 201 | — |
| 09.04 | required † | Check Attendance CLOCKED_IN | `GET /api/v1/attendance/today` | — | 200 | CLOCKED_IN |
| 09.05 | required † | Missing evidence keeps session active | `POST /api/v1/attendance/clock-out` | — | 409 | DWR_REQUIRED_FOR_CLOCK_OUT |
| 09.06 | required † | Semantic rejection of blank report | `POST /api/v1/attendance/clock-out` | blankCombined | 400 | DWR_INVALID_REPORT_CONTENT |
| 09.07 | required † | Supplied ID absent in session | `POST /api/v1/attendance/clock-out` | wrongId | 404 | DWR_REPORT_NOT_FOUND |
| 09.08 | required † | Check Attendance CLOCKED_IN | `GET /api/v1/attendance/today` | — | 200 | CLOCKED_IN |
| 09.09 | required † | Clock out · CREATED_AND_SUBMITTED | `POST /api/v1/attendance/clock-out` | new | 200 | CREATED_AND_SUBMITTED |
| 09.10 | required † | Check Attendance COMPLETED | `GET /api/v1/attendance/today` | — | 200 | COMPLETED |
| 09.11 | required † | Check report SUBMITTED | `GET /api/v1/work-reports/today` | — | 200 | SUBMITTED |
| 09.12 | required † | Check submitted details | `GET /api/v1/work-reports/ID` | — | 200 | SUBMITTED |
| 09.13 | required † | Replay completed session | `POST /api/v1/attendance/clock-out` | new | 409 | — |

### 10 — Mandatory Attendance With Existing Draft

| ID | Fixture | Request and expected effect | Method and resolved route template | Body recipe | HTTP | Stable code / operation |
| --- | --- | --- | --- | --- | ---: | --- |
| 10.01 | withDraft † | Check report NOT_STARTED | `GET /api/v1/work-reports/today` | — | 200 | NOT_STARTED |
| 10.02 | withDraft † | Create draft | `POST /api/v1/work-reports` | create | 201 | — |
| 10.03 | withDraft † | Check Attendance NOT_CLOCKED_IN | `GET /api/v1/attendance/today` | — | 200 | NOT_CLOCKED_IN |
| 10.04 | withDraft † | Clock in · required | `POST /api/v1/attendance/clock-in` | — | 201 | — |
| 10.05 | withDraft † | Check Attendance CLOCKED_IN | `GET /api/v1/attendance/today` | — | 200 | CLOCKED_IN |
| 10.06 | withDraft † | Independent submit blocked by active session | `POST /api/v1/work-reports/ID/submit` | version | 409 | ACTIVE_ATTENDANCE_REQUIRES_CLOCK_OUT |
| 10.07 | withDraft † | Stale combined reference | `POST /api/v1/attendance/clock-out` | wrongCombined | 409 | DWR_VERSION_CONFLICT |
| 10.08 | withDraft † | Draft reference missing content | `POST /api/v1/attendance/clock-out` | reference | 409 | DWR_CLOCK_OUT_STATE_CONFLICT |
| 10.09 | withDraft † | Concurrent create sees existing draft | `POST /api/v1/attendance/clock-out` | new | 409 | DWR_ALREADY_EXISTS |
| 10.10 | withDraft † | Check Attendance CLOCKED_IN | `GET /api/v1/attendance/today` | — | 200 | CLOCKED_IN |
| 10.11 | withDraft † | Clock out · FINALIZED_DRAFT | `POST /api/v1/attendance/clock-out` | draftBody | 200 | FINALIZED_DRAFT |
| 10.12 | withDraft † | Check Attendance COMPLETED | `GET /api/v1/attendance/today` | — | 200 | COMPLETED |
| 10.13 | withDraft † | Check report SUBMITTED | `GET /api/v1/work-reports/today` | — | 200 | SUBMITTED |
| 10.14 | withDraft † | Check submitted details | `GET /api/v1/work-reports/ID` | — | 200 | SUBMITTED |

### 11 — Mandatory Attendance With Submitted Report

| ID | Fixture | Request and expected effect | Method and resolved route template | Body recipe | HTTP | Stable code / operation |
| --- | --- | --- | --- | --- | ---: | --- |
| 11.01 | submitted † | Check report NOT_STARTED | `GET /api/v1/work-reports/today` | — | 200 | NOT_STARTED |
| 11.02 | submitted † | Create draft | `POST /api/v1/work-reports` | create | 201 | — |
| 11.03 | submitted † | Submit current draft | `POST /api/v1/work-reports/ID/submit` | version | 200 | — |
| 11.04 | submitted † | Check submitted details | `GET /api/v1/work-reports/ID` | — | 200 | SUBMITTED |
| 11.05 | submitted † | Check Attendance NOT_CLOCKED_IN | `GET /api/v1/attendance/today` | — | 200 | NOT_CLOCKED_IN |
| 11.06 | submitted † | Clock in · required | `POST /api/v1/attendance/clock-in` | — | 201 | — |
| 11.07 | submitted † | Check Attendance CLOCKED_IN | `GET /api/v1/attendance/today` | — | 200 | CLOCKED_IN |
| 11.08 | submitted † | Reject edits to submission | `POST /api/v1/attendance/clock-out` | draftBody | 409 | DWR_ALREADY_SUBMITTED |
| 11.09 | submitted † | Stale submitted reference | `POST /api/v1/attendance/clock-out` | wrongCombined | 409 | DWR_VERSION_CONFLICT |
| 11.10 | submitted † | Clock out · ALREADY_SUBMITTED | `POST /api/v1/attendance/clock-out` | reference | 200 | ALREADY_SUBMITTED |
| 11.11 | submitted † | Check Attendance COMPLETED | `GET /api/v1/attendance/today` | — | 200 | COMPLETED |
| 11.12 | submitted † | Check report SUBMITTED | `GET /api/v1/work-reports/today` | — | 200 | SUBMITTED |
| 11.13 | submitted † | Check submitted details | `GET /api/v1/work-reports/ID` | — | 200 | SUBMITTED |

### 12 — Version Conflicts and State Reconciliation

| ID | Fixture | Request and expected effect | Method and resolved route template | Body recipe | HTTP | Stable code / operation |
| --- | --- | --- | --- | --- | ---: | --- |
| 12.01 | conflict † | Check report NOT_STARTED | `GET /api/v1/work-reports/today` | — | 200 | NOT_STARTED |
| 12.02 | conflict † | Create draft | `POST /api/v1/work-reports` | create | 201 | — |
| 12.03 | conflict † | Advance stored version | `PATCH /api/v1/work-reports/ID` | edit | 200 | — |
| 12.04 | conflict † | Old draft version | `PATCH /api/v1/work-reports/ID` | stalePatch | 409 | DWR_VERSION_CONFLICT |
| 12.05 | conflict † | Old submission version | `POST /api/v1/work-reports/ID/submit` | staleSubmit | 409 | DWR_VERSION_CONFLICT |
| 12.06 | conflict † | Check draft details | `GET /api/v1/work-reports/ID` | — | 200 | DRAFT |
| 12.07 | conflict † | Check report DRAFT | `GET /api/v1/work-reports/today` | — | 200 | DRAFT |
| 12.08 | conflict † | Reconcile session status | `GET /api/v1/attendance/today` | — | 200 | — |
| 12.09 | conflict † | Reapply reviewed changes at verified version | `PATCH /api/v1/work-reports/ID` | merge | 200 | — |
| 12.10 | conflict † | Check draft details | `GET /api/v1/work-reports/ID` | — | 200 | DRAFT |

### 13 — Historical DWR and Eligibility

| ID | Fixture | Request and expected effect | Method and resolved route template | Body recipe | HTTP | Stable code / operation |
| --- | --- | --- | --- | --- | ---: | --- |
| 13.01 | history † | Tomorrow | `POST /api/v1/work-reports` | future | 409 | DWR_FUTURE_DATE |
| 13.02 | history † | Fourth preceding calendar date | `POST /api/v1/work-reports` | old | 409 | DWR_HISTORICAL_WINDOW_EXCEEDED |
| 13.03 | history † | Eligible earlier working day | `POST /api/v1/work-reports` | historical | 201 | — |
| 13.04 | history † | Check draft details | `GET /api/v1/work-reports/ID` | — | 200 | DRAFT |
| 13.05 | history † | Save edits | `PATCH /api/v1/work-reports/ID` | edit | 200 | — |
| 13.06 | history † | Submit current draft | `POST /api/v1/work-reports/ID/submit` | version | 200 | — |
| 13.07 | history † | Check submitted details | `GET /api/v1/work-reports/ID` | — | 200 | SUBMITTED |
| 13.08 | history † | Historical month filter | `GET /api/v1/work-reports?year=RYEAR&month=RMONTH&status=SUBMITTED` | — | 200 | — |
| 13.09 | prestart † | Before effective start | `POST /api/v1/work-reports` | prestart | 409 | DWR_ELIGIBILITY_NOT_STARTED |
| 13.10 | missingDate † | Check report NOT_ELIGIBLE | `GET /api/v1/work-reports/today` | — | 200 | DWR_JOINING_DATE_MISSING |
| 13.11 | preRollout † | Check report NOT_ELIGIBLE | `GET /api/v1/work-reports/today` | — | 200 | DWR_ELIGIBILITY_NOT_STARTED |

### 14 — Holiday and Approved Leave Compatibility

| ID | Fixture | Request and expected effect | Method and resolved route template | Body recipe | HTTP | Stable code / operation |
| --- | --- | --- | --- | --- | ---: | --- |
| 14.01 | holiday † | Check report NOT_REQUIRED | `GET /api/v1/work-reports/today` | — | 200 | DWR_HOLIDAY |
| 14.02 | holiday † | No report on holiday | `POST /api/v1/work-reports` | create | 409 | DWR_HOLIDAY |
| 14.03 | weeklyOff † | Check report NOT_REQUIRED | `GET /api/v1/work-reports/today` | — | 200 | DWR_WEEKLY_OFF |
| 14.04 | weeklyOff † | No report on weeklyOff | `POST /api/v1/work-reports` | create | 409 | DWR_WEEKLY_OFF |
| 14.05 | fullLeave † | Check report NOT_REQUIRED | `GET /api/v1/work-reports/today` | — | 200 | DWR_APPROVED_FULL_DAY_LEAVE |
| 14.06 | fullLeave † | No report on fullLeave | `POST /api/v1/work-reports` | create | 409 | DWR_APPROVED_FULL_DAY_LEAVE |
| 14.07 | halfLeave † | Check report NOT_STARTED | `GET /api/v1/work-reports/today` | — | 200 | NOT_STARTED |
| 14.08 | halfLeave † | Partial leave permits reporting | `POST /api/v1/work-reports` | create | 201 | — |
| 14.09 | fullLeave † | Full-day approved leave Attendance restriction | `GET /api/v1/attendance/today` | — | 200 | — |

### 15 — Unicode and Request-Body Limits

| ID | Fixture | Request and expected effect | Method and resolved route template | Body recipe | HTTP | Stable code / operation |
| --- | --- | --- | --- | --- | ---: | --- |
| 15.01 | unicode † | Check report NOT_STARTED | `GET /api/v1/work-reports/today` | — | 200 | NOT_STARTED |
| 15.02 | unicode † | Check Attendance NOT_CLOCKED_IN | `GET /api/v1/attendance/today` | — | 200 | NOT_CLOCKED_IN |
| 15.03 | unicode † | Clock in · required | `POST /api/v1/attendance/clock-in` | — | 201 | — |
| 15.04 | unicode † | Check Attendance CLOCKED_IN | `GET /api/v1/attendance/today` | — | 200 | CLOCKED_IN |
| 15.05 | unicode † | Transport overflow before validation | `POST /api/v1/attendance/clock-out` | oversize | 413 | — |
| 15.06 | unicode † | Single section over policy within transport cap | `POST /api/v1/attendance/clock-out` | sectionOverflow | 400 | DWR_INVALID_REPORT_CONTENT |
| 15.07 | unicode † | Check Attendance CLOCKED_IN | `GET /api/v1/attendance/today` | — | 200 | CLOCKED_IN |
| 15.08 | unicode † | Check report NOT_STARTED | `GET /api/v1/work-reports/today` | — | 200 | NOT_STARTED |
| 15.09 | unicode † | Clock out · CREATED_AND_SUBMITTED | `POST /api/v1/attendance/clock-out` | unicodeCombined | 200 | CREATED_AND_SUBMITTED |
| 15.10 | unicode † | Check Attendance COMPLETED | `GET /api/v1/attendance/today` | — | 200 | COMPLETED |
| 15.11 | unicode † | Check report SUBMITTED | `GET /api/v1/work-reports/today` | — | 200 | SUBMITTED |
| 15.12 | unicode † | Check submitted details | `GET /api/v1/work-reports/ID` | — | 200 | SUBMITTED |
| 15.13 | unicodeDraft † | Check report NOT_STARTED | `GET /api/v1/work-reports/today` | — | 200 | NOT_STARTED |
| 15.14 | unicodeDraft † | Multilingual standalone creation above 16 KiB | `POST /api/v1/work-reports` | unicode | 201 | — |
| 15.15 | unicodeDraft † | Multilingual versioned edit above 16 KiB | `PATCH /api/v1/work-reports/ID` | unicodeEdit | 200 | — |
| 15.16 | unicodeDraft † | Create over 64 KiB | `POST /api/v1/work-reports` | oversizeCreate | 413 | — |
| 15.17 | unicodeDraft † | Edit over 64 KiB | `PATCH /api/v1/work-reports/ID` | oversizePatch | 413 | — |
| 15.18 | unicodeDraft † | Verify retained Unicode | `GET /api/v1/work-reports/ID` | — | 200 | DRAFT |
| 15.19 | unicodeDraft † | Clock-in stays at 16 KiB | `POST /api/v1/attendance/clock-in` | over16 | 413 | — |

### 16 — Final Read-Only Regression

| ID | Fixture | Request and expected effect | Method and resolved route template | Body recipe | HTTP | Stable code / operation |
| --- | --- | --- | --- | --- | ---: | --- |
| 16.01 | * | Current employee identity | `GET /api/v1/auth/me` | — | 200 | — |
| 16.02 | * | Today after scenarios | `GET /api/v1/work-reports/today` | — | 200 | — |
| 16.03 | * | Attendance after scenarios | `GET /api/v1/attendance/today` | — | 200 | — |
| 16.04 | * | Calendar reconciliation | `GET /api/v1/attendance/history?year=YEAR&month=MONTH` | — | 200 | — |
| 16.05 | * | Final report history | `GET /api/v1/work-reports?year=YEAR&month=MONTH&page=1&limit=20` | — | 200 | — |
| 16.06 | * † | Final tracked owned detail | `GET /api/v1/work-reports/ID` | — | 200 | — |
| 16.07 | * | API liveness after checks | `GET /api/health/live` | — | 200 | — |
