# Employee Leave API - Stages 10C through 10H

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

For the additive reporting contract on the same Attendance routes, see the
[Stage 11E Attendance API examples](attendance-api.md). Leave coverage rules in this
section apply to the clock-in decision. Finalizing an existing required session preserves
approved coverage and its balance counters.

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

### Stage 10G and 10H verification

The employee Leave UI and Attendance integration are in place. Stage 10G manual browser
verification and the ordinary Stage 10F employee Postman flows were reported by the developer.
Stage 10H ran 307 backend Node tests including the Holiday suite, 28 authentication checks
and 83 frontend tests. All 418 passed, with no failed or skipped tests. Lint and build passed.
The parallel frontend run reported a DevFrame port 9777 conflict. Serial execution passed cleanly.
91 selected tests passed in each of Asia/Kolkata, UTC and America/Los_Angeles (repeats excluded).
The 13 additions are 11 mocked lifecycle/rollback tests in leaveClosure.test.js and two pure
guard tests in leaveReplicaGuard.test.js. No actual database or live collection runs occurred.

The new HTTP tests reuse leaveFixture.js and mock persistence. They exercise application and
internal review through the lifecycle, reconcile balances and check Attendance results.
They do not prove replica isolation. Future HR integration must authorize reviewers and scope
their access before invoking the internal services, enforce independent review and preserve
transactional rechecks. No public review endpoint exists. Calendar edits can change derived
day labels. Stored charges and session policy remain historical evidence. Future holiday writes
need coordination with concurrent applications and reviews. A single session cannot establish
which half was worked.

### Developer checklist for Stage 10F folder 06 (requests 41-48)

The collection export was unavailable. The range below identifies the folder only. Match each
request by its actual script guard and label before running. Individual numbers are unconfirmed.
Do not run all modes together. All rows passed with mocks and remain pending live.

Use leaveWriteTest=NO, leaveApprovedFixtureTest=YES, approvedFixtureDate=YYYY-MM-DD,
approvedFixtureCoverage from the table, and attendanceWriteTest=NO. Confirm the signed-in
employee owns the existing approved fixture. Read the correct history month (200), verify
segments, paid/unpaid totals and classification, and check today (200) if dates match.

| Fixture | Mode | Requests | Expected read state | Optional write on clean eligible today |
| --- | --- | --- | --- | --- |
| A paid full | FULL_DAY | 41-48 matching guards | ON_LEAVE, paid 1 | 409, no row |
| B paid first | HALF_DAY | 41-48 matching guards | first 0.5 | 201 open, 200 close |
| C paid second | HALF_DAY | 41-48 matching guards | second 0.5 | 201 open, 200 close |
| D opposite paid | COMBINED | 41-48 matching guards | ON_LEAVE, paid 1, two ordered halves | 409, no row |
| E paid and unpaid | COMBINED | 41-48 matching guards | ON_LEAVE, 0.5 each | 409, no row |
| F approved and pending | HALF_DAY | 41-48 matching guards | only approved half visible | 201 open, 200 close |
| G half with PRESENT | HALF_DAY | 41-48 matching reads | PRESENT plus 0.5 leave | none |
| H past working half without session | HALF_DAY | 41-48 matching reads | ABSENT, uncovered 0.5 | none |

Only after explicit approval on a disposable employee with no session today, enable
attendanceWriteTest=YES for the intended clock operation. Even an expected conflict is a
write attempt. Read back state, check the same session closed or no row appeared and leave
is unchanged. Never retry ambiguous outcomes automatically. Reset both opt-in flags to NO
even after failure. No live fixture creation is authorized here.

### Disposable replica procedure for Stage 10H

From backend, node src/tests/leaveReplica.js --plan lists the 17 Stage 10H races in brief
order. The broader historical checklist below is separate. Cases 3/4 use sufficient/scarce
funds. Cases 12-14 use full, single half and completing opposite half. Case 16 also races
two completions. A start barrier releases the contenders. Each case checks outcomes and
reads persisted requests, balance, employee version and attendance independently.

