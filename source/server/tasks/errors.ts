
import { HTTPError } from "../utils/errors.js";
import { Localized, LocalizedData } from "../utils/i18n.js";


/**
 * Raised by the scheduler watchdog when a task exceeds its configured time budget.
 * @see runtime config `task_timeout_seconds`
 */
export class TaskTimeoutError extends Error {
  constructor(public readonly timeoutMs: number, taskType?: string, taskId?: number){
    super(`Task ${taskType ?? "?"}#${taskId ?? "?"} exceeded its ${Math.round(timeoutMs / 1000)}s time budget and was aborted by the watchdog`);
    this.name = "TaskTimeoutError";
  }
}


/**
 * A task that was dropped before it started: what was to run it stopped first.
 * Typically a child task still waiting for its turn when its parent settled.
 */
export class TaskCancelledError extends Error {
  constructor(reason?: unknown){
    const why = reason instanceof Error ? reason.message : typeof reason === "string" ? reason : "";
    super(`Task was dropped before it started${why ? ` (${why})` : ""}`);
    this.name = "TaskCancelledError";
  }
}


/**
 * Settles a task that nothing would ever complete: orphaned by a restart, lost track of, or given up waiting for its data.
 * Its message is localized: users see it in their lists of tasks.
 */
export class StaleTaskError extends Error {
  readonly i18n: LocalizedData;
  constructor(message: Localized){
    super(message.toString());
    this.name = "StaleTaskError";
    this.i18n = message.toData();
  }
}


/**
 * Constructs an appropriate error from a generic object
 * returned from the database
 */
export function parseTaskError(output: any) :Error|HTTPError{
  if(typeof output === "string" && output.length) return new Error(output);
  let err :any = (output?.name == "HTTPError" && typeof output.code === "number")?new HTTPError(output.code, "Unknown task error"):new Error("Unknown task error");
  if(! output || typeof output !== "object") return err;
  for(let key in output){
    err[key] = output[key];
  }
  return err;
}
/**
 * Serializes an `Error` or {@link HTTPError}.
 * 
 * The string is guaranteed to be the serialization of an object with at least a "message" property
 * Iterates over the `message` and `stack` properties of standard errors, which `JSON.stringify` wouldn't do
 * @fixme we should possibly try to handle errors issued from postgresql too
 */
export function serializeTaskError(e: HTTPError|Error|string):string{
  if(typeof e === "string") return JSON.stringify({message: e});
  else if(!e || typeof e !== "object") return JSON.stringify({message: `Error: ${e}`});
  else if(!e.message) return JSON.stringify({message: `Error: ${JSON.stringify(e)}`});
  let obj :any = {}
  for(let key of Object.getOwnPropertyNames(e)){
    obj[key] = (e as any)[key];
  }
  obj["name"] = e.name;
  return JSON.stringify(obj);
}
