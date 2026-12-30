import assert from "node:assert/strict";
import test from "node:test";
import {
  checkPlatform,
  linuxStart,
  verifyLinuxOwner,
  checkInput,
  destination,
  verifyMarker,
  verifyOwner,
  verifyReplica,
} from "./leaveReplica.js";

const run = "a".repeat(24);
const target = destination(run);
const env = {
  NODE_ENV: "test",
  HRMS_10H_OPT_IN: "DISPOSABLE_ONLY",
  HRMS_10H_RUN: run,
  HRMS_10H_URI: target.uri,
};

test("replica plan requires exact opt-in and generated loopback destination", () => {
  assert.deepEqual(checkInput(env), target);
  for (const key of Object.keys(env))
    assert.throws(() => checkInput({ ...env, [key]: "" }));
  for (const uri of [
    "mongodb+srv://example.invalid",
    target.uri + "&tls=false",
    target.uri.replace(target.db, "development"),
    target.uri.replace("127.0.0.1", "localhost"),
  ]) {
    assert.throws(() => checkInput({ ...env, HRMS_10H_URI: uri }));
  }
  for (const key of ["MONGO_URI", "MONGODB_URI"]) {
    assert.throws(() => checkInput({ ...env, [key]: target.uri }));
  }
  assert.throws(() => destination("../production"));
});

test("replica preflight rejects wrong membership, storage, binding and existing data", () => {
  const me = "localhost:49197";
  const hello = {
    me,
    hosts: [me],
    setName: target.set,
    isWritablePrimary: true,
    logicalSessionTimeoutMinutes: 30,
    maxWireVersion: 17,
  };
  const options = {
    storage: { dbPath: target.folder },
    net: { port: 49197, bindIp: "127.0.0.1" },
  };
  const databases = [{ name: "local" }];
  verifyReplica(target, hello, options, databases);
  for (const change of [
    { setName: "other" },
    { hosts: [me, "other"] },
    { isWritablePrimary: false },
    { maxWireVersion: 6 },
    { logicalSessionTimeoutMinutes: null },
  ]) {
    assert.throws(() =>
      verifyReplica(target, { ...hello, ...change }, options, databases),
    );
  }
  for (const change of [
    { storage: { dbPath: "other" } },
    { net: { ...options.net, bindIp: "0.0.0.0" } },
  ]) {
    assert.throws(() =>
      verifyReplica(target, hello, { ...options, ...change }, databases),
    );
  }
  assert.throws(() =>
    verifyReplica(target, hello, options, [{ name: target.db }]),
  );
});

test("remote, multi-host, Atlas, port and replica overrides are rejected offline", () => {
  for (const uri of [
    "mongodb+srv://cluster.example.mongodb.net/" + target.db,
    target.uri.replace("127.0.0.1", "remote.invalid"),
    target.uri.replace("49197", "49197,remote.invalid:27017"),
    target.uri.replace("49197", "27017"),
    target.uri.replace(target.set, "other"),
  ])
    assert.throws(() => checkInput({ ...env, HRMS_10H_URI: uri }));
});

test("missing or mismatched marker and unrelated cleanup paths fail closed", () => {
  const marker = JSON.stringify({ uri: target.uri, set: target.set });
  verifyMarker(target, target.folder, marker);
  for (const invalid of [
    undefined,
    "",
    "{}",
    marker.replace(target.set, "other"),
  ]) {
    assert.throws(() => verifyMarker(target, target.folder, invalid));
  }
  assert.throws(() => verifyMarker(target, target.folder + "-other", marker));
  assert.throws(() =>
    verifyMarker({ ...target, folder: "other" }, "other", marker),
  );
});

test("listener must belong to the exact recorded mongod process and run", () => {
  const owner = {
    pid: 123,
    started: "638123456789123456",
    exe: "C:\\test\\mongod.exe",
  };
  const actual = {
    ...owner,
    listeners: ["127.0.0.1"],
    command:
      '"' +
      owner.exe +
      '" --dbpath "' +
      target.folder +
      '" --logpath "' +
      target.folder +
      (process.platform === "win32" ? "\\" : "/") +
      'mongod.log" --bind_ip 127.0.0.1 --port 49197 --replSet ' +
      target.set,
  };
  verifyOwner(target, owner, actual);
  for (const change of [
    { pid: 999 },
    { started: "0" },
    { exe: "proxy.exe" },
    { listeners: ["0.0.0.0"] },
    { listeners: ["127.0.0.1", "::1"] },
    { command: actual.command.replace(target.set, "other") },
  ]) {
    assert.throws(() => verifyOwner(target, owner, { ...actual, ...change }));
  }
});

const home = "/home/hrmstest";
const owner = {
  pid: 123,
  started: "456",
  boot: "12345678-1234-4321-abcd-123456789012",
  exe: home + "/hrms-tools/mongodb/bin/mongod",
};
const listener = "header\n0: 0100007F:C02D 00000000:0000 0A 0 0 0 1000 0 789";
const actual = {
  identity: owner,
  tables: [listener, "header"],
  sockets: ["socket:[789]"],
  argv: [
    owner.exe,
    "--dbpath",
    target.folder,
    "--logpath",
    target.folder + "/mongod.log",
    "--bind_ip",
    "127.0.0.1",
    "--port",
    "49197",
    "--replSet",
    target.set,
  ],
};
const verify = (changes, expected = owner) =>
  verifyLinuxOwner(target, expected, { ...actual, ...changes }, home);

test("Linux proc start tick and exclusive loopback socket match", () => {
  checkPlatform("linux");
  checkPlatform("win32");
  assert.equal(
    linuxStart("123 (name ) spaces) S " + "0 ".repeat(18) + "456 0"),
    "456",
  );
  verify({});
});

test("Linux rejects reused PID, changed boot, missing identity and wrong binary", () => {
  for (const change of [
    { pid: 456 },
    { started: "457" },
    { boot: "other" },
    { exe: "/tmp/mongod" },
  ]) {
    assert.throws(() => verify({ identity: { ...owner, ...change } }));
  }
  assert.throws(() => verify({}, {}));
  const fake = { ...owner, exe: "/tmp/mongod" };
  assert.throws(() => verify({ identity: fake }, fake));
  assert.throws(() => linuxStart("missing"));
});

test("Linux rejects altered storage, log, bind address, port, replica and extra arguments", () => {
  for (const i of [2, 4, 6, 8, 10]) {
    assert.throws(() => verify({ argv: actual.argv.with(i, "other") }));
  }
  assert.throws(() => verify({ argv: [...actual.argv, "--fork"] }));
});

test("Linux rejects foreign sockets, duplicate listeners, other ports and wildcard binds", () => {
  assert.throws(() => verify({ sockets: ["socket:[111]"] }));
  for (const tables of [
    [listener, listener],
    [listener.replace("C02D", "C02E")],
    [listener.replace("0100007F", "00000000")],
    ["header"],
  ]) {
    assert.throws(() => verify({ tables }));
  }
});

test("unsupported OS and even empty application URI overrides fail closed", () => {
  assert.throws(() => checkPlatform("darwin"));
  for (const key of ["MONGO_URI", "MONGODB_URI"]) {
    assert.throws(() => checkInput({ ...env, [key]: "" }));
  }
});
