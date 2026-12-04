import fs from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import timers from "node:timers/promises";
import { randomInt } from "node:crypto";

import { TaskHandler, TaskHandlerParams } from "../types.js";


/**
 * Deletes terminal tasks (`success` / `error`) whose `ctime` is older than the
 * configured retention thresholds. Only root tasks (`parent IS NULL`) are
 * targeted directly; child rows are removed by `ON DELETE CASCADE`.
 *
 * A retention value of `0` disables that branch.
 */
export async function cleanOldTasks({ context: { db, config, logger } }: TaskHandlerParams<{}>): Promise<{ success: number; error: number }>{
  const retainDays = config.get("task_retention_days");
  const retainErrorDays = config.get("task_errors_retention_days");

  let success = 0;
  let error = 0;

  if (retainDays > 0) {
    const r = await db.run(`
      DELETE FROM tasks
       WHERE parent IS NULL
         AND status = 'success'
         AND ctime < (now() - ($1::int || ' days')::interval)
    `, [retainDays]);
    success = r.changes ?? 0;
    logger.log(`Removed ${success} successful task${success === 1 ? "" : "s"} older than ${retainDays} day${retainDays === 1 ? "" : "s"}`);
  } else {
    logger.log(`task_retention_days is 0; skipping cleanup of successful tasks`);
  }

  if (retainErrorDays > 0) {
    const r = await db.run(`
      DELETE FROM tasks
       WHERE parent IS NULL
         AND status = 'error'
         AND ctime < (now() - ($1::int || ' days')::interval)
    `, [retainErrorDays]);
    error = r.changes ?? 0;
    logger.log(`Removed ${error} errored task${error === 1 ? "" : "s"} older than ${retainErrorDays} day${retainErrorDays === 1 ? "" : "s"}`);
  } else {
    logger.log(`task_errors_retention_days is 0; skipping cleanup of errored tasks`);
  }

  return { success, error };
}


/**
 * Deletes for good the scenes archived more than a month ago, with their history, permissions and tasks (`ON DELETE CASCADE`).
 * Their objects go with the next `cleanLooseObjects`, once no other scene uses them.
 */
export async function cleanArchivedScenes({ context: { db, logger } }: TaskHandlerParams<{}>): Promise<string|undefined> {
  const deleted = await db.all<{ scene_name: string }>(`
    DELETE FROM scenes
     WHERE archived < now() - interval '1 month'
    RETURNING scene_name
  `);
  if (!deleted.length) return;
  const message = `Deleted ${deleted.length} scene${deleted.length === 1 ? "" : "s"} archived more than a month ago`;
  logger.log(`${message}: ${deleted.map(s => s.scene_name).join(", ")}`);
  return message;
}


export interface CleanLooseObjectsParams {
  /** How long an unreferenced object is kept (ms), counted from when it was last linked. Defaults to an hour */
  graceMs?: number;
}

/**
 * Removes blob files in `objectsDir` that are no longer referenced by any row
 * in `files`. A small delay between iterations spreads the I/O.
 *
 * An object is linked from within the transaction that references it: until that commits,
 * it looks unreferenced. Its `ctime` tells when it was linked (see `FilesVfs.linkObject`),
 * so objects younger than `graceMs` are kept. Objects referenced while the scan ran are
 * looked up again before removing anything.
 */