### Stage 10H.1 — Ubuntu Virtual Machine Approach

Proposed, pending approval and actual guest verification. Windows 10 stays unchanged until
separate hypervisor approval. Oracle VirtualBox 7.2.24 Windows x64 base installer
https://download.virtualbox.org/virtualbox/7.2.24/VirtualBox-7.2.24-175303-Win.exe
requires elevation and drivers. Verify Oracle signature and SHA256SUMS first. Avoid bridged
and host-only adapters, USB integration and Extension Pack. Stop if a reboot is requested.
No automatic startup. Obtain separate approval for the ISO and guest downloads.

From https://releases.ubuntu.com/24.04/ obtain ubuntu-24.04.5-live-server-amd64.iso,
SHA256SUMS and SHA256SUMS.gpg. Follow https://ubuntu.com/tutorials/how-to-verify-ubuntu
to authenticate the image signing key via its full fingerprint. From that download folder
use the bundled Git GPG with a separate temporary keyring containing only the verified key.

~~~powershell
& 'C:\Program Files\Git\usr\bin\gpg.exe' --homedir $keyring --verify SHA256SUMS.gpg SHA256SUMS
if ($LASTEXITCODE) { throw 'Signature failure' }
$iso = 'ubuntu-24.04.5-live-server-amd64.iso'
$matchesForIso = @(Get-Content SHA256SUMS | Where-Object { $_.EndsWith($iso) })
if ($matchesForIso.Count -ne 1 -or (Get-FileHash $iso).Hash -ne $matchesForIso[0].Substring(0,64)) { throw 'ISO hash failure' }
~~~

Create HRMS-Test-Environment in D:\HRMS-VMs using Ubuntu 64-bit, skip unattended setup,
2 virtual CPUs, 4096 MB, one new 25 GB dynamic VDI, NAT only, no forwarding, clipboard,
drag-and-drop, shares or physical disks. Close excess host apps before starting. Boot ISO,
select Server without desktop, standard GA kernel, use only the new virtual disk, create
hrmstest with a unique guest password, skip SSH and optional snaps, eject ISO and reboot
the guest. Start later via VirtualBox Manager. Check before installing anything in guest.

~~~bash
set -euo pipefail
umask 077
cat /etc/os-release
uname -rm
grep -qw avx /proc/cpuinfo
free -h
df -h "$HOME"
timedatectl
ip -br address
ip route
command -v apt python3 ss
~~~

Require Noble amd64 with AVX, correct time (UTC fine), and compatible kernel. Prefer
6.8 GA. Check https://www.mongodb.com/docs/manual/release-notes/8.0/ for kernel caveats.
Only in the approved guest, use the signed Noble repository documented at
https://www.mongodb.com/docs/v8.0/tutorial/install-mongodb-on-ubuntu/ . Extract only
mongod from the authenticated package so no default service is installed.

~~~bash
mkdir -p "$HOME/hrms-tools"
cd "$HOME/hrms-tools"
sudo apt-get update
sudo apt-get install --no-install-recommends curl ca-certificates gnupg xz-utils libcurl4t64 libssl3t64
curl -fsSLo server.asc https://pgp.mongodb.com/server-8.0.asc
gpg --show-keys --fingerprint server.asc
# Pause and verify the MongoDB 8.0 signing fingerprint independently before trusting it.
gpg --dearmor -o server.gpg server.asc
sudo install -m 644 server.gpg /usr/share/keyrings/mongodb-server-8.0.gpg
echo 'deb [arch=amd64 signed-by=/usr/share/keyrings/mongodb-server-8.0.gpg] https://repo.mongodb.org/apt/ubuntu noble/mongodb-org/8.0 multiverse' | sudo tee /etc/apt/sources.list.d/mongodb-org-8.0.list
sudo apt-get update
apt-cache policy mongodb-org-server
apt-get download mongodb-org-server=8.0.40
dpkg-deb -x mongodb-org-server_8.0.40_amd64.deb extracted
install -D -m 755 extracted/usr/bin/mongod mongodb/bin/mongod
ldd mongodb/bin/mongod
# Stop for any missing library, unsupported kernel or unexpected release.
mongodb/bin/mongod --version
nodefile=node-v22.23.2-linux-x64.tar.xz
base=https://nodejs.org/dist/v22.23.2
curl -fsSLO "$base/$nodefile"
curl -fsSLO "$base/SHASUMS256.txt"
grep -F "  $nodefile" SHASUMS256.txt | sha256sum -c -
tar -xf "$nodefile"
export PATH="$HOME/hrms-tools/node-v22.23.2-linux-x64/bin:$PATH"
node -v
npm -v
~~~

