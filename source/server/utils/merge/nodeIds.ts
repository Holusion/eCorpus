import { createHash } from "node:crypto";

import type { IDocument } from "../schema/document.js";

/** Voyager's id characters (see ff-core's uniqueId): letters and digits */
const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/**
 * The id of the node at `index` in a document of scene `scene_id` that doesn't have one.
 * Always the same, like Voyager's ids otherwise: 12 letters and digits.
 */
export function stableNodeId(scene_id :number, index :number) :string{
  const hash = createHash("sha256").update(`${scene_id}/nodes/${index}`).digest();
  let id = "";
  for(let i = 0; i < 12; i++) id += chars[hash[i] % chars.length];
  return id;
}

/**
 * Gives every node of `doc` that has no id the one it would always get (see {@link stableNodeId}), in place.
 *
 * Documents saved before Voyager kept its nodes' ids have none, and Voyager makes up random ones when it loads them.
 * Two people editing such a scene would then save the same nodes under different ids, which a merge can't match:
 * it would keep both. Served and merged with these, a node has the same id for everyone until it's saved with it.
 * @returns whether any node got an id
 */
export function fillNodeIds(doc :IDocument, scene_id :number) :boolean{
  const nodes = doc.nodes;
  if(!Array.isArray(nodes)) return false;
  const used = new Set(nodes.map(node=>node?.id).filter(Boolean));
  let filled = false;
  nodes.forEach((node, index)=>{
    if(!node || node.id) return;
    let id = stableNodeId(scene_id, index);
    //Can't be another node's: suffixed, the same way every time
    for(let n = 1; used.has(id); n++) id = `${stableNodeId(scene_id, index)}${n}`;
    used.add(id);
    node.id = id;
    filled = true;
  });
  return filled;
}
