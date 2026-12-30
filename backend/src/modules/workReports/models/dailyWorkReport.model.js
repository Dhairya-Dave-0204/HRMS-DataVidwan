import mongoose from "mongoose";
import { REPORT_POLICY, REPORT_SECTIONS, REPORT_STATUS } from "#src/config/workReport";
import { calendarDate, isCanonicalDate, organizationTime, timestamp } from "#src/modules/attendance/utils/attendance.utils";

const feedback = new mongoose.Schema({
  remarks: { type: String, cast: false, trim: true, required: true, maxlength: 500 },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  reviewedAt: { type: Date, set: timestamp, required: true },
}, { _id: false, strict: "throw" });

const schema = new mongoose.Schema({
  employeeId: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true, immutable: true },
  reportDate: { type: Date, required: true, immutable: true, set: calendarDate, validate: isCanonicalDate },
  ...Object.fromEntries(REPORT_SECTIONS.map(key => [key, {
    type: String, cast: false, trim: true, default: "", maxlength: REPORT_POLICY.maxSectionLength,
    validate: value => typeof value === "string",
  }])),
  status: { type: String, cast: false, enum: Object.values(REPORT_STATUS), required: true, default: REPORT_STATUS.DRAFT },
  submittedAt: { type: Date, set: timestamp, default: null },
  managerFeedback: { type: feedback, default: null },
}, { timestamps: true, autoCreate: false, autoIndex: false, optimisticConcurrency: true });

schema.index({ employeeId: 1, reportDate: -1 }, { unique: true });
schema.index({ employeeId: 1, status: 1, reportDate: -1 });
schema.post("init", function () { this.$locals.wasSubmitted = this.status === REPORT_STATUS.SUBMITTED; });
schema.post("save", function () { this.$locals.wasSubmitted = this.status === REPORT_STATUS.SUBMITTED; });
schema.pre("validate", function () {
  if (this.$locals.wasSubmitted && [...REPORT_SECTIONS, "status", "submittedAt"].some(key => this.isModified(key))) {
    this.invalidate("status", "Submitted content is locked.");
  }
  if (this.status === REPORT_STATUS.DRAFT) {
    if (this.submittedAt) this.invalidate("submittedAt", "Draft has a submission timestamp.");
    if (this.managerFeedback) this.invalidate("managerFeedback", "Draft has feedback.");
    return;
  }
  if (!REPORT_SECTIONS.some(key => this[key]?.trim())) this.invalidate("status", "A report section is required.");
  if (!this.submittedAt || (this.reportDate && organizationTime(this.submittedAt, REPORT_POLICY.timezone).date <
      this.reportDate.toISOString().slice(0, 10))) this.invalidate("submittedAt", "Invalid submission time.");
  if (this.managerFeedback?.reviewedAt < this.submittedAt && this.managerFeedback) {
    this.invalidate("managerFeedback", "Review precedes submission.");
  }
});
export const DailyWorkReport = mongoose.model("DailyWorkReport", schema);
