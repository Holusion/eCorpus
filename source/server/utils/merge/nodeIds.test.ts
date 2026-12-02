import { IDocument } from "../schema/document.js";
import { fillNodeIds, stableNodeId } from "./nodeIds.js";


describe("stableNodeId()", function(){
  it("is 12 letters and digits, like Voyager's ids", function(){
    expect(stableNodeId(1, 0)).to.match(/^[A-Za-z0-9]{12}$/);
  });

  it("is always the same for a scene's node", function(){
    expect(stableNodeId(12, 3)).to.equal(stableNodeId(12, 3));
  });

  it("differs from a node to another, and from a scene to another", function(){
    expect(stableNodeId(12, 3)).to.not.equal(stableNodeId(12, 4));
    expect(stableNodeId(12, 3)).to.not.equal(stableNodeId(13, 3));
  });
});

describe("fillNodeIds()", function(){
  const doc = (...ids :Array<string|undefined>)=>({nodes: ids.map(id=>(id? {id, name: id}: {name: "none"}))}) as any as IDocument;

  it("gives the nodes without one their stable id", function(){
    const d = doc(undefined, "kept", undefined);
    expect(fillNodeIds(d, 7)).to.equal(true);
    expect(d.nodes!.map(n=>n.id)).to.deep.equal([stableNodeId(7, 0), "kept", stableNodeId(7, 2)]);
  });

  it("changes nothing when every node has one", function(){
    const d = doc("a", "b");
    expect(fillNodeIds(d, 7)).to.equal(false);
    expect(d).to.deep.equal(doc("a", "b"));
  });

  it("does nothing without nodes", function(){
    expect(fillNodeIds({} as IDocument, 7)).to.equal(false);
  });

  it("never gives a node another one's id", function(){
    const d = doc(stableNodeId(7, 1), undefined);
    fillNodeIds(d, 7);
    expect(d.nodes![1].id).to.equal(stableNodeId(7, 1) + "1");
  });
});
