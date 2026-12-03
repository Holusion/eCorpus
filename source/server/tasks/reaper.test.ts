import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import EventEmitter, { once } from "node:events";

import openDatabase, { Database } from "../vfs/helpers/db.js";
import Vfs from "../vfs/index.js";
import UserManager from "../auth/UserManager.js";
import { Config } from "../utils/config.js";
import { TaskScheduler } from "./scheduler.js";
import { reapIdleUploads, reapStaleTasks } from "./reaper.js";
import { getUploadStaging } from "./handlers/uploads.js";


describe("Stale tasks reaper", function () {
  let db_uri: string, handle: Database;
  let scheduler: TaskScheduler;
  let vfs: Vfs;
  let config: Config;
  let rootDir: string;

  const minutes = 60_000, hours = 60 * minutes;

  /** A task created `ageMs` ago */
  async function insertTask(status: string, ageMs: number = 0, type = "testTask"): Promise<number> {
    const [{ task_id }] = await handle.all<{ task_id: number }>(`
      INSERT INTO tasks(type, data, status, ctime)
      VALUES ($1, '{}'::jsonb, $2::task_status, now() - make_interval(secs => $3))
      RETURNING task_id
    `, [type, status, ageMs / 1000]);
    return task_id;
  }

  /** An upload created `ageMs` ago, that last received a chunk of a file `idleMs` ago */
  async function upload({ ageMs, idleMs = ageMs }: { ageMs: number, idleMs?: number }): Promise<number> {
    const task_id = await insertTask("initializing", ageMs, "parseUserUpload");
    const dir = await vfs.createTaskWorkspace(task_id);
    const { incomplete } = getUploadStaging(vfs, task_id);
    const file = path.join(incomplete, "scan", "model.obj");
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, "partial");
    const last = new Date(Date.now() - idleMs);
    for (const p of [file, path.dirname(file), incomplete, dir]) await fs.utimes(p, last, last);
    return task_id;
  }

  const statusOf = async (id: number) => (await scheduler.getTask(id)).status;
  const exists = (p: string) => fs.access(p).then(() => true, () => false);

  this.beforeAll(async function () {
    db_uri = await getUniqueDb("ecorpus_tasks_reaper_unit_tests");
    handle = await openDatabase({ uri: db_uri });
    rootDir = await fs.mkdtemp(path.join(os.tmpdir(), "ecorpus-reaper-"));
    vfs = await Vfs.Open(rootDir, { db: handle, forceMigration: false });
    config = await Config.open(handle, {});
  });

  this.afterAll(async function () {
    Config.close();
    await handle?.end();
    await fs.rm(rootDir, { recursive: true, force: true });
    await dropDb(db_uri);
  });

  this.beforeEach(async function () {
    scheduler = new TaskScheduler({ db: handle, vfs, userManager: new UserManager(handle), config });
  });

  this.afterEach(async function () {
    if (!scheduler.closed) await scheduler.close();
    await handle.run(`DELETE FROM tasks`);
    const entries = await fs.readdir(vfs.artifactsDir);
    await Promise.all(entries.map(e => fs.rm(path.join(vfs.artifactsDir, e), { recursive: true, force: true })));
  });

  describe("reapUnheld()", function () {
    it("fails pending and running tasks the scheduler didn't hold the last time either", async function () {
      const pending = await insertTask("pending");
      const running = await insertTask("running");
      expect(await scheduler.reapUnheld()).to.equal(0);
      expect(await Promise.all([pending, running].map(statusOf))).to.deep.equal(["pending", "running"]);
      expect(await scheduler.reapUnheld()).to.equal(2);
      for (const id of [pending, running]) {
        const { status, output } = await scheduler.getTask(id);
        expect(status).to.equal("error");
        expect(output).to.include({ name: "StaleTaskError", message: "The server was no longer running this task" });
      }
    });

    it("leaves a task that was handed to it meanwhile", async function () {
      //Eg. an upload made pending to be processed, seen just before it was run
      const task = await scheduler.create({ type: "testTask", data: {}, status: "pending" });
      expect(await scheduler.reapUnheld()).to.equal(0);
      const done = new EventEmitter();
      const started = new EventEmitter();
      const run = scheduler.runTask({ task, handler: async () => { started.emit("start"); await once(done, "done"); } });
      await once(started, "start");
      expect(await scheduler.reapUnheld()).to.equal(0);
      done.emit("done");
      await run;
      expect(await statusOf(task.task_id)).to.equal("success");
    });

    it("leaves uploads waiting for their data, and settled tasks", async function () {
      const ids = await Promise.all(["initializing", "success", "error"].map(s => insertTask(s)));
      await scheduler.reapUnheld();
      expect(await scheduler.reapUnheld()).to.equal(0);
      expect(await Promise.all(ids.map(statusOf))).to.deep.equal(["initializing", "success", "error"]);
    });

    it("leaves the tasks it runs, and those waiting for their turn", async function () {
      scheduler.concurrency = 1;
      const started = new EventEmitter();
      const done = new EventEmitter();
      const ids: number[] = [];
      const handler = async ({ task }: { task: { task_id: number } }) => {
        ids.push(task.task_id);
        started.emit("start");
        await once(done, "done");
      };
      const first = scheduler.run({ handler, data: {} });
      await once(started, "start");
      const second = scheduler.run({ handler, data: {}, type: "second" });
      await new Promise(r => setTimeout(r, 50)); //Lets it reach the queue
      const [{ task_id: waiting }] = await handle.all<{ task_id: number }>(`SELECT task_id FROM tasks WHERE type = 'second'`);

      await scheduler.reapUnheld();
      expect(await scheduler.reapUnheld()).to.equal(0);
      expect(await statusOf(ids[0])).to.equal("running");
      expect(await statusOf(waiting)).to.equal("pending");

      done.emit("done");
      await once(started, "start");
      done.emit("done");
      await Promise.all([first, second]);
      expect(await statusOf(waiting)).to.equal("success");
    });
  });

  describe("reapIdleUploads()", function () {
    const options = () => ({ tasks: scheduler, vfs, idleMs: 1 * hours });

    it("gives up uploads that received nothing for a while, and removes what they received", async function () {
      const id = await upload({ ageMs: 2 * hours });
      expect(await reapIdleUploads(options())).to.deep.equal([id]);
      const { status, output } = await scheduler.getTask(id);
      expect(status).to.equal("error");
      expect(output).to.include({ name: "StaleTaskError", message: "Nothing was received for 60 minutes: the upload was given up" });
      expect(output).to.have.deep.property("i18n", { key: "errors.upload.idle", params: { minutes: 60 } });
      expect(await exists(vfs.getTaskWorkspace(id))).to.be.false;
    });

    it("keeps uploads that are still receiving, however old", async function () {
      const id = await upload({ ageMs: 30 * hours, idleMs: 5 * minutes });
      expect(await reapIdleUploads(options())).to.deep.equal([]);
      expect(await statusOf(id)).to.equal("initializing");
      expect(await exists(path.join(getUploadStaging(vfs, id).incomplete, "scan", "model.obj"))).to.be.true;
    });

    it("counts from its creation an upload that has no workspace", async function () {
      const idle = await insertTask("initializing", 2 * hours, "parseUserUpload");
      const recent = await insertTask("initializing", 5 * minutes, "parseUserUpload");
      expect(await reapIdleUploads(options())).to.deep.equal([idle]);
      expect(await statusOf(recent)).to.equal("initializing");
    });

    it("leaves uploads that were processed meanwhile", async function () {
      const pending = await upload({ ageMs: 2 * hours });
      await scheduler.readyTask(pending);
      const running = await upload({ ageMs: 2 * hours });
      await scheduler.takeTask(running);
      expect(await reapIdleUploads(options())).to.deep.equal([]);
      expect(await Promise.all([pending, running].map(statusOf))).to.deep.equal(["pending", "running"]);
      expect(await exists(vfs.getTaskWorkspace(running))).to.be.true;
    });

    it("can be disabled", async function () {
      const id = await upload({ ageMs: 7 * hours });
      expect(await reapIdleUploads({ ...options(), idleMs: 0 })).to.deep.equal([]);
      expect(await statusOf(id)).to.equal("initializing");
    });
  });

  describe("reapStaleTasks()", function () {
    it("follows the configuration", async function () {
      await config.set("upload_idle_minutes", 30);
      try {
        const idle = await upload({ ageMs: 10 * hours, idleMs: 40 * minutes });
        const active = await upload({ ageMs: 10 * hours, idleMs: 20 * minutes });
        const lost = await insertTask("running");
        expect(await reapStaleTasks({ tasks: scheduler, vfs, config })).to.deep.equal({ unheld: 0, uploads: 1 });
        expect(await reapStaleTasks({ tasks: scheduler, vfs, config })).to.deep.equal({ unheld: 1, uploads: 0 });
        expect(await Promise.all([idle, active, lost].map(statusOf))).to.deep.equal(["error", "initializing", "error"]);
      } finally {
        await config.set("upload_idle_minutes", 60);
      }
    });
  });
});
