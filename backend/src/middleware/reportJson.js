import { json } from "express";

export const parseReportJson = json({ limit: "64kb", strict: false });
