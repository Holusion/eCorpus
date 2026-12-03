import { BadRequestError, ConflictError, HTTPError, NotFoundError } from "../utils/errors.js";
import { DatabaseHandle } from "../vfs/helpers/db.js";
import { serializeTaskError } from "./errors.js";
import { TaskStatus, TaskDataPayload, TaskDefinition, CreateTaskParams, TaskNode, TaskLogEntry, TaskTreeResult, LogSeverity } from "./types.js";
import { createLogger } from "../utils/log/index.js";

const log_status = createLogger("tasks:status");
const log_release = createLogger("tasks:logs");

/**
 * Contains base interface to manage tasks: creation, status changes, etc...
 * To be used through a {@link TaskScheduler} or directly for externally-managed tasks
 */
export class TaskManager{
  public get db(){
    if(!this._db) throw new Error(`TaskManager has been closed`);
    return this._db;
  }

  constructor(private _db: DatabaseHandle){
    if(!this._db) throw new Error("A valid database handle is required to instanciate a TaskManager");
  }
  

  close(){
    this._db = null as any;
  }
   /**
   * Internal method to adjust task status
   * @param id 
   * @param status 
   * @warning it's almost always better to use the narrowed-down versions :
   * {@link TaskManager.takeTask}, {@link TaskManager.releaseTask} and {@link TaskManager.errorTask}
   * Because they contain more robust assertions about the task's current sate that might prevent a number of race conditions
   * eg. {@link TaskManager.takeTask} will only work on tasks that have not already started
   */
  public async setTaskStatus(id: number, status:Omit<TaskStatus, "success"|"error">): Promise<void>{
    log_status.debug({ task_id: id, status }, `Set task #${id} to status ${status}`);
    let r = await this.db.run(`UPDATE tasks SET status = $2 WHERE task_id = $1`, [id, status]);
    if(!r.changes) throw new NotFoundError(`No task found with id ${id}`);
  }

  /**
   * "take" a task that has status "pending" or "initializing" and switch it to status "running"
   * @param id 
   * @throws {NotFoundError} if task doesn't exist
   * @throws {BadRequestError} if task status doesn't match 'pending' or 'initializing'
   */
  public async takeTask(id: number): Promise<void>{
    log_status.debug({ task_id: id }, `Take task #${id}`);
    const r = await this.db.run(`UPDATE tasks SET status = 'running' WHERE task_id = $1 AND status IN ('initializing', 'pending')`, [id]);
    if(!r.changes){
      const t = await this.getTask(id); //will throw NotFoundError if task doesn't exist
      throw new BadRequestError(`Can't take task #${id} with status ${t.status}`);
    }
  }

  /**
   * Make an `initializing` task ready to run: switch it to `pending`, merging `data` into its data.
   * Only one caller can do it for a given task.
   * @returns the updated task definition
   * @throws {NotFoundError} if task doesn't exist
   * @throws {ConflictError} if task status isn't 'initializing'
   */
  public async readyTask<TData extends TaskDataPayload = any>(id: number, data: Partial<NonNullable<TData>> = {}): Promise<TaskDefinition<TData>>{
    log_status.debug({ task_id: id }, `Ready task #${id}`);
    const rows = await this.db.all<TaskDefinition<TData>>(`
      UPDATE tasks SET status = 'pending', data = data || $2::jsonb
      WHERE task_id = $1 AND status = 'initializing'
      RETURNING ${TaskManager.#taskColumns}
    `, [id, JSON.stringify(data)]);
    if(!rows.length){
      const t = await this.getTask(id); //will throw NotFoundError if task doesn't exist
      throw new ConflictError(`Task #${id} is in state ${t.status}: it can't be made ready again`);
    }
    return rows[0];
  }

  /**
   * Marks a task as completed
   * Output is serialized using `JSON.stringify()`
   * @throws {NotFoundError} if task doesn't exist
   */
  async releaseTask(id: number, output: any = null){
    log_status.debug({ task_id: id }, `Release task #${id}`);
    log_release.debug({ task_id: id, output }, `Release task #${id} output`);

    const result = await this.db.run(`UPDATE tasks SET status = 'success', output = $2 WHERE task_id = $1`, [id, JSON.stringify(output)]);
    if(!result.changes){
      throw new NotFoundError(`No task found with id ${id}`);
    }
  }

