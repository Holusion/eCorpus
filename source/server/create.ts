import type express from "express";


import UserManager from "./auth/UserManager.js";
import { mkdir } from "fs/promises";

import openDatabase, { type Database } from "./vfs/helpers/db.js";
import Vfs from "./vfs/index.js";
import defaultConfig, { Config, parse } from "./utils/config.js";
import createServer from "./routes/index.js";
import { TaskScheduler } from "./tasks/scheduler.js";
import { NotificationManager } from "./notifications/manager.js";
import { runCleanup } from "./tasks/handlers/cleanup.js";
import { reapStaleTasks } from "./tasks/reaper.js";
import { createLogger } from "./utils/log/index.js";

const log = createLogger("pg:connect");

export interface Services{
  app: express.Application;
  vfs: Vfs;
  taskScheduler: TaskScheduler;
  notifications: NotificationManager;
  userManager: UserManager;
  db: Database;
  close: ()=>Promise<void>;
}

export default async function createService(env = process.env) :Promise<Services>{
  const {files_dir, force_migration, database_uri, database_pool_size, clean_database} = parse(env);
  await Promise.all([files_dir].map(d=>mkdir(d, {recursive: true})));
  let db = await openDatabase({uri: database_uri, forceMigration: force_migration, poolSize: database_pool_size});
  let uri = new URL(database_uri);
  log.debug({ host: uri.hostname, port: uri.port, database: uri.pathname }, `Connected to database ${uri.hostname}:${uri.port}${uri.pathname}`);

  /**
   * When running tests, this may throw an error on singleton duplicate
   * It is generally an indication of bad or incomplete cleanup procedures.
   */
  const runtimeConfig: Config = await Config.open(db, env);

  const vfs = await Vfs.Open(files_dir, {db});
  const userManager = new UserManager(db);

  const taskScheduler = new TaskScheduler({db, vfs, userManager, config: runtimeConfig});
  //Doesn't connect to anything until someone subscribes
  const notifications = new NotificationManager({db, uri: database_uri});


  const intervals: ReturnType<typeof setInterval>[] = [];
  if(clean_database){
    const reaped = await taskScheduler.reapOrphans();
    if(reaped) console.log(`Reaped ${reaped} orphaned task${reaped === 1 ? "" : "s"} from previous process`);

    taskScheduler.run({ handler: runCleanup, data: { trigger: "startup" } })
      .catch(e => console.error("Startup cleanup failed:", e));

    intervals.push(setInterval(()=>{
      taskScheduler.run({ handler: runCleanup, data: { trigger: "scheduled" } })
        .catch(e => console.error("Periodic cleanup failed:", e));
    }, 24*3600*1000).unref());

    //Tasks that will never complete, which keep spinning in lists and notifications otherwise.
    //Not a task itself: it would fill lists of tasks with one every few minutes.
    const reapStale = ()=> reapStaleTasks({ tasks: taskScheduler, vfs, config: runtimeConfig })
      .catch(e => console.error("Reaping stale tasks failed:", e));
    reapStale();
    intervals.push(setInterval(reapStale, 10*60*1000).unref());
  }

  const app = await createServer({
    userManager,
    fileDir: files_dir,
    vfs,
    taskScheduler,
    notifications,
    config: runtimeConfig,
  });

  return {
    app,
    vfs,
    userManager,
    taskScheduler,
    notifications,
    db,
    async close(){
      try{
        intervals.forEach(clearInterval);
        await taskScheduler.close();
        await notifications.close();
        await vfs.close();
      }finally{
        //Always release the singleton
        Config.close();
      }
    }
  };
}
