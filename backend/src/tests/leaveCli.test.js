import test from "node:test";
import assert from "node:assert/strict";
import dns from "node:dns";
import mongoose from "mongoose";
import { configureDatabaseDns, databaseOptions } from "#src/config/databaseSetup";
import { diagnostic, run, withDatabase } from "#src/scripts/leaveCli";

test("development-only DNS and shared connection options", (t) => {
  const set = t.mock.method(dns, "setServers", () => {});
  configureDatabaseDns("production");
  configureDatabaseDns("test");
  assert.equal(set.mock.callCount(), 0);
  configureDatabaseDns("development");
  assert.deepEqual(set.mock.calls[0].arguments[0], ["8.8.8.8", "8.8.4.4"]);
  assert.deepEqual(databaseOptions(), {
    serverSelectionTimeoutMS: 10000, connectTimeoutMS: 10000,
    maxPoolSize: 10, minPoolSize: 0, maxIdleTimeMS: 60000,
  });
});

test("native client keeps URI database selection without connecting", () => {
  for (const [path, expected] of [["/fixture", "fixture"], ["/", "test"]]) {
    const client = new mongoose.mongo.MongoClient("mongodb+srv://cluster.example.test" + path, databaseOptions());
    assert.equal(client.db().databaseName, expected);
  }
});

test("diagnostics distinguish DNS, authentication and code failures without raw data", () => {
  const secret = "mongodb://private:password@example.test";
  const error = Object.assign(new Error(secret), {
    name: "MongoServerSelectionError", cause: { syscall: "querySrv", code: "ECONNREFUSED", message: secret },
  });
  const result = diagnostic(error, "connection");
  assert.equal(result.code, "ECONNREFUSED");
  assert.match(result.description, /DNS/);
  assert.match(diagnostic({ code: 18 }, "connection").description, /authentication/);
  assert.match(diagnostic(new TypeError(secret), "command execution").description, /script error/);
  for (const input of [error, { name: secret, code: secret, message: secret }]) {
    assert.ok(!JSON.stringify(diagnostic(input, "connection")).includes(secret));
  }
});

for (const failure of ["connection", "database selection", "command execution", "disconnect"]) {
  test("reports " + failure + " and closes the isolated client", async () => {
    let stage;
    let closed = false;
    function check() {
      if (stage === failure) throw new Error(failure);
    }
    const client = {
      connect: check, db: check,
      close() {
        closed = true;
        if (failure === "connection") throw new Error("secondary failure");
        check();
      },
    };
    await assert.rejects(withDatabase(client, check, (next) => { stage = next; }), { message: failure });
    assert.equal(stage, failure);
    assert.ok(closed);
  });
}

test("all four CLI entry names use DNS before native connect and report sanitized failures", async (t) => {
  const { argv, exitCode } = process;
  const original = process.env;
  process.env = { ...original, NODE_ENV: "development", MONGODB_URI: "mongodb://127.0.0.1:1/fixture" };
  t.after(() => {
    process.argv = argv;
    process.exitCode = exitCode;
    process.env = original;
  });
  const calls = [];
  const reports = [];
  t.mock.method(console, "error", (...args) => reports.push(args));
  t.mock.method(dns, "setServers", () => calls.push("dns"));
  t.mock.method(mongoose.mongo.MongoClient.prototype, "connect", async () => {
    calls.push("connect");
    throw Object.assign(new Error("hidden"), { code: "ECONNREFUSED", syscall: "querySrv" });
  });
  t.mock.method(mongoose.mongo.MongoClient.prototype, "close", async () => calls.push("close"));
  for (const [file, command] of Object.entries({
    migrateLeaveEligibility: "migrate:leave-eligibility", migrateLeavePermission: "migrate:leave-permission",
    provisionLeaveBalances: "provision:leave-balances", initLeave: "init:leave",
  })) {
    process.argv = ["node", file + ".js"];
    await run(() => ({}), assert.fail);
    assert.deepEqual(calls.splice(0), ["dns", "connect", "close"]);
    const [, report] = reports.pop();
    assert.equal(report.command, command);
    assert.equal(report.stage, "connection");
    assert.equal(report.code, "ECONNREFUSED");
    assert.ok(!JSON.stringify(report).includes("hidden"));
    assert.equal(process.exitCode, 1);
  }
});
