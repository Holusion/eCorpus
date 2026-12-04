import fs from "node:fs/promises";
import path from "node:path";

import type Vfs from "../vfs/index.js";
import type { Config } from "../utils/config.js";
import { localize } from "../utils/i18n.js";
import { createLogger } from "../utils/log/index.js";
import { StaleTaskError } from "./errors.js";
import type { TaskScheduler } from "./scheduler.js";

const log = createLogger("tasks:reaper");

/**
 * When a client last sent something for a task: the last change to its workspace or to anything in it.
 * The chunks of an upload's files are written there as they come, which keeps it fresh.
 * Its creation when it has no workspace.
 */
export async function lastActivity(vfs: Vfs, task_id: number, ctime: Date): Promise<number>{
  const dir = vfs.getTaskWorkspace(task_id);
  let last = ctime.valueOf();
  let entries: string[];
  try{
    last = Math.max(last, (await fs.stat(dir)).mtimeMs);
    entries = await fs.readdir(dir, { recursive: true });
  }catch(e: any){
    if(e.code === "ENOENT") return last;
    throw e;
  }
  for(const entry of entries){
    try{
      last = Math.max(last, (await fs.stat(path.join(dir, entry))).mtimeMs);
    }catch(e: any){
      if(e.code !== "ENOENT") throw e;
    }
  }
  return last;
}

export interface ReapUploadsOptions{
  tasks: TaskScheduler<any>;
  vfs: Vfs;
  /** Gives up an upload that received nothing for that long (ms). 0 disables */
  idleMs: number;
  now?: number;
}

/**
 * Gives up uploads that will never complete: tasks waiting for their data (`initializing`)
 * that received nothing for a while.
 *
 * Their client keeps the files and the upload's state in its page: once that's closed, nothing can resume it.
 * What was received is of no use then, and might be large: it's removed.
 * @returns the ids of the tasks that were given up
 */
export async function reapIdleUploads({ tasks, vfs, idleMs, now = Date.now() }: ReapUploadsOptions): Promise<number[]>{
  if(!(0 < idleMs)) return [];
  //Younger than that, it can't have been idle for that long
  const candidates = await tasks.db.all<{ task_id: number, ctime: Date }>(`
    SELECT task_id, ctime FROM tasks
    WHERE status = 'initializing' AND ctime < $1
  `, [new Date(now - idleMs)]);

  const reaped: number[] = [];
  for(const { task_id, ctime } of candidates){
    if(now - idleMs <= await lastActivity(vfs, task_id, ctime)) continue;
    const reason = localize("errors.upload.idle", { minutes: Math.round(idleMs / 60_000) });
    //Only if it's still waiting: it might have just been processed
    if(!await tasks.cancelTask(task_id, new StaleTaskError(reason), ["initializing"])) continue;
    reaped.push(task_id);
    await fs.rm(vfs.getTaskWorkspace(task_id), { recursive: true, force: true })
      .catch(err => log.warn({ task_id, err }, `Failed to remove the workspace of task #${task_id}`));
  }
  return reaped;
}

/**
 * Settles tasks that nothing will ever complete while the server runs: those it doesn't hold anymore,
 * and uploads that are given up on. Meant to run every few minutes (see {@link TaskScheduler.reapUnheld}):
 * it only looks at unsettled tasks, of which there are few.
 */
export async function reapStaleTasks({ tasks, vfs, config }: { tasks: TaskScheduler<any>, vfs: Vfs, config: Config }){
  const unheld = await tasks.reapUnheld();
  if(unheld) log.warn(`Reaped ${unheld} task${unheld === 1 ? "" : "s"} that nothing was running anymore`);
  const uploads = await reapIdleUploads({
    tasks,
    vfs,
    idleMs: config.get("upload_idle_minutes") * 60_000,
  });
  if(uploads.length) log.info({ task_ids: uploads }, `Gave up ${uploads.length} upload${uploads.length === 1 ? "" : "s"} that wouldn't complete`);
  return { unheld, uploads: uploads.length };
}