Transfer the reviewed tar and manifest only via a temporary read-only virtual optical
image (VirtualBox virtual ISO builder). Never share the project root. Compare the archive
hash against Get-FileHash on Windows before extracting into a new guest directory.
The closure test and fixture are included as references only. The app and database startup
graph is intentionally excluded. Only run the replica guard test in this subset.

~~~bash
sudo mkdir -p /mnt/hrms
sudo mount -o ro /dev/sr0 /mnt/hrms
sha256sum /mnt/hrms/backend.tar
# Compare with Windows before continuing.
mkdir "$HOME/backend"
cd "$HOME/backend"
tar -xf /mnt/hrms/backend.tar
sha256sum -c /mnt/hrms/manifest.sha256
sudo umount /mnt/hrms
npm ci --ignore-scripts --no-audit --no-fund
npm ls mongoose mongodb
node --test src/tests/leaveReplicaGuard.test.js
node src/tests/leaveReplica.js --plan
~~~

Eject transfer media. Disconnect the NAT cable in VirtualBox before database work.
Reconnect NAT only for approved maintenance with mongod stopped. Never forward 49197.
For future sync rebuild from the current Windows files listed in manifest.sha256, reviewing
any changed imports first. From backend in PowerShell use the following with a new empty
output directory in $out and the previously approved manifest path in $previous.

~~~powershell
$files = Get-Content $previous | ForEach-Object { ($_ -split '  ',2)[1] }
if ($files | Where-Object { $_ -notmatch '^(src/[a-zA-Z0-9_./-]+\.js|package(-lock)?\.json|docs/leave-api\.md)$' -or $_.Contains('..') }) { throw 'Review manifest' }
$files | ForEach-Object { (Get-FileHash -LiteralPath $_).Hash.ToLower() + '  ' + $_ } | Set-Content "$out\manifest.sha256" -Encoding ascii
tar.exe -cf "$out\backend.tar" -- $files
if ($LASTEXITCODE) { throw 'Archive failed' }
Get-FileHash "$out\backend.tar"
~~~

Run as hrmstest in the same Bash session. Confirm only loopback connectivity and no
default route. Use a fresh plan per launch. Preparation creates a private directory and
plan only. The launch records the exact child PID, boot ID, path and start tick.

