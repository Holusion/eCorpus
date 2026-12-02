import {debuglog} from 'util';
import { Request, Response } from "express";

import { BadRequestError, PreconditionFailedError } from "../../../../../utils/errors.js";
import { getLocals, getUserId, getVfs } from "../../../../../utils/locals.js";
import { structuredDocMerge } from '../../../../../tasks/handlers/structuredDocMerge.js';
import type Vfs from "../../../../../vfs/index.js";

const debug = debuglog("http:body");

const mime = "application/si-dpo-3d.document+json";

/**
 * Document ids named by an `If-Match` header. Document ETags are the document's id, as a strong
 * tag (see `GET scene.svx.json`). `*` matches any document, which makes the write unconditional
 * and returns `null`. A weak or foreign tag can never match (RFC 9110 §13.1.1): it is left out,
 * so a header made only of those yields an empty list and the write fails its precondition.
 */
function parseIfMatch(header :string) :number[]|null{
  if(header.trim() === "*") return null;
  return header.split(",")
  .map(tag => /^"(\d+)"$/.exec(tag.trim())?.[1])
  .filter((id): id is string => typeof id === "string")
  .map(id => parseInt(id, 10));
}

/**
 * Writes the document only if one of `ids` is still the scene's current document.
 * The read takes the row lock the write will, so a concurrent save can't slip in between.
 */
async function writeIfCurrent(vfs :Vfs, res :Response, ids :number[], props :{scene :string, user_id :number|null, data :string}){
  return await vfs.isolate(async tr =>{
    const current = await tr.getDoc(props.scene, true);
    if(!ids.includes(current.id)){
      //Tell the client which document it would have had to start from.
      res.set("ETag", `"${current.id}"`);
      throw new PreconditionFailedError(`scene.svx.json in ${props.scene} has changed since it was read`);
    }
    return await tr.writeDoc(props.data, {scene: props.scene, user_id: props.user_id, name: "scene.svx.json", mime});
  });
}

/**
 * Special handler for svx files to disallow the upload of invalid JSON.
 * @todo Should check against the official json schema using ajv
 *
 * A save says which document it was edited from with `If-Match`, quoting the ETag it read:
 * - no `If-Match` (or `*`): written as is, `204`.
 * - the current document: written as is, `204`.
 * - an older document of this scene, with `enable_document_merge`: the client's changes are
 *   merged into the current document, `205 Reset Content`. Merging nothing is still a `204`.
 *   Its `Merge-Conflicts` header counts what the save changed that was changed differently meanwhile:
 *   the save's change replaced the other one there (see the merge task's log for where).
 * - anything else: `412 Precondition Failed`, nothing written. Its ETag names the current document.
 *
 * Clients that predate `If-Match` sent the reference id in the body as `asset.id`.
 * That is still honoured, with the semantics it always had: used only to merge.
 *
 * Every success carries an `ETag` naming the document that is current for the scene once
 * the write is done, the same token `GET scene.svx.json` reports. On 204 that is all the client
 * needs to keep editing without re-reading the document; on 205 it names the merged document
 * it has to load.
 */
export default async function handlePutDocument(req :Request, res :Response){
  const {config, taskScheduler, vfs} = getLocals(req);
  const uid = getUserId(req);
  const {scene:sceneName} = req.params;
  const newDoc = req.body;

  if(typeof newDoc !== "object"|| !Object.keys(newDoc).length){
    debug("Bad JSON body:", JSON.stringify(newDoc, null, 2));
    throw new BadRequestError(`Invalid json document`);
  }
  const legacyRefId = newDoc?.asset?.id;
  if(typeof legacyRefId !== "undefined") delete newDoc.asset.id; //Don't write this to DB

  const ifMatch = req.get("If-Match");
  const ids = (typeof ifMatch === "string")? parseIfMatch(ifMatch) : null;
  const merge = config.get("enable_document_merge");

  let refId :number|undefined;
  if(ids){
    if(!merge || ids.length !== 1){
      const {id} = await writeIfCurrent(vfs, res, ids, {scene: sceneName, user_id: uid, data: JSON.stringify(newDoc)});
      res.set("ETag", `"${id}"`);
      res.status(204).send();
      return;
    }
    refId = ids[0];
    //Only a past version of this scene's document can be merged from.
    //Anything else is a tag this resource never had, so it can't match.
    const refDoc = await vfs.getFileById(refId).catch(e=>{
      if(e.code === 404) return undefined;
      throw e;
    });
    const {id: scene_id} = await vfs.getScene(sceneName);
    if(refDoc?.scene_id !== scene_id || refDoc.name !== "scene.svx.json" || !refDoc.data){
      res.set("ETag", `"${(await vfs.getDoc(scene_id)).id}"`);
      throw new PreconditionFailedError(`scene.svx.json in ${sceneName} has no version ${ifMatch}`);
    }
  }else if(typeof ifMatch === "undefined" && merge && legacyRefId){
    refId = legacyRefId;
  }

  if(!refId){
    const {id} = await getVfs(req).writeDoc(JSON.stringify(newDoc), {scene: sceneName, user_id: uid, name: "scene.svx.json", mime});
    res.set("ETag", `"${id}"`);
    res.status(204).send();
    return;
  }

  let {id: scene_id} = await vfs.getScene(sceneName);
  //Run the merge in a task so we get more logs when necessary
  let {code, id, conflicts} = await taskScheduler.run({
    immediate: true,
    scene_id,
    user_id: uid,
    data: {
      docData: newDoc,
      refId,
    },
    handler: structuredDocMerge,
  });

  res.set("ETag", `"${id}"`);
  if(code === 205) res.set("Merge-Conflicts", (conflicts?.length ?? 0).toString(10));
  res.status(code).send();
};
