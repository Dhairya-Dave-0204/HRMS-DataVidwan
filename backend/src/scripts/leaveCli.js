import { basename } from "node:path";
import {
  configureDatabaseDns,
  databaseOptions,
} from "#src/config/databaseSetup";
import mongoose from "mongoose";

export class LeaveScriptError extends Error {}

export function options(args, allowed = []) {
  const result = { dryRun: false };
  for (const arg of args) {
    if (arg === "--dry-run" && !result.dryRun) {
      result.dryRun = true;
      continue;
    }
    const match = /^--([a-z-]+)=([^=\s]+)$/.exec(arg);
    if (
      !match ||
      !allowed.includes(match[1]) ||
      Object.hasOwn(result, match[1])
    ) {
      throw new LeaveScriptError("Unsupported, malformed or repeated option.");
    }
    result[match[1]] = match[2];
  }
  return result;
}

const commands = {
  "migrateLeaveEligibility.js": "migrate:leave-eligibility",
  "migrateLeavePermission.js": "migrate:leave-permission",
  "provisionLeaveBalances.js": "provision:leave-balances",
  "initWorkReports.js": "init:work-reports",
  "initLeave.js": "init:leave",
};

const safeNames = new Set([
  "Error",
  "TypeError",
  "ReferenceError",
  "RangeError",
  "SyntaxError",
  "ValidationError",
  "MongoParseError",
  "MongoInvalidArgumentError",
  "MongoNetworkError",
  "MongoServerError",
  "MongoServerSelectionError",
  "MongoNetworkTimeoutError",
  "MongoOperationTimeoutError",
  "MongoNotConnectedError",
  "MongoCompatibilityError",
  "MongoTransactionError",
]);
const safeCodes = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEOUT",
  "ETIMEDOUT",
  "ENOTFOUND",
  "EAI_AGAIN",
  "ENODATA",
  "ESERVFAIL",
  "EREFUSED",
  "ENETUNREACH",
  "ERR_TLS_CERT_ALTNAME_INVALID",
  "CERT_HAS_EXPIRED",
  "ERR_INVALID_URL",
]);

export function diagnostic(error, stage) {
  if (error instanceof LeaveScriptError)
    return { name: "LeaveScriptError", description: error.message };
  const name = safeNames.has(error?.name) ? error.name : "Error";
  const cause = error?.cause;
  const code = [error?.code, cause?.code].find(
    (value) => Number.isSafeInteger(value) || safeCodes.has(value),
  );
  const dnsFailure = [error, cause].some((item) =>
    ["querySrv", "queryTxt", "getaddrinfo"].includes(item?.syscall),
  );
  let description =
    "Check database connectivity and the command configuration.";
  if (dnsFailure)
    description =
      "DNS lookup failed. Check SRV/TXT resolution and resolver access.";
  else if (code === 18) description = "Database authentication failed.";
  else if (code === 13)
    description = "Database account lacks the required permission.";
  else if (code === 11000)
    description = "Duplicate key. Review existing records and indexes.";
  else if (stage === "environment")
    description = "Check development environment and MONGODB_URI.";
  else if (stage === "client setup")
    description = "Check MongoDB URI format and client options.";
  else if (["TypeError", "ReferenceError", "SyntaxError"].includes(name)) {
    description =
      "Unexpected script error. Check the failing stage and driver API.";
  } else if (name === "MongoServerSelectionError") {
    description =
      "No reachable database server. Check DNS, network and Atlas access rules.";
  }
  return { name, ...(code !== undefined && { code }), description };
}

// Keep the native client isolated from Mongoose model initialization.
export async function withDatabase(client, operation, stage = () => {}) {
  let failed = false;
  try {
    stage("connection");
    await client.connect();
    stage("database selection");
    const db = client.db();
    stage("command execution");
    return await operation(db);
  } catch (error) {
    failed = true;
    throw error;
  } finally {
    if (!failed) stage("disconnect");
    try {
      await client.close();
    } catch (error) {
      // Preserve the original error if cleanup also fails.
      if (!failed) throw error;
    }
  }
}

export async function run(parse, operation) {
  const command = commands[basename(process.argv[1])] ?? "leave";
  let stage = "arguments";
  try {
    const args = parse(process.argv.slice(2));
    stage = "environment";
    const { env } = await import("#src/config/environment");
    if (env.NODE_ENV !== "development")
      throw new LeaveScriptError("Development mode required.");
    stage = "DNS setup";
    configureDatabaseDns(env.NODE_ENV);
    stage = "client setup";
    const client = new mongoose.mongo.MongoClient(
      env.MONGO_URI,
      databaseOptions(),
    );
    await withDatabase(
      client,
      (db) => operation(db, args),
      (value) => {
        stage = value;
      },
    );
  } catch (error) {
    if ((process.env.NODE_ENV || "development") === "development") {
      console.error("[Leave]", { command, stage, ...diagnostic(error, stage) });
    } else {
      console.error("Leave commands require development mode.");
    }
    process.exitCode = 1;
  }
}