~~~bash
ip -br address
ip route
ip -6 route
ip link show lo
test -z "$(ss -H -ltn 'sport = :49197')"
test -z "${MONGO_URI+x}${MONGODB_URI+x}"
plan=$(node src/tests/leaveReplica.js --prepare)
field() { node -p 'JSON.parse(process.argv[1])[process.argv[2]]' "$plan" "$1"; }
run=$(field run)
uri=$(field uri)
folder=$(field folder)
rs=$(field set)
export NODE_ENV=test HRMS_10H_RUN="$run" HRMS_10H_URI="$uri" HRMS_10H_OPT_IN=DISPOSABLE_ONLY
exe="$HOME/hrms-tools/mongodb/bin/mongod"
"$exe" --dbpath "$folder" --logpath "$folder/mongod.log" --bind_ip 127.0.0.1 --port 49197 --replSet "$rs" &
child=$!
node --input-type=module - "$child" "$exe" <<'JS'
import {checkInput,linuxStart} from './src/tests/leaveReplica.js';
import {readFileSync,writeFileSync} from 'node:fs';
const pid=Number(process.argv[2]), exe=process.argv[3];
const started=linuxStart(readFileSync('/proc/'+pid+'/stat','utf8'));
const boot=readFileSync('/proc/sys/kernel/random/boot_id','utf8').trim();
writeFileSync(checkInput(process.env).folder+'/hrms-owner.json',JSON.stringify({pid,exe,started,boot}),{flag:'wx'});
JS
# Wait for startup, inspect the dedicated log if necessary.
ss -ltnp 'sport = :49197'
node src/tests/leaveReplica.js --owner
~~~

Only after ownership passes, initialize once. The direct client omits the set option
only for the uninitialized handshake. Verify process, directory and replica configuration
before initiating. Never replace a failed check with a different URI.

~~~bash
node --input-type=module <<'JS'
import {checkOwner,checkInput} from './src/tests/leaveReplica.js';
import mongoose from 'mongoose';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const t=checkInput(process.env);
await checkOwner(t);
const client=new mongoose.mongo.MongoClient(t.uri.replace('replicaSet='+t.set+'&',''),{serverSelectionTimeoutMS:5000});
try {
  await client.connect();
  const admin=client.db('admin');
  const {parsed:p}=await admin.command({getCmdLineOpts:1});
  assert.equal(p.storage.dbPath,t.folder);
  assert.equal(p.replication.replSet,t.set);
  assert.equal(p.net.bindIp,'127.0.0.1');
  assert.equal(p.net.port,49197);
  const hello=await admin.command({hello:1});
  assert.ok(hello.isreplicaset && !hello.setName);
  assert.equal((await admin.command({serverStatus:1})).pid,JSON.parse(readFileSync(t.folder+'/hrms-owner.json')).pid);
  await checkOwner(t);
  await admin.command({replSetInitiate:{_id:t.set,members:[{_id:0,host:'localhost:49197'}]}});
} finally { await client.close(); }
JS
# Wait for election. Retry only readiness if electing.
node src/tests/leaveReplica.js --ready
node --test src/tests/leaveReplicaGuard.test.js
ps -p "$child" -o pid,rss,%cpu
df -h "$folder"
free -h
~~~

Stop here for 10H.1. Only after separate 10H.2 approval repeat --owner and --ready on
a working day before 23:00 Asia/Kolkata and invoke node src/tests/leaveReplica.js --run
once. Expect 17 passes. No API forwarding or Stage 10H.3 business fixtures here.

For graceful shutdown pin the original process before rechecking the listener. Keep
the shell and variables until exit. Never signal a stale PID.

~~~bash
python3 - "$child" <<'PY'
import os, signal, subprocess, sys, json
from pathlib import Path
pid=int(sys.argv[1])
fd=os.pidfd_open(pid)
plan=json.loads(subprocess.check_output(['node','--input-type=module','-e',
  'import {checkInput} from "./src/tests/leaveReplica.js";console.log(JSON.stringify(checkInput(process.env)))']))
if json.loads((Path(plan['folder'])/'hrms-owner.json').read_text())['pid'] != pid:
    raise RuntimeError('wrong child')
subprocess.run(['node','src/tests/leaveReplica.js','--owner'],check=True)
signal.pidfd_send_signal(fd,signal.SIGTERM)
PY
wait "$child"
test -z "$(ss -H -ltn 'sport = :49197')"
sudo poweroff
~~~

Restart via VirtualBox Manager, restore PATH and cd ~/backend, verify network isolation,
repeat planning and launch with a fresh run. Never repoint old ownership files. After
shutdown retain data unless explicitly removing the exact canonical run folder whose
plan, owner and run match. Reject symlinks. Discard only reviewed transfer artifacts
after hash verification. Preserve the VM for future isolated testing. Never remove a VM
without separate approval.