  /**
   * Marks a task as failed with an error message
   * @throws {NotFoundError} if task doesn't exist
   * @throws {Error} if error serialization or database update fails
   */
  async errorTask(id: number, reason: HTTPError|Error|string){
    try{
      log_status.warn({ task_id: id, err: reason }, `Task #${id} errored`);
      const serialized = serializeTaskError(reason)
      const result = await this.db.run(`UPDATE tasks SET status = 'error', output = $2 WHERE task_id = $1`, [id, serialized]);

      if(!result.changes){
        throw new NotFoundError(`No task found with id ${id}`);
      }
    }catch(e:any){
      log_status.error({ task_id: id, err: e }, "While trying to set task status");
      throw e;
    }
  }

  /**
   * Marks a task that hasn't started as failed.
   * Does nothing to a task that is running or has settled: it's not for this to say how it ends.
   * @param from Only if it has one of these statuses
   * @returns whether the task was cancelled
   */
  async cancelTask(id: number, reason: HTTPError|Error|string, from: Array<"pending"|"initializing"> = ["pending", "initializing"]): Promise<boolean>{
    log_status.debug({ task_id: id, err: reason }, `Cancel task #${id}`);
    const r = await this.db.run(`
      UPDATE tasks SET status = 'error', output = $2
      WHERE task_id = $1 AND status = ANY($3::task_status[])
    `, [id, serializeTaskError(reason), from]);
    return !!r.changes;
  }