export async function cleanLooseObjects({ task: { data: { graceMs = 3600_000 } }, context: { vfs, db, logger } }: TaskHandlerParams<CleanLooseObjectsParams>): Promise<string|undefined> {
  // Pre-load every referenced hash once so we don't issue a query per disk object
  const referenced = new Set<string>();
  for await (const row of db.each<{hash: string}>(`SELECT DISTINCT hash FROM files WHERE hash IS NOT NULL`)) {
    referenced.add(row.hash);
  }

  const it = await fs.opendir(vfs.objectsDir);
  const candidates: string[] = [];
  for await (const object of it) {
    await timers.setTimeout(randomInt(1));
    if (referenced.has(object.name)) continue;
    try {
      const { ctimeMs } = await fs.stat(vfs.filepath({ hash: object.name }));
      if (Date.now() - graceMs <= ctimeMs) continue;
    } catch (e: any) {
      if (e.code === "ENOENT") continue;
      throw e;
    }
    candidates.push(object.name);
  }
  if (!candidates.length) return;

  const since = new Set((await db.all<{hash: string}>(`
    SELECT DISTINCT hash FROM files WHERE hash = ANY($1::text[])
  `, [candidates])).map(r => r.hash));
  const loose = candidates.filter(hash => !since.has(hash));
  for (const object of loose) {
    await fs.unlink(vfs.filepath(object)).catch((e: any) => { if (e.code !== "ENOENT") throw e; });
  }
  if (!loose.length) return;
  const message = `Cleaned ${loose.length} loose object${1 < loose.length ? "s" : ""}`;
  logger.log(message);
  return message;
}

/**
 * Reports any blob hashes referenced by `files` that are missing on disk.
 * Returns `undefined` when everything checks out.
 */
export async function checkForMissingObjects({ context: { vfs, db, logger } }: TaskHandlerParams<{}>): Promise<string|undefined> {
  const missing: string[] = [];
  for await (const object of db.each<{hash: string}>(`SELECT DISTINCT hash AS hash FROM files WHERE data IS NULL`)) {
    if (object.hash === "directory" || object.hash === null) continue;
    try {
      await fs.access(vfs.filepath(object), constants.R_OK);
    } catch {
      missing.push(object.hash);
    }
    await timers.setTimeout(1);
  }
  if (!missing.length) return;
  const message = missing.length < 3
    ? `File${1 < missing.length ? "s" : ""} ${missing.join(", ")} can't be read on disk (can't fix). Some data have been lost!`
    : `found ${missing.length} missing objects (can't fix). Some data may have been lost!`;
  logger.error(message);
  return message;
}

/**
 * Removes what's left in `uploadsDir` by writes that never completed.
 * A file is written there then linked as an object and removed, all in one go (see `FilesVfs.writeFile`):
 * one that wasn't changed for a day is left over from a crash.
 */
export async function cleanTemporaryFiles({ context: { vfs, logger } }: TaskHandlerParams<{}>): Promise<string|undefined> {
  const before = Date.now() - 24 * 3600_000;
  let removed = 0;
  for (const name of await fs.readdir(vfs.uploadsDir)) {
    const file = path.join(vfs.uploadsDir, name);
    try {
      if (before <= (await fs.stat(file)).mtimeMs) continue;
      await fs.rm(file, { recursive: true });
      removed++;
    } catch (e: any) {
      if (e.code !== "ENOENT") throw e;
    }
  }
  if (!removed) return;
  const message = `Removed ${removed} temporary file${removed === 1 ? "" : "s"} left over from incomplete writes`;
  logger.log(message);
  return message;
}

/**
 * Removes artifact directories for tasks that no longer exist in the database.
 */
export async function cleanTaskArtifacts({ context: { vfs, db, logger } }: TaskHandlerParams<{}>): Promise<string|undefined> {
  let it;
  try {
    it = await fs.opendir(vfs.artifactsDir);
  } catch (e: any) {
    if (e.code === "ENOENT") return;
    throw e;
  }
  const stale: string[] = [];
  for await (const entry of it) {
    await timers.setTimeout(randomInt(1));
    const taskId = parseInt(entry.name, 10);
    if (isNaN(taskId)) continue;
    const rows = await db.all(`SELECT task_id FROM tasks WHERE task_id = $1`, [taskId]);
    if (!rows || rows.length === 0) {
      stale.push(path.join(vfs.artifactsDir, entry.name));
    }
  }
  for (const dir of stale) {
    await fs.rm(dir, { recursive: true, force: true });
  }
  if (!stale.length) return;
  const message = `Cleaned ${stale.length} stale artifact director${1 < stale.length ? "ies" : "y"}`;
  logger.log(message);
  return message;
}


