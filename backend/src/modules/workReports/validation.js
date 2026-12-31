import { ApiError } from "#src/utils/ApiError";

import { REPORT_SECTIONS, REPORT_POLICY } from "#src/config/workReport";

import { parseCalendarDate } from "#src/modules/attendance/utils/attendance.utils";

export function parseInput(action, body) {
  const invalid = () => {
    throw new ApiError(400, "Invalid work report input.");
  };
  if (!body || Object.getPrototypeOf(body) !== Object.prototype) invalid();
  const keys = Object.keys(body);
  const allowed =
    action === "submit"
      ? ["version"]
      : [...REPORT_SECTIONS, action === "create" ? "reportDate" : "version"];
  if (keys.some((k) => !allowed.includes(k))) invalid();
  let reportDate;
  if (action === "create") {
    try {
      reportDate = parseCalendarDate(body.reportDate);
    } catch {
      invalid();
    }
  } else if (
    !Number.isSafeInteger(body.version) ||
    body.version < 0 ||
    (action === "update" && keys.length < 2)
  )
    invalid();
  const sections = {};
  for (const key of REPORT_SECTIONS.filter((k) => Object.hasOwn(body, k))) {
    if (
      typeof body[key] !== "string" ||
      body[key].trim().length > REPORT_POLICY.maxSectionLength
    )
      invalid();
    sections[key] = body[key].trim();
  }
  return { reportDate, version: body.version, sections };
}

export function parseClockOutReport(body) {
  function invalid() {
    const code = "DWR_INVALID_REPORT_CONTENT";
    throw new ApiError(400, code, [{ code }]);
  }
  if (!body || Object.getPrototypeOf(body) !== Object.prototype) invalid();
  const { reportId, expectedVersion } = body;
  const absent = reportId === null && expectedVersion === null;
  if (
    !absent &&
    (typeof reportId !== "string" ||
      !/^[a-f\d]{24}$/i.test(reportId) ||
      !Number.isSafeInteger(expectedVersion) ||
      expectedVersion < 0)
  )
    invalid();

  const keys = Object.keys(body);
  if (!absent && keys.length === 2) return { reportId, expectedVersion };
  if (
    keys.length !== REPORT_SECTIONS.length + 2 ||
    !Object.hasOwn(body, "reportId") ||
    !Object.hasOwn(body, "expectedVersion")
  )
    invalid();
  const sections = {};
  for (const key of REPORT_SECTIONS) {
    if (
      !Object.hasOwn(body, key) ||
      typeof body[key] !== "string" ||
      body[key].length > REPORT_POLICY.maxSectionLength
    )
      invalid();
    sections[key] = body[key].trim();
  }
  if (!Object.values(sections).some(Boolean)) invalid();
  return { reportId, expectedVersion, sections };
}