#### Historical Windows PowerShell 5.1 reference

Windows 10 is outside the supported native MongoDB target for this plan. Do not use this procedure on this host. Ubuntu above is the selected approach.

No server, shell, Docker CLI or reusable replica was found. The five offline guards and
17-case plan passed. Actual process checks and topology are pending. Use a dedicated trusted
local machine with no forwarding or untrusted local users. This instance has no authentication.
After separate download approval obtain a compatible Windows x64 Community Server ZIP from
https://www.mongodb.com/try/download/community and verify its published SHA-256. Check OS
and CPU compatibility first. If unsupported, stop. No service, PATH change or mongosh needed.
Reserve a few GB of free disk and RAM for a small local run. The following commands assume
a fresh PowerShell window. Keep it open to retain the process handle.

~~~powershell
Set-Location 'D:\VS Code\HRMS_DataVidwan\backend'
$ErrorActionPreference = 'Stop'
node -v
npm.cmd -v
Get-Command mongod,mongosh,docker -ErrorAction SilentlyContinue
Get-NetTCPConnection -State Listen | Where-Object LocalPort -eq 49197
node --check src/tests/leaveReplica.js
node --check src/tests/leaveReplicaGuard.test.js
node --test src/tests/leaveReplicaGuard.test.js
node src/tests/leaveReplica.js --plan
~~~

Only after approval, save the official ZIP as Downloads\hrms-mongo.zip. Use fresh storage.

~~~powershell
$zip = "$HOME\Downloads\hrms-mongo.zip"
$hash = Read-Host 'Published SHA256'
if ($hash -notmatch '^[0-9a-fA-F]{64}$' -or (Get-FileHash $zip).Hash -ne $hash) { throw 'Hash mismatch' }
$bin = Join-Path $env:LOCALAPPDATA 'hrms10h-tools'
if (Test-Path $bin) { throw 'Tools folder already exists' }
Expand-Archive -LiteralPath $zip -DestinationPath $bin
$servers = @(Get-ChildItem $bin -Recurse -Filter mongod.exe -File)
if ($servers.Count -ne 1) { throw 'Expected one server' }
$exe = $servers[0].FullName
& $exe --version
if ($LASTEXITCODE) { throw 'Incompatible server' }
if ((Test-Path Env:MONGO_URI) -or (Test-Path Env:MONGODB_URI)) { throw 'Use a clean shell' }
if (@(Get-NetTCPConnection -State Listen | Where-Object LocalPort -eq 49197).Count) { throw 'Port occupied' }
$plan = node src/tests/leaveReplica.js --prepare | ConvertFrom-Json
if ($LASTEXITCODE -or $plan.run -notmatch '^[a-f0-9]{24}$') { throw 'Preparation failed' }
$env:NODE_ENV = 'test'
$env:HRMS_10H_RUN = $plan.run
$env:HRMS_10H_URI = $plan.uri
$env:HRMS_10H_OPT_IN = 'DISPOSABLE_ONLY'
$folder = $plan.folder
$arguments = '--dbpath "{0}" --logpath "{0}\mongod.log" --bind_ip 127.0.0.1 --port 49197 --replSet {1}' -f $folder,$plan.set
$server = Start-Process -FilePath $exe -ArgumentList $arguments -WindowStyle Hidden -PassThru
$owner = @{ pid=$server.Id; started=$server.StartTime.ToUniversalTime().Ticks.ToString(); exe=$exe }
$ownerFile = Join-Path $folder 'hrms-owner.json'
New-Item -ItemType File -Path $ownerFile -Value ($owner | ConvertTo-Json -Compress) | Out-Null
~~~

