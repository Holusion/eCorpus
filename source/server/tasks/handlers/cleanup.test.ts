import fs from "node:fs/promises";
import { constants } from "node:fs";
import os from "node:os";
import path from "node:path";
import timers from "node:timers/promises";

import openDatabase, { Database } from "../../vfs/helpers/db.js";
import Vfs from "../../vfs/index.js";
import UserManager from "../../auth/UserManager.js";
import { Config } from "../../utils/config.js";
import { TaskScheduler } from "../scheduler.js";
import {
  cleanOldTasks,
  cleanArchivedScenes,
  cleanLooseObjects,
  checkForMissingObjects,
  cleanTaskArtifacts,
  cleanTemporaryFiles,
  cleanExpiredCredentials,
  cleanOldNotifications,
  optimize,
  runCleanup,
} from "./cleanup.js";


async function* dataStream(src: Array<Buffer|string> = ["foo", "\n"]) {
  for (const d of src) {
    yield Buffer.isBuffer(d) ? d : Buffer.from(d);
  }
}


describe("cleanup handlers", function () {
  let db_uri: string, handle: Database;
  let scheduler: TaskScheduler;
  let vfs: Vfs;
  let config: Config;
  let rootDir: string;

  this.beforeAll(async function () {
    db_uri = await getUniqueDb("ecorpus_cleanup_handlers_unit_tests");
    handle = await openDatabase({ uri: db_uri });
    rootDir = await fs.mkdtemp(path.join(os.tmpdir(), "ecorpus-cleanup-"));
    vfs = await Vfs.Open(rootDir, { db: handle, forceMigration: false });
    // No env override so tests can flip retention via config.set()
    config = await Config.open(handle, {});
  });

  this.afterAll(async function () {
    Config.close();
    await handle?.end();
    await fs.rm(rootDir, { recursive: true, force: true });
    await dropDb(db_uri);
  });

  this.beforeEach(async function () {
    const userManager = new UserManager(handle);
    scheduler = new TaskScheduler({ db: handle, vfs, userManager, config });
    await config.set("task_retention_days", 30);
    await config.set("task_errors_retention_days", 90);
  });

  this.afterEach(async function () {
    await handle.run(`DELETE FROM tasks_logs`);
    await handle.run(`DELETE FROM tasks`);
    await handle.run(`DELETE FROM scenes`);
    // Clear out the artifacts directory between tests
    try {
      const entries = await fs.readdir(vfs.artifactsDir);
      await Promise.all(entries.map(e => fs.rm(path.join(vfs.artifactsDir, e), { recursive: true, force: true })));
    } catch (e: any) {
      if (e.code !== "ENOENT") throw e;
    }
    if (!scheduler.closed) await scheduler.close();
  });

  describe("cleanOldTasks", function () {
    async function insertTask(opts: { status: string; ageDays: number }): Promise<number> {
      const r = await handle.all<{ task_id: number }>(`
        INSERT INTO tasks(type, data, status, ctime)
        VALUES ('legacyTask', '{}'::jsonb, $1::task_status, now() - ($2::int || ' days')::interval)
        RETURNING task_id
      `, [opts.status, opts.ageDays]);
      return r[0].task_id;
    }

    it("deletes successful tasks older than task_retention_days", async function () {
      const oldOk = await insertTask({ status: "success", ageDays: 60 });
      const freshOk = await insertTask({ status: "success", ageDays: 5 });

      const result = await scheduler.run({ handler: cleanOldTasks, data: {} });
      expect(result).to.have.property("success").that.is.at.least(1);

      const remaining = await handle.all<{ task_id: number }>(`SELECT task_id FROM tasks WHERE task_id IN ($1, $2)`, [oldOk, freshOk]);
      const ids = remaining.map(r => r.task_id);
      expect(ids).to.not.include(oldOk);
      expect(ids).to.include(freshOk);
    });

    it("deletes errored tasks older than task_errors_retention_days", async function () {
      const oldErr = await insertTask({ status: "error", ageDays: 120 });
      const freshErr = await insertTask({ status: "error", ageDays: 30 });

      const result = await scheduler.run({ handler: cleanOldTasks, data: {} });
      expect(result).to.have.property("error").that.is.at.least(1);

      const remaining = await handle.all<{ task_id: number }>(`SELECT task_id FROM tasks WHERE task_id IN ($1, $2)`, [oldErr, freshErr]);
      const ids = remaining.map(r => r.task_id);
      expect(ids).to.not.include(oldErr);
      expect(ids).to.include(freshErr);
    });

    it("leaves running tasks alone even if old", async function () {
      const oldRunning = await insertTask({ status: "running", ageDays: 365 });

      await scheduler.run({ handler: cleanOldTasks, data: {} });

      const row = await handle.get<{ task_id: number }>(`SELECT task_id FROM tasks WHERE task_id = $1`, [oldRunning]);
      expect(row).to.exist;
    });

    it("cascades deletion to children", async function () {
      const parent = await insertTask({ status: "success", ageDays: 60 });
      const child = await handle.all<{ task_id: number }>(`
        INSERT INTO tasks(type, data, status, parent, ctime)
        VALUES ('child', '{}'::jsonb, 'success', $1, now())
        RETURNING task_id
      `, [parent]);
      const childId = child[0].task_id;

      await scheduler.run({ handler: cleanOldTasks, data: {} });

      const remaining = await handle.all(`SELECT task_id FROM tasks WHERE task_id IN ($1, $2)`, [parent, childId]);
      expect(remaining).to.have.length(0);
    });

    it("skips successful cleanup when task_retention_days is 0", async function () {
      await config.set("task_retention_days", 0);
      const oldOk = await insertTask({ status: "success", ageDays: 365 });

      const result = await scheduler.run({ handler: cleanOldTasks, data: {} });
      expect(result).to.deep.include({ success: 0 });

      const row = await handle.get(`SELECT task_id FROM tasks WHERE task_id = $1`, [oldOk]);
      expect(row).to.exist;
    });
  });

  describe("cleanLooseObjects", function () {
    let scene_id: number;
    this.beforeEach(async function () {
      scene_id = await vfs.createScene("loose-" + Date.now());
    });

    const write = (scene: number, content = "Hello World\n") => vfs.writeFile(dataStream([content]), { scene, name: "foo.txt", mime: "text/plain", user_id: null });
    const present = (file: { hash: string|null }) => fs.access(vfs.filepath(file as any), constants.R_OK).then(() => true, () => false);

    it("removes dangling blobs once they're old enough", async function () {
      const file = await write(scene_id);
      await vfs.removeScene(scene_id);
      expect(await present(file)).to.be.true;

      const report = await scheduler.run({ handler: cleanLooseObjects, data: { graceMs: 0 } });
      expect(report).to.equal("Cleaned 1 loose object");
      expect(await present(file)).to.be.false;
    });

    it("keeps referenced blobs", async function () {
      const file = await write(scene_id);
      const report = await scheduler.run({ handler: cleanLooseObjects, data: { graceMs: 0 } });
      expect(report).to.be.undefined;
      expect(await present(file)).to.be.true;
    });

    it("keeps recent dangling blobs, whatever their modification time", async function () {
      //They might belong to a transaction that hasn't committed yet
      const file = await write(scene_id);
      await vfs.removeScene(scene_id);
      const old = new Date(Date.now() - 3 * 3600_000);
      await fs.utimes(vfs.filepath(file as any), old, old);

      const report = await scheduler.run({ handler: cleanLooseObjects, data: {} });
      expect(report).to.be.undefined;
      expect(await present(file)).to.be.true;
    });

    it("counts from when a blob was last written", async function () {
      const file = await write(scene_id);
      await vfs.removeScene(scene_id);
      await timers.setTimeout(500);
      //The same content, written again: it's linked from a new transaction
      const other = await vfs.createScene("loose-again-" + Date.now());
      expect((await write(other)).hash).to.equal(file.hash);
      await vfs.removeScene(other);

      const report = await scheduler.run({ handler: cleanLooseObjects, data: { graceMs: 250 } });
      expect(report).to.be.undefined;
      expect(await present(file)).to.be.true;
    });
  });

  describe("checkForMissingObjects", function () {
    let scene_id: number;
    this.beforeEach(async function () {
      scene_id = await vfs.createScene("missing-" + Date.now());
    });

    it("reports missing blobs", async function () {
      const file = await vfs.writeFile(dataStream(["Hello World\n"]), { scene: scene_id, name: "foo.txt", mime: "text/plain", user_id: null });
      await fs.rm(vfs.getPath(file as any), { force: false });

      const report = await scheduler.run({ handler: checkForMissingObjects, data: {} });
      expect(report).to.equal("File 0qhPS4tlCTfsj3PNi-LHSt1akRumTfJ0WO2CKdqASiY can't be read on disk (can't fix). Some data have been lost!");
    });
  });

  describe("cleanTemporaryFiles", function () {
    async function leftover(name: string, ageMs: number) {
      const file = path.join(vfs.uploadsDir, name);
      await fs.writeFile(file, "partial");
      const t = new Date(Date.now() - ageMs);
      await fs.utimes(file, t, t);
      return file;
    }
    const exists = (p: string) => fs.access(p).then(() => true, () => false);

    it("removes what incomplete writes left over a day ago", async function () {
      const old = await leftover("2026-01-01T00:00:00.000Z_aaaaaa", 25 * 3600_000);
      const current = await leftover("2026-01-01T00:00:00.000Z_bbbbbb", 3600_000);
      try {
        const report = await scheduler.run({ handler: cleanTemporaryFiles, data: {} });
        expect(report).to.equal("Removed 1 temporary file left over from incomplete writes");
        expect(await exists(old)).to.be.false;
        expect(await exists(current)).to.be.true;
      } finally {
        await fs.rm(current, { force: true });
      }
    });

    it("returns undefined when there's nothing to remove", async function () {
      expect(await scheduler.run({ handler: cleanTemporaryFiles, data: {} })).to.be.undefined;
    });
  });

  describe("cleanTaskArtifacts", function () {
    it("returns undefined when artifactsDir is empty", async function () {
      const report = await scheduler.run({ handler: cleanTaskArtifacts, data: {} });
      expect(report).to.be.undefined;
    });

    it("removes directories for tasks that no longer exist", async function () {
      const rows = await handle.all<{ task_id: number }>(`INSERT INTO tasks(type, status) VALUES ('test', 'running') RETURNING task_id`);
      const task_id = rows[0].task_id;
      const dir = await vfs.createTaskWorkspace(task_id);
      await expect(fs.access(dir)).to.be.fulfilled;

      await handle.run(`DELETE FROM tasks WHERE task_id = $1`, [task_id]);
      const report = await scheduler.run({ handler: cleanTaskArtifacts, data: {} });
      expect(report).to.equal("Cleaned 1 stale artifact directory");
      await expect(fs.access(dir)).to.be.rejectedWith("ENOENT");
    });

    it("keeps directories for tasks that still exist", async function () {
      const rows = await handle.all<{ task_id: number }>(`INSERT INTO tasks(type, status) VALUES ('test', 'running') RETURNING task_id`);
      const task_id = rows[0].task_id;
      const dir = await vfs.createTaskWorkspace(task_id);

      const report = await scheduler.run({ handler: cleanTaskArtifacts, data: {} });
      expect(report).to.be.undefined;
      await expect(fs.access(dir)).to.be.fulfilled;
    });

    it("ignores non-numeric entries in artifactsDir", async function () {
      await fs.mkdir(path.join(vfs.artifactsDir, "not-a-task-id"), { recursive: true });

      const report = await scheduler.run({ handler: cleanTaskArtifacts, data: {} });
      expect(report).to.be.undefined;
      await expect(fs.access(path.join(vfs.artifactsDir, "not-a-task-id"))).to.be.fulfilled;
    });
  });

  describe("cleanArchivedScenes", function () {
    /** A scene archived `ageDays` ago, holding a file */
    async function archived(name: string, ageDays: number, content = name): Promise<number> {
      const scene_id = await vfs.createScene(name);
      await vfs.writeFile(dataStream([content]), { scene: scene_id, name: "foo.txt", mime: "text/plain", user_id: null });
      await vfs.archiveScene(scene_id);
      await handle.run(`UPDATE scenes SET archived = now() - ($2::int || ' days')::interval WHERE scene_id = $1`, [scene_id, ageDays]);
      return scene_id;
    }
    const sceneIds = async () => (await handle.all<{ id: string }>(`SELECT scene_id::text AS id FROM scenes`)).map(r => parseInt(r.id));

    it("deletes the scenes archived more than a month ago, with their history", async function () {
      const old = await archived("old", 40);
      const recent = await archived("recent", 20);
      const live = await vfs.createScene("live");
      //Archiving doesn't touch the scene's creation date
      await handle.run(`UPDATE scenes SET ctime = now() - interval '2 years'`);

      expect(await scheduler.run({ handler: cleanArchivedScenes, data: {} })).to.equal("Deleted 1 scene archived more than a month ago");
      expect(await sceneIds()).to.have.members([recent, live]);
      expect(await handle.all(`SELECT file_id FROM files WHERE fk_scene_id = $1`, [old])).to.have.length(0);
    });

    it("lets the next loose objects cleanup free their objects, unless another scene uses them", async function () {
      const hashOf = async (scene: number) => (await handle.get<{ hash: string }>(`SELECT hash FROM files WHERE fk_scene_id = $1 AND name = 'foo.txt'`, [scene]))!.hash;
      const gone = await hashOf(await archived("gone", 40, "only in gone"));
      const shared = await hashOf(await archived("shared", 40, "also elsewhere"));
      const other = await vfs.createScene("other");
      await vfs.writeFile(dataStream(["also elsewhere"]), { scene: other, name: "foo.txt", mime: "text/plain", user_id: null });
      const objects = () => fs.readdir(vfs.objectsDir);
      expect(await objects()).to.include.members([gone, shared]);

      await scheduler.run({ handler: cleanArchivedScenes, data: {} });
      await scheduler.run({ handler: cleanLooseObjects, data: { graceMs: 0 } });
      expect(await objects()).to.include(shared).and.not.include(gone);
    });

    it("does nothing when no archive is old enough", async function () {
      await archived("recent", 20);
      expect(await scheduler.run({ handler: cleanArchivedScenes, data: {} })).to.be.undefined;
      expect(await sceneIds()).to.have.length(1);
    });
  });

  describe("cleanOldNotifications", function () {
    let uid: number;
    this.beforeEach(async function () {
      uid = (await new UserManager(handle).addUser("notified-" + Date.now(), "12345678")).uid;
    });
    this.afterEach(async function () {
      await config.set("notifications_retention_days", 90);
      await handle.run(`DELETE FROM users WHERE user_id = $1`, [uid]);
    });

    async function notify({ ageDays, read = false, task = false }: { ageDays: number, read?: boolean, task?: boolean }): Promise<number> {
      let task_id: number | null = null;
      if (task) [{ task_id }] = await handle.all<{ task_id: number }>(`INSERT INTO tasks(type, status) VALUES ('test', 'success') RETURNING task_id`);
      const [{ notification_id }] = await handle.all<{ notification_id: string }>(`
        INSERT INTO notifications(fk_user_id, fk_task_id, type, read, mtime)
        VALUES ($1, $2, 'addedToGroup', $3, now() - ($4::int || ' days')::interval)
        RETURNING notification_id
      `, [uid, task_id, read, ageDays]);
      return parseInt(notification_id);
    }
    const remaining = async () => (await handle.all<{ id: string }>(`SELECT notification_id::text AS id FROM notifications WHERE fk_user_id = $1`, [uid])).map(r => parseInt(r.id)).sort();

    it("removes old notifications that aren't about a task, read or not", async function () {
      await notify({ ageDays: 100 });
      await notify({ ageDays: 100, read: true });
      const recent = await notify({ ageDays: 10 });
      //That one follows its task
      const ofTask = await notify({ ageDays: 100, task: true });

      expect(await scheduler.run({ handler: cleanOldNotifications, data: {} })).to.equal(2);
      expect(await remaining()).to.deep.equal([recent, ofTask].sort());
    });

    it("can be disabled", async function () {
      await config.set("notifications_retention_days", 0);
      const old = await notify({ ageDays: 1000 });
      expect(await scheduler.run({ handler: cleanOldNotifications, data: {} })).to.equal(0);
      expect(await remaining()).to.deep.equal([old]);
    });
  });

  describe("cleanExpiredCredentials", function () {
    const days = 24 * 3600_000;
    const ago = (ms: number) => new Date(Date.now() - ms);
    let userManager: UserManager, uid: number, clientId: number;
    this.beforeEach(async function () {
      userManager = new UserManager(handle);
      uid = (await userManager.addUser("credentials-" + Date.now(), "12345678")).uid;
      clientId = (await userManager.createClient("client-" + Date.now(), ["https://example.com/cb"])).client.id;
    });
    this.afterEach(async function () {
      await handle.run(`DELETE FROM users WHERE user_id = $1`, [uid]);
      await handle.run(`DELETE FROM oauth_clients WHERE client_id = $1`, [clientId]);
    });

    async function session(expires: Date) {
      return (await userManager.createSession(uid, { expires })).session.id;
    }
    async function token(expires: Date | null) {
      return (await userManager.createToken(uid, { name: "t", expires })).meta.id;
    }
    async function code(expires: Date) {
      const c = await userManager.createAuthorizationCode({ clientId, uid, scope: ["all"], redirectUri: "https://example.com/cb", codeChallenge: "x" });
      await handle.run(`UPDATE oauth_codes SET expires_at = $1 WHERE fk_user_id = $2 AND expires_at > now()`, [expires, uid]);
      return c;
    }
    const remaining = async (table: string, id: string) => (await handle.all<{ id: string }>(`SELECT ${id}::text AS id FROM ${table} WHERE fk_user_id = $1`, [uid])).map(r => parseInt(r.id));

    it("removes sessions and tokens long expired, and expired authorization codes", async function () {
      const sessions = { old: await session(ago(31 * days)), recent: await session(ago(1 * days)), live: await session(ago(-1 * days)) };
      const tokens = { old: await token(ago(31 * days)), recent: await token(ago(1 * days)), forever: await token(null) };
      await code(ago(60_000));
      const live = await code(ago(-60_000));

      const report = await scheduler.run({ handler: cleanExpiredCredentials, data: {} });
      expect(report).to.equal("Removed expired credentials: 1 session, 1 API token, 1 authorization code");
      expect((await remaining("user_sessions", "session_id")).sort()).to.deep.equal([sessions.recent, sessions.live].sort());
      expect((await remaining("api_tokens", "token_id")).sort()).to.deep.equal([tokens.recent, tokens.forever].sort());
      expect(await userManager.exchangeAuthorizationCode(live)).to.be.ok;
    });

    it("returns undefined when there's nothing to remove", async function () {
      await session(ago(-1 * days));
      expect(await scheduler.run({ handler: cleanExpiredCredentials, data: {} })).to.be.undefined;
    });

    it("expired ones aren't listed meanwhile", async function () {
      const live = await session(ago(-1 * days));
      await session(ago(1 * days));
      const tokens = [await token(ago(-1 * days)), await token(null)];
      await token(ago(1 * days));
      expect((await userManager.getSessions(uid)).map(s => s.id)).to.deep.equal([live]);
      expect((await userManager.getTokens(uid)).map(t => t.id).sort()).to.deep.equal(tokens.sort());
    });
  });

  describe("optimize", function () {
    it("returns a non-empty message", async function () {
      const out = await scheduler.run({ handler: optimize, data: {} });
      expect(out).to.be.a("string").and.have.length.greaterThan(0);
    });
  });

  describe("runCleanup", function () {
    const expectedPhases = ["cleanArchivedScenes", "cleanLooseObjects", "checkForMissingObjects", "cleanTemporaryFiles", "cleanTaskArtifacts", "cleanOldTasks", "cleanOldNotifications", "cleanExpiredCredentials", "optimize"];

    async function expectAllPhasesSucceed() {
      const tree = await handle.all<{ type: string; status: string }>(`
        SELECT type, status FROM tasks WHERE type = ANY($1::text[])
      `, [expectedPhases]);
      expect(tree.map(r => r.type).sort()).to.deep.equal([...expectedPhases].sort());
      for (const row of tree) {
        expect(row.status, `phase ${row.type} should succeed`).to.equal("success");
      }
    }

    it("runs all phases as child tasks on startup", async function () {
      await scheduler.run({ handler: runCleanup, data: { trigger: "startup" } });
      await expectAllPhasesSucceed();
    });

    it("runs all phases as child tasks on scheduled trigger", async function () {
      await scheduler.run({ handler: runCleanup, data: { trigger: "scheduled" } });
      await expectAllPhasesSucceed();
    });

    it("defaults trigger to scheduled when omitted", async function () {
      await scheduler.run({ handler: runCleanup, data: {} });
      await expectAllPhasesSucceed();
    });

    describe("when phases fail", function () {
      const moved = (dir: string) => `${dir}.moved`;
      //cleanLooseObjects can't list objects that aren't there, cleanTaskArtifacts can't list what isn't a directory
      async function breakPhases({ objects = true, artifacts = false } = {}) {
        if (objects) await fs.rename(vfs.objectsDir, moved(vfs.objectsDir));
        if (artifacts) {
          await fs.rename(vfs.artifactsDir, moved(vfs.artifactsDir)).catch((e: any) => { if (e.code !== "ENOENT") throw e; });
          await fs.writeFile(vfs.artifactsDir, "not a directory");
        }
      }
      this.afterEach(async function () {
        if (await fs.access(moved(vfs.objectsDir)).then(() => true, () => false)) {
          await fs.rename(moved(vfs.objectsDir), vfs.objectsDir);
        }
        const artifacts = await fs.stat(vfs.artifactsDir).catch(() => null);
        if (artifacts?.isFile()) {
          await fs.rm(vfs.artifactsDir);
          await fs.rename(moved(vfs.artifactsDir), vfs.artifactsDir).catch((e: any) => { if (e.code !== "ENOENT") throw e; });
        }
      });

      const statuses = async () => Object.fromEntries((await handle.all<{ type: string; status: string }>(`
        SELECT type, status FROM tasks WHERE type = ANY($1::text[])
      `, [[...expectedPhases, "runCleanup"]])).map(r => [r.type, r.status]));

      it("still runs every phase, then fails with an AggregateError", async function () {
        await breakPhases();
        const err = await expect(scheduler.run({ handler: runCleanup, data: {} })).to.be.rejectedWith(AggregateError);
        expect(err.errors).to.have.length(1);
        expect(err.errors[0].code).to.equal("ENOENT");
        expect(await statuses()).to.deep.equal({
          runCleanup: "error",
          cleanArchivedScenes: "success",
          cleanLooseObjects: "error",
          checkForMissingObjects: "success",
          cleanTemporaryFiles: "success",
          cleanTaskArtifacts: "success",
          cleanOldTasks: "success",
          cleanOldNotifications: "success",
          cleanExpiredCredentials: "success",
          optimize: "success",
        });
      });

      it("collects every failure, and names them in its message", async function () {
        await breakPhases({ objects: true, artifacts: true });
        const err = await expect(scheduler.run({ handler: runCleanup, data: {} })).to.be.rejectedWith(AggregateError);
        expect(err.errors).to.have.length(2);
        expect(err.message).to.match(/^2 cleanup phases failed: cleanLooseObjects \(ENOENT[^)]*\), cleanTaskArtifacts \(ENOTDIR[^)]*\)$/);
      });

      it("keeps that message in the output of its task", async function () {
        await breakPhases();
        await expect(scheduler.run({ handler: runCleanup, data: {} })).to.be.rejected;
        const [{ output }] = await handle.all<{ output: { message: string } }>(`SELECT output FROM tasks WHERE type = 'runCleanup'`);
        expect(output.message).to.match(/^1 cleanup phase failed: cleanLooseObjects \(ENOENT/);
      });
    });
  });

  describe("reapOrphans", function () {
    it("marks pending/running tasks as error, saying why", async function () {
      const ids: Record<string, number> = {};
      for (const status of ["pending", "running"]) {
        const r = await handle.all<{ task_id: number }>(`
          INSERT INTO tasks(type, data, status) VALUES ('orphan', '{}'::jsonb, $1::task_status) RETURNING task_id
        `, [status]);
        ids[status] = r[0].task_id;
      }
      const reaped = await scheduler.reapOrphans();
      expect(reaped).to.equal(2);

      for (const status of Object.keys(ids)) {
        const row = await handle.get<{ status: string; output: any }>(`SELECT status, output FROM tasks WHERE task_id = $1`, [ids[status]]);
        expect(row?.status).to.equal("error");
        expect(row?.output).to.include({ name: "StaleTaskError", message: "Interrupted by a server restart" });
        expect(row?.output).to.have.deep.property("i18n", { key: "errors.task.orphaned", params: {} });
      }
    });

    it("leaves uploads waiting for their data: their client may still send it", async function () {
      const [{ task_id }] = await handle.all<{ task_id: number }>(`
        INSERT INTO tasks(type, data, status) VALUES ('parseUserUpload', '{}'::jsonb, 'initializing') RETURNING task_id
      `);
      expect(await scheduler.reapOrphans()).to.equal(0);
      expect((await scheduler.getTask(task_id)).status).to.equal("initializing");
    });

    it("leaves terminal tasks untouched", async function () {
      const ok = await handle.all<{ task_id: number }>(`
        INSERT INTO tasks(type, data, status) VALUES ('done', '{}'::jsonb, 'success') RETURNING task_id
      `);
      const err = await handle.all<{ task_id: number }>(`
        INSERT INTO tasks(type, data, status, output) VALUES ('failed', '{}'::jsonb, 'error', '{"error":{"name":"X","message":"y"}}'::json) RETURNING task_id
      `);

      await scheduler.reapOrphans();

      const okRow = await handle.get<{ status: string }>(`SELECT status FROM tasks WHERE task_id = $1`, [ok[0].task_id]);
      const errRow = await handle.get<{ status: string; output: any }>(`SELECT status, output FROM tasks WHERE task_id = $1`, [err[0].task_id]);
      expect(okRow?.status).to.equal("success");
      expect(errRow?.status).to.equal("error");
      expect(errRow?.output).to.have.nested.property("error.name", "X");
    });
  });
});