  static #taskColumns = `
    fk_scene_id AS scene_id,
    fk_user_id AS user_id,
    task_id,
    ctime,
    type,
    parent,
    data,
    output,
    status
   `;

  // Same as #taskColumns but with every column qualified by the tasks table alias,
  // needed inside recursive CTEs where tasks is joined against a CTE that also
  // exposes task_id (causing an "ambiguous column" error in PostgreSQL).
  static #qualifiedTaskColumns = `
    tasks.fk_scene_id AS scene_id,
    tasks.fk_user_id AS user_id,
    tasks.task_id,
    tasks.ctime,
    tasks.type,
    tasks.parent,
    tasks.data,
    tasks.output,
    tasks.status
   `;

  public async create<T extends TaskDataPayload = any>({scene_id, user_id, type, data, status='pending', parent=null}: CreateTaskParams<T>): Promise<TaskDefinition<T>>{
    let args =  [scene_id, type, data ?? {}, status, user_id, parent];
    let task = await this.db.all<TaskDefinition<T>>(`
      INSERT INTO tasks(fk_scene_id, type, data, status, fk_user_id, parent)
      VALUES ($1, $2, $3, $4, $5, $6) 
      RETURNING ${TaskManager.#taskColumns}
    `, args);
    return task[0];
  }

  public async getTask<TData extends TaskDataPayload, TReturn = any>(id: number):Promise<TaskDefinition<TData, TReturn>>{
    let task = await this.db.all<TaskDefinition<TData, TReturn>>(`
      SELECT
        ${TaskManager.#taskColumns}
      FROM tasks
      WHERE task_id = $1
      LIMIT 1
    `, [id]);
    if(!task.length) throw new NotFoundError(`No task found with id ${id}`);
    return task[0];
  }

  /**
   * Returns all log lines for a single task, ordered by `log_id ASC`.
   * @throws {NotFoundError} if no task with `id` exists
   */
  public async getLogs(id: number): Promise<TaskLogEntry[]> {
    // Verify task existence first so callers get a proper NotFoundError
    await this.getTask(id);
    return this.db.all<TaskLogEntry>(`
      SELECT
        log_id,
        fk_task_id AS task_id,
        timestamp,
        severity,
        message
      FROM tasks_logs
      WHERE fk_task_id = $1
      ORDER BY log_id ASC
    `, [id]);
  }

  /**
   * Fetches a task by id together with **all descendants** (tasks whose `parent`
   * chain leads back to `id`), and every log line produced by any of those tasks.
   *
   * The query is issued as a **single atomic statement** using a recursive CTE so
   * the result is a consistent snapshot even under concurrent writes.
   *
   * Returned structure:
   * - `root` – the requested {@link TaskNode} with descendants nested under `children`.
   * - `logs` – flat array of {@link TaskLogEntry} ordered by `log_id ASC`,
   *   optionally filtered to lines at or above `options.level`.
   *
   * @param options.level  Minimum severity to include. Defaults to `'trace'` (all lines).
   *                       Severity order: `trace` < `debug` < `info` < `warn` < `error` < `fatal`.
   * @throws {NotFoundError} when no task with `id` exists
   */
  public async getTaskTree<TData extends TaskDataPayload = any, TReturn = any>(
    id: number,
    options?: { level?: LogSeverity }
  ): Promise<TaskTreeResult<TData, TReturn>> {
    /*
     * One atomic query:
     *   1. Recursive CTE `tree` walks the task graph depth-first.
     *   2. Left-join with tasks_logs to pull every log line in the same pass,
     *      filtered by minimum severity using PostgreSQL's ENUM ordering.
     *   3. The outer SELECT returns every (task, log?) pair; rows with no
     *      matching logs still appear once thanks to LEFT JOIN.
     *
     * Post-processing in JS is O(n) and avoids a second round-trip.
     */
    const level: LogSeverity = options?.level ?? 'trace';
    const rows = await this.db.all<{
      // task columns
      scene_id: number;
      user_id: number;
      task_id: number;
      ctime: Date;
      type: string;
      parent: number | null;
      data: TData extends undefined ? {} : TData;
      output: TReturn;
      status: string;
      // log columns (nullable – task may have no logs)
      log_id: number | null;
      log_task_id: number | null;
      timestamp: Date | null;
      severity: string | null;
      message: string | null;
    }>(`
      WITH RECURSIVE tree AS (
        SELECT ${TaskManager.#taskColumns}
        FROM tasks
        WHERE task_id = $1

        UNION ALL

        SELECT ${TaskManager.#qualifiedTaskColumns}
        FROM tasks
        INNER JOIN tree ON tasks.parent = tree.task_id
      ) CYCLE task_id SET is_cycle USING cycle_path
      SELECT
        tree.*,
        tl.log_id,
        tl.fk_task_id  AS log_task_id,
        tl.timestamp,
        tl.severity,
        tl.message
      FROM tree
      LEFT JOIN tasks_logs tl ON tl.fk_task_id = tree.task_id
                              AND tl.severity >= $2::log_severity
      WHERE NOT tree.is_cycle
      ORDER BY tl.log_id ASC NULLS FIRST
    `, [id, level]);

    if (!rows.length) {
      throw new NotFoundError(`No task found with id ${id}`);
    }

    // --- assemble tasks (deduplicate by task_id) and logs (deduplicate by log_id) ---
    const taskMap = new Map<number, TaskNode<TData, TReturn>>();
    const logs: TaskLogEntry[] = [];
    const seenLogIds = new Set<number>();

    for (const row of rows) {
      if (!taskMap.has(row.task_id)) {
        taskMap.set(row.task_id, {
          scene_id: row.scene_id,
          user_id: row.user_id,
          task_id: row.task_id,
          ctime: row.ctime,
          type: row.type,
          parent: row.parent,
          after: [],
          data: row.data,
          output: row.output,
          status: row.status as any,
          children: [],
        });
      }

      if (row.log_id !== null && !seenLogIds.has(row.log_id)) {
        seenLogIds.add(row.log_id);
        logs.push({
          log_id: row.log_id,
          task_id: row.log_task_id!,
          timestamp: row.timestamp!,
          severity: row.severity as any,
          message: row.message!,
        });
      }
    }

    // Wire up children and find the root (the node whose parent is not in the tree)
    let root: TaskNode<TData, TReturn> | undefined;
    for (const node of taskMap.values()) {
      if (node.parent !== null && taskMap.has(node.parent)) {
        taskMap.get(node.parent)!.children.push(node);
      } else {
        root = node;
      }
    }
    for (const node of taskMap.values()) {
      node.children.sort((a, b) => a.task_id - b.task_id);
    }

    return { root: root!, logs };
  }

  /**
   * Returns all **root** tasks (tasks without a parent) created by a given user,
   * ordered by creation time descending (newest first).
   *
   * Only root tasks are returned because child tasks are accessible via
   * {@link getTaskTree} from their parent. Returning the full flat list would
   * duplicate every child in the summary and make the view noisy.
   *
   * @param userId  The `uid` of the user whose tasks to fetch.
   */
  /**
   * Generic task listing with optional filters.
   *
   * Options:
   * - `user_id` : filter by `fk_user_id`
   * - `type`    : regular expression match against `type` column
   * - `scene_id`: filter by `fk_scene_id`
   *
   * Returns tasks ordered by `ctime DESC` (newest first).
   */
  public async getTasks(options: { user_id?: number; type?: string; scene_id?: number; topLevelOnly?: boolean; rootOnly?: boolean; status?: 'success'|'error'|'all'; limit?: number; offset?: number } = {}): Promise<import("./types.js").TaskListItem[]> {
    const { limit = 20, offset = 0 } = options;

    if (typeof limit !== "number" || !Number.isInteger(limit) || limit <= 0) throw new BadRequestError(`When provided, limit must be a positive integer`);
    if (limit > 100) throw new BadRequestError(`When provided, limit must be <= 100`);
    if (typeof offset !== "number" || !Number.isInteger(offset) || offset < 0) throw new BadRequestError(`When provided, offset must be a non-negative integer`);

    const params: any[] = [];

    /** What the filters ask of a task, under a given alias */
    const matching = (t: string) => {
      const conditions: string[] = [];
      if (options.user_id != null) conditions.push(`${t}.fk_user_id = $${params.push(options.user_id)}`);
      if (options.scene_id != null) conditions.push(`${t}.fk_scene_id = $${params.push(options.scene_id)}`);
      // Exact match on `type` (previously supported regex). Use equality to
      // avoid surprising regex semantics and to keep behavior predictable.
      if (options.type) conditions.push(`${t}.type = $${params.push(options.type)}`);
      // Status filter: 'success' or 'error' or 'all' (no filter)
      if (options.status && options.status !== 'all') conditions.push(`${t}.status = $${params.push(options.status)}`);
      return conditions;
    };

    const where = matching("tasks");

    // By default, return only root tasks (no parent). Caller can set `rootOnly: false`
    // to include child tasks as well. This preserves previous summary behaviour.
    if (options.rootOnly !== false) {
      where.push(`tasks.parent IS NULL`);
    }

    // Whatever starts a tree: a parent that doesn't match would hide what does otherwise.
    // A parent always matches when nothing is filtered, and that's all there is to it then.
    // Otherwise, mind that an `OR` here would make it a scan of the whole table.
    if (options.topLevelOnly) {
      const parentMatches = matching("p");
      where.push(parentMatches.length
        ? `NOT EXISTS (SELECT 1 FROM tasks p WHERE p.task_id = tasks.parent AND ${parentMatches.join(" AND ")})`
        : `tasks.parent IS NULL`);
    }

    const whereClause = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const offsetIdx = params.push(offset);
    const limitIdx = params.push(limit);

    return this.db.all<import("./types.js").TaskListItem>(`
      SELECT ${TaskManager.#listColumns}
      FROM tasks
      ${TaskManager.#listJoins}
      ${whereClause}
      ORDER BY tasks.task_id DESC
      OFFSET $${offsetIdx}
      LIMIT $${limitIdx}
    `, params);
  }

  /** What's displayed about a task in a list, other than the task itself */
  static readonly #listColumns = `${TaskManager.#qualifiedTaskColumns}, scenes.scene_name AS scene, users.username AS owner`;
  static readonly #listJoins = `
    LEFT JOIN scenes ON scenes.scene_id = tasks.fk_scene_id
    LEFT JOIN users ON users.user_id = tasks.fk_user_id`;

  /**
   * Lists tasks as trees: what matches the filters and doesn't have a parent that does too, each with all that's under it.
   * `limit` and `offset` are about those at the top, as it would otherwise cut through a tree.
   *
   * What's under a task isn't filtered: it's part of what happened to it.
   */
  public async getTaskTrees(options: Omit<NonNullable<Parameters<TaskManager["getTasks"]>[0]>, "rootOnly" | "topLevelOnly">) {
    type Item = import("./types.js").TaskListItem & { children: Item[] };
    const top = await this.getTasks({ ...options, rootOnly: false, topLevelOnly: true }) as Item[];
    const byId = new Map<number, Item>();
    for (const task of top) {
      task.children = [];
      byId.set(task.task_id, task);
    }

    // One level at a time, which an index on `parent` makes cheap. A recursive query does the same
    // in one go, but is misestimated into scanning the whole table at each level.
    let ids = top.map(t => t.task_id);
    let total = 0;
    while (ids.length && total < TaskManager.#MAX_DESCENDANTS) {
      const level = await this.db.all<Item>(`
        SELECT ${TaskManager.#listColumns}
        FROM tasks
        ${TaskManager.#listJoins}
        WHERE tasks.parent = ANY($1::bigint[])
        ORDER BY tasks.task_id ASC
        LIMIT $2
      `, [ids, TaskManager.#MAX_DESCENDANTS - total]);
      total += level.length;
      ids = [];
      for (const task of level) {
        //Something at the top may be under another one: it stays there, with what's under it
        if (byId.has(task.task_id)) continue;
        task.children = [];
        byId.set(task.task_id, task);
        byId.get(task.parent!)!.children.push(task);
        ids.push(task.task_id);
      }
    }
    return top;
  }

  /** A task can have many descendants, and they all end up in one page. Past that, the deepest and newest are left out. */
  static readonly #MAX_DESCENDANTS = 1000;

  /**
   * The types of tasks there are, sorted: all of them, or those of a user or a scene.
   * Children are included, as filtering a list by type can show them.
   *
   * It skips from one type to the next through an index, rather than reading every task.
   */
  public async getTaskTypes({ user_id, scene_id }: { user_id?: number; scene_id?: number } = {}): Promise<string[]> {
    const params: number[] = [];
    const scope: string[] = [];
    if (user_id != null) scope.push(`fk_user_id = $${params.push(user_id)}`);
    if (scene_id != null) scope.push(`fk_scene_id = $${params.push(scene_id)}`);
    const where = scope.map(c => `${c} AND `).join("");
    const rows = await this.db.all<{ type: string }>(`
      WITH RECURSIVE t AS (
        SELECT min(type) AS type FROM tasks WHERE ${where}TRUE
        UNION ALL
        SELECT (SELECT min(type) FROM tasks WHERE ${where}type > t.type) FROM t WHERE t.type IS NOT NULL
      )
      SELECT type FROM t WHERE type IS NOT NULL
    `, params);
    return rows.map(r => r.type);
  }

  /**
   * Retroactively associates a task with a scene.
   * Only works when `fk_scene_id` is currently `NULL` — calling this on a task
   * that already has a scene is an error.
   *
   * The parent-scene check is folded into the UPDATE predicate so there is no
   * race condition: the row is only updated when the task has no scene yet AND
   * (it has no parent OR the parent's scene is also NULL).
   *
   * @throws {NotFoundError}   when no task with `id` exists
   * @throws {BadRequestError} when the task already has a scene assigned
   * @throws {BadRequestError} when the task's parent already has a scene assigned
   */
  public async setTaskScene(id: number, scene_id: number): Promise<void> {
    const r = await this.db.run(`
      UPDATE tasks
      SET fk_scene_id = $2
      WHERE task_id = $1
        AND fk_scene_id IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM tasks p
          WHERE p.task_id = (SELECT parent FROM tasks WHERE task_id = $1)
            AND p.fk_scene_id IS NOT NULL
        )
    `, [id, scene_id]);
    if (!r.changes) {
      const t = await this.getTask(id); // throws NotFoundError if missing
      if (t.scene_id !== null) throw new BadRequestError(`Task #${id} already has scene_id ${t.scene_id}`);
      throw new BadRequestError(`Task #${id} cannot be assigned a scene because its parent already has one`);
    }
  }

  /**
   * Retroactively sets the parent of a task.
   * Only works when `parent` is currently `NULL` — calling this on a task
   * that already has a parent is an error.
   * 
   * It will retroactively propagate `fk_scene_id` and `fk_user_id` if NULL. Any existing value will however silently be kept.
   *
   * The cycle check and the UPDATE are issued as a single atomic statement:
   * a recursive CTE walks the ancestor chain of `parent`; if `id` appears
   * in that chain the UPDATE is skipped and a BadRequestError is thrown.
   *
   * @throws {BadRequestError} when `parent === id` (self-reference)
   * @throws {NotFoundError}   when no task with `id` exists
   * @throws {BadRequestError} when the task already has a parent assigned
   * @throws {BadRequestError} when the assignment would create a cycle
   * @throws {Error}           when the referenced parent task does not exist (FK violation)
   */
  public async setTaskParent(id: number, parent: number): Promise<void> {
    if (parent === id) throw new BadRequestError(`Task #${id} cannot be its own parent`);
    const r = await this.db.run(`
      WITH RECURSIVE ancestors AS (
        SELECT task_id, parent FROM tasks WHERE task_id = $2
        UNION ALL
        SELECT t.task_id, t.parent FROM tasks t JOIN ancestors a ON t.task_id = a.parent
      )
      UPDATE tasks
      SET parent      = $2,
          fk_scene_id = COALESCE(tasks.fk_scene_id, (SELECT fk_scene_id FROM tasks WHERE task_id = $2)),
          fk_user_id  = COALESCE(tasks.fk_user_id,  (SELECT fk_user_id  FROM tasks WHERE task_id = $2))
      WHERE task_id = $1
        AND parent IS NULL
        AND NOT EXISTS (SELECT 1 FROM ancestors WHERE task_id = $1)
    `, [id, parent]);
    if (!r.changes) {
      const t = await this.getTask(id); // throws NotFoundError if missing
      if (t.parent !== null) throw new BadRequestError(`Task #${id} already has parent ${t.parent}`);
      throw new BadRequestError(`Setting parent #${parent} on task #${id} would create a cycle`);
    }
  }

  /**
   * Deletes a task from the database
   * Deletion will cascade to any dependents.
   */
  async deleteTask(id: number): Promise<boolean>{
    let r = await this.db.run(`DELETE FROM tasks WHERE task_id = $1`, [id]);
    if(r.changes !== 1) return false;
    return true; 
  }
  
}