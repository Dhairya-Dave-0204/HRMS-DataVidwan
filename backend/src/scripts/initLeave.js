import { LeaveBalance } from "#src/modules/leaves/models/leaveBalance.model";
import { LeaveRequest } from "#src/modules/leaves/models/leaveRequest.model";
import { LeaveScriptError, run } from "#src/scripts/leaveCli";

export async function ensureIndexes(db, model) {
  const collection = db.collection(model.collection.name);
  for (const [key, { unique }] of model.schema.indexes()) {
    await collection.createIndex(key, unique ? { unique: true } : {});
    const indexes = await collection.listIndexes().toArray();
    const verified = indexes.some(
      (index) =>
        JSON.stringify(index.key) === JSON.stringify(key) &&
        Boolean(index.unique) === Boolean(unique) &&
        !index.sparse &&
        !index.partialFilterExpression,
    );
    if (!verified)
      throw new LeaveScriptError(
        "Index verification failed for " + collection.collectionName,
      );
  }
}

if (import.meta.main) {
  await run(
    (args) => {
      if (args.length)
        throw new LeaveScriptError("init:leave accepts no options.");
    },
    async (db) => {
      for (const model of [LeaveBalance, LeaveRequest]) {
        await ensureIndexes(db, model);
        console.log("Indexes verified for", model.collection.name);
      }
    },
  );
}