/**
 * Deletes notifications that aren't about a task once they're older than `notifications_retention_days`,
 * read or not. Those about a task are deleted with it, see {@link cleanOldTasks}.
 */
export async function cleanOldNotifications({ context: { db, config, logger } }: TaskHandlerParams<{}>): Promise<number> {
  const retainDays = config.get("notifications_retention_days");
  if (!(0 < retainDays)) {
    logger.log(`notifications_retention_days is 0; skipping cleanup of notifications`);
    return 0;
  }
  const r = await db.run(`
    DELETE FROM notifications
     WHERE fk_task_id IS NULL
       AND mtime < (now() - ($1::int || ' days')::interval)
  `, [retainDays]);
  const removed = r.changes ?? 0;
  logger.log(`Removed ${removed} notification${removed === 1 ? "" : "s"} older than ${retainDays} day${retainDays === 1 ? "" : "s"}`);
  return removed;
}


/**
 * Deletes the sessions, API tokens and authorization codes that expired: nothing else does
 * when they're not presented again. Already hidden from their user's listings.
 */
export async function cleanExpiredCredentials({ context: { userManager, logger } }: TaskHandlerParams<{}>): Promise<string|undefined> {
  const counts = await userManager.removeExpiredCredentials({ graceMs: 30 * 24 * 3600_000 });
  const removed = ([["session", counts.sessions], ["API token", counts.tokens], ["authorization code", counts.codes]] as const)
    .filter(([, n]) => 0 < n)
    .map(([kind, n]) => `${n} ${kind}${n === 1 ? "" : "s"}`);
  if (!removed.length) return;
  const message = `Removed expired credentials: ${removed.join(", ")}`;
  logger.log(message);
  return message;
}


/**
 * Database optimization placeholder. Autovacuum is enabled at the cluster
 * level (see `postgresql.conf`) and the autovacuum daemon issues `ANALYZE`
 * automatically when table data has changed significantly, so there is no
 * scheduled work to do here. This task exists to keep an explicit hook for
 * future, on-demand tuning (e.g. ad-hoc `REINDEX`).
 */
export async function optimize({ context: { logger } }: TaskHandlerParams<{}>): Promise<string> {
  const message = "Database optimization deferred to autovacuum";
  logger.log(message);
  return message;
}


/**
 * Orchestrates routine maintenance: runs each cleanup phase as its own child
 * task so failures are isolated and individually visible in the tasks UI.
 *
 * A failing phase doesn't stop the next ones, but it does fail the cleanup
 * once they're all done, with an `AggregateError` of what failed: otherwise
 * it would only show from the phase's own task, under a successful one.
 *
 * Invoked both at startup (once) and on a recurring 24h interval; the
 * optional `trigger` parameter is used purely for log clarity.
 */
export interface RunCleanupParams {
  trigger?: "startup" | "scheduled";
}

export async function runCleanup({ task: { data: { trigger = "scheduled" } }, context: { tasks, logger } }: TaskHandlerParams<RunCleanupParams>): Promise<void> {
  logger.log(`Running cleanup (trigger=${trigger})`);
  const phases: Array<TaskHandler<{}>> = [cleanArchivedScenes, cleanLooseObjects, checkForMissingObjects, cleanTemporaryFiles, cleanTaskArtifacts, cleanOldTasks, cleanOldNotifications, cleanExpiredCredentials, optimize];
  const failures: Array<{ phase: string, error: Error }> = [];
  for (const handler of phases) {
    try {
      await tasks.run({ handler, data: {} });
    } catch (e: any) {
      logger.error(`Phase ${handler.name} failed: ${e?.message ?? e}`);
      failures.push({ phase: handler.name, error: e instanceof Error ? e : new Error(String(e)) });
    }
  }
  if (failures.length) {
    //The errors themselves don't survive serialization into the task's output: the message has to tell it all
    throw new AggregateError(
      failures.map(f => f.error),
      `${failures.length} cleanup phase${1 < failures.length ? "s" : ""} failed: ${failures.map(f => `${f.phase} (${f.error.message})`).join(", ")}`,
    );
  }
}
