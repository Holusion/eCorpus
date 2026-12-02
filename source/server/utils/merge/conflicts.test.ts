import { conflicts } from "./conflicts.js";
import { diff, diffDoc } from "./index.js";
import { IDocument } from "../schema/document.js";
import { fixturesDir } from "../../__test_fixtures/fixtures.js";

import fs from "node:fs/promises";
import path from "node:path";


describe("conflicts()", function(){
  /** What `next` changes that `current` changed too, since `ref` */
  const between = (ref :any, current :any, next :any)=>conflicts(diff<any>(ref, current), diff<any>(ref, next));

  it("finds a value both changed differently", function(){
    expect(between({a: {b: 1}}, {a: {b: 2}}, {a: {b: 3}})).to.deep.equal(["a/b"]);
  });

  it("isn't changing the same value the same way", function(){
    expect(between({a: {b: 1}}, {a: {b: 2}}, {a: {b: 2}})).to.deep.equal([]);
  });

  it("isn't changing different values of an object", function(){
    expect(between({a: {b: 1, c: 1}}, {a: {b: 2, c: 1}}, {a: {b: 1, c: 2}})).to.deep.equal([]);
  });

  it("finds an object one changed and the other deleted", function(){
    expect(between({a: {b: 1}}, {}, {a: {b: 2}}), "changed what they deleted").to.deep.equal(["a"]);
    expect(between({a: {b: 1}}, {a: {b: 2}}, {}), "deleted what they changed").to.deep.equal(["a"]);
  });

  it("isn't both deleting the same thing", function(){
    expect(between({a: {b: 1}, c: 1}, {c: 1}, {c: 1})).to.deep.equal([]);
  });

  it("finds a document's nodes by id", async function(){
    const ref :IDocument = JSON.parse(await fs.readFile(path.resolve(fixturesDir, "documents/01_simple.svx.json"), "utf8"));
    const [current, next] = [structuredClone(ref), structuredClone(ref)];
    current.nodes![1].name = "Theirs";
    next.nodes![1].name = "Ours";
    next.nodes![2].name = "Not theirs";
    const found = conflicts(diffDoc(ref, current), diffDoc(ref, next));
    expect(found).to.have.length(1);
    expect(found[0]).to.match(new RegExp(`/${ref.nodes![1].id}/name$`));
  });
});
