import { isDeepStrictEqual } from "node:util";

import { Diff, DELETE_KEY, isPatch } from "./pointers/types.js";

/**
 * Where a save changes something that somebody else changed differently since the document it was edited from.
 * Its diff is applied over theirs (see `structuredDocMerge`), so there, what they did is replaced.
 * Changing a thing the same way, or different things of an object, isn't a conflict.
 *
 * @param theirs the changes saved meanwhile: `diff(ref, current)`
 * @param ours the changes being saved: `diff(ref, next)`
 * @returns the paths of what both changed, "/"-separated, in the dereferenced document (see `toPointers`):
 * nodes, annotations and the like by their id. Example: "scenes/0/nodes/Kd8Qd2x0aPAy/name"
 */
export function conflicts(theirs :Diff<any>, ours :Diff<any>, path :string[] = []) :string[]{
  const found :string[] = [];
  for(const key of Object.keys(ours)){
    if(!(key in theirs)) continue;
    const [a, b] = [theirs[key], ours[key]];
    if(isPatch(theirs, key) && isPatch(ours, key)){
      found.push(...conflicts(a, b, [...path, key]));
    }else if(!(a === DELETE_KEY && b === DELETE_KEY) && !isDeepStrictEqual(a, b)){
      found.push([...path, key].join("/"));
    }
  }
  return found;
}