Preparation only creates a random temp folder and hrms-plan.json. The separate launch records
PID, executable and start ticks. Wait for the listener. If ownership fails, stop and inspect
the recorded process and dedicated mongod.log. Never initialize another listener.

~~~powershell
function Confirm-HrmsReplicaOwner {
    if ($server.HasExited -or $server.Id -ne $owner.pid) { throw 'Original server gone' }
    node src/tests/leaveReplica.js --owner
    if ($LASTEXITCODE) { throw 'Ownership failed' }
}
Confirm-HrmsReplicaOwner
@'
import { checkInput } from "./src/tests/leaveReplica.js";
import mongoose from "mongoose";
import assert from "node:assert/strict";
const t = checkInput(process.env);
const client = new mongoose.mongo.MongoClient(t.uri.replace("replicaSet="+t.set+"&",""), {serverSelectionTimeoutMS:5000});
try {
  await client.connect();
  const admin = client.db("admin");
  const {parsed:p} = await admin.command({getCmdLineOpts:1});
  assert.equal(p.storage.dbPath,t.folder);
  assert.equal(p.replication.replSet,t.set);
  assert.equal(p.net.bindIp,"127.0.0.1");
  assert.equal(p.net.port,49197);
  const hello = await admin.command({hello:1});
  assert.ok(hello.isreplicaset && !hello.setName);
  await admin.command({replSetInitiate:{_id:t.set,members:[{_id:0,host:"localhost:49197"}]}});
} finally { await client.close(); }
'@ | node --input-type=module
if ($LASTEXITCODE) { throw 'Inspect initialization before proceeding' }
~~~

After election, run the metadata check. It requires the exact replica name, single member,
primary, session support, matching storage and only system databases. It closes the client
without creating collections. If still electing repeat only the readiness check.

~~~powershell
node src/tests/leaveReplica.js --ready
if ($LASTEXITCODE) { throw 'Replica not ready' }
~~~

**Stage 10H.2 only**, after approval, on a working day before 23:00 IST, repeat readiness
and then run the following once. This creates a lock, collections, indexes and fixtures.

~~~powershell
node src/tests/leaveReplica.js --run
~~~

Expect 17 PASS lines and exit zero. Never repeat a used run. Keep the isolated process
running only during supervised work. For shutdown in the original shell use the recorded
process handle and validate the connected PID before issuing a graceful shutdown.

~~~powershell
Confirm-HrmsReplicaOwner
@'
import mongoose from "mongoose";
import {checkInput} from "./src/tests/leaveReplica.js";
import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";
const t = checkInput(process.env);
const owner = JSON.parse(await readFile(t.folder+"/hrms-owner.json","utf8"));
const client = new mongoose.mongo.MongoClient(t.uri,{serverSelectionTimeoutMS:5000});
try {
  await client.connect();
  const admin = client.db("admin");
  assert.equal((await admin.command({serverStatus:1})).pid,owner.pid);
  assert.equal((await admin.command({hello:1})).setName,t.set);
  try { await admin.command({shutdown:1}); }
  catch (e) { if (!(e instanceof mongoose.mongo.MongoNetworkError)) throw e; }
} finally { await client.close(); }
'@ | node --input-type=module
if ($LASTEXITCODE -or !$server.WaitForExit(60000)) { throw 'Inspect original server' }
~~~

Confirm the port is free. For a restart prefer a new run with the verified executable,
starting at the clean-shell checks. Never reuse old markers. No automated deletion.
After shutdown verify the canonical temp directory equals hrms10h_ plus the recorded run,
the plan URI and set match, and the owner file matches the stopped process. Reject junctions,
symlinks and uncertain paths. Retain the directory on any discrepancy. Only the exact
generated folder may be discarded manually. Never drop databases or stop services.

For read-only query review on representative isolated data, use explain("executionStats")
on owned history, overlap and monthly approved filters with their actual sorts and limits.
Check index scans, blocking sorts and examined/returned ratios before proposing new indexes.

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
