import { Request, Response } from "express";

import { getVfs } from "../../../../../utils/locals.js";
import { fillNodeIds } from "../../../../../utils/merge/nodeIds.js";


/** The document, its nodes all with an id. As it is if they have one, or if it can't be read: it's served all the same */
function withNodeIds(data :string, scene_id :number) :string{
  let doc;
  try{
    doc = JSON.parse(data);
  }catch(e){
    return data;
  }
  return fillNodeIds(doc, scene_id)? JSON.stringify(doc) : data;
}

/**
 * Nodes saved without an id get the one they always get (see `fillNodeIds`), so that everybody editing the scene
 * saves them under the same one. The ETag still names the stored document: what's served for it never changes.
 * @todo use file compression for text assets. Data _should_ be compressed at rest on the server
 */
export default async function handleGetDocument(req :Request, res :Response){
  const vfs = getVfs(req);
  const {scene:scene_name} = req.params;
  let scene = await vfs.getScene(scene_name);
  let f = await vfs.getDoc(scene.id);
  let data = Buffer.from(withNodeIds(f.data, scene.id), "utf-8");

  //The VFS is append-only, so a document id names exactly one version of this resource:
  //as strong a validator as a hash of its bytes. Clients quote it back in `If-Match` on PUT.
  res.set("ETag", `"${f.id}"`);
  res.set("Last-Modified", f.mtime.toUTCString());
  if(req.fresh){
    res.status(304).send("Not Modified");
    return;
  }

  res.set("Content-Type", "application/si-dpo-3d.document+json");
  res.set("Content-Length", data.length.toString(10));
  res.status(200).send(data);
};
