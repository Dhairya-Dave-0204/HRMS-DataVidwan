import { DailyWorkReport } from "#src/modules/workReports/models/dailyWorkReport.model";

const name = DailyWorkReport.collection.name;
const expected = DailyWorkReport.schema.indexes().map(([key, options]) => ({
  key,
  unique: Boolean(options.unique),
  name: Object.entries(key).flat().join("_"),
}));

export async function inspectStorage(db) {
  const info = await db.listCollections({ name }).next();
  const conflicts = [];
  if (
    info &&
    (info.type !== "collection" || Object.keys(info.options ?? {}).length)
  )
    conflicts.push("collection options");
  const indexes =
    info && !conflicts.length
      ? await db.collection(name).listIndexes().toArray()
      : [];
  const missing = [];
  for (const spec of expected) {
    const matches = indexes.filter(
      (i) =>
        JSON.stringify(i.key) === JSON.stringify(spec.key) ||
        i.name === spec.name,
    );
    if (!matches.length) missing.push(spec);
    else if (
      matches.length !== 1 ||
      !matches.every(
        (i) =>
          JSON.stringify(i.key) === JSON.stringify(spec.key) &&
          Boolean(i.unique) === spec.unique &&
          Object.keys(i).every((k) =>
            ["name", "key", "unique", "v", "ns", "background"].includes(k),
          ),
      )
    )
      conflicts.push(spec.name);
  }
  return {
    database: db.databaseName,
    collection: name,
    exists: Boolean(info),
    indexes: indexes.map((i) => ({
      name: i.name,
      key: i.key,
      unique: Boolean(i.unique),
    })),
    missing,
    conflicts,
    ready: Boolean(info) && !missing.length && !conflicts.length,
  };
}

const watched = new WeakSet();
const cache = new WeakMap();

export async function storageReady(connection = DailyWorkReport.db) {
  const db = connection.db;
  if (!db || connection.readyState !== 1) return false;
  const cached = cache.get(connection);
  if (cached?.db === db && cached.until > Date.now()) return true;
  let ready;
  try {
    ready = (await inspectStorage(db)).ready;
  } catch {
    return false;
  }
  if (ready) {
    if (!watched.has(connection)) {
      connection.on("disconnected", () => cache.delete(connection));
      watched.add(connection);
    }
    cache.set(connection, { db, until: Date.now() + 5000 });
  }
  return ready;
}
