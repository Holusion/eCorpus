import fs from "fs/promises";
import path from "path";
import { randomBytes } from "crypto";
import { fileURLToPath } from 'url';

import request from "supertest";

import User, { UserLevels } from "../../../../../auth/User.js";
import UserManager from "../../../../../auth/UserManager.js";
import Vfs from "../../../../../vfs/index.js";

import { fixturesDir } from "../../../../../__test_fixtures/fixtures.js";


describe("GET /scenes/:scene/scene.svx.json", function(){
  
  let vfs :Vfs, userManager :UserManager, user :User, admin :User;
  let sampleDocString :string;
  let titleSlug :string, scene_id :number, sampleDoc :any;

  this.beforeAll(async function(){
    let locals = await createIntegrationContext(this);
    vfs = locals.vfs;
    userManager = locals.userManager;
    user = await userManager.addUser("bob", "12345678");
    admin = await userManager.addUser("alice", "12345678", "admin");

    sampleDocString = await fs.readFile(path.resolve(fixturesDir, "documents/01_simple.svx.json"), {encoding:"utf8"});
  });


  this.beforeEach(async function(){
    //Initialize a unique scene for each test
    titleSlug = this.currentTest?.title.replace(/[^\w]/g, "_").slice(0, 15)+"_"+randomBytes(4).toString("base64url");
    scene_id = await vfs.createScene(titleSlug, user.uid);
    sampleDoc = JSON.parse(sampleDocString);
    await vfs.writeDoc(sampleDocString, {scene: scene_id, user_id: user.uid, name: "scene.svx.json", mime: "application/si-dpo-3d.document+json"});
  });


  it("serves the document as stored", async function(){
    //The revision is in the ETag only. It used to be injected as `asset.id` for clients to send back.
    let {data} = await vfs.getDoc(titleSlug);
    let res = await request(this.server).get(`/scenes/${titleSlug}/scene.svx.json`)
    .set("Authorization", await bearer("bob"))
    .expect(200)
    .expect("Content-Type", "application/si-dpo-3d.document+json");

    expect(res.text).to.equal(data);
    expect(JSON.parse(res.text).asset).not.to.have.property("id");
  });

  it("sets the document id as the ETag", async function(){
    let {id} = await vfs.getDoc(titleSlug);
    let res = await request(this.server).get(`/scenes/${titleSlug}/scene.svx.json`)
    .set("Authorization", await bearer("bob"))
    .expect(200);

    expect(res.headers).to.have.property("etag", `"${id}"`);
  });

  describe("a document saved before nodes had ids", function(){
    /** Stores the sample without its nodes' ids, as Voyager saved documents before it kept them */
    async function writeLegacy(){
      const doc = JSON.parse(sampleDocString);
      for(const node of doc.nodes) delete node.id;
      return await vfs.writeDoc(JSON.stringify(doc), {scene: scene_id, user_id: user.uid, name: "scene.svx.json", mime: "application/si-dpo-3d.document+json"});
    }
    const get = async (ctx :Mocha.Context)=>request(ctx.server).get(`/scenes/${titleSlug}/scene.svx.json`)
    .set("Authorization", await bearer("bob"))
    .expect(200);

    it("serves its nodes with ids, the same ones every time", async function(){
      await writeLegacy();
      const first = JSON.parse((await get(this)).text);
      const second = JSON.parse((await get(this)).text);
      const ids = first.nodes.map((n :any)=>n.id);
      expect(ids.every((id :any)=>typeof id === "string" && id.length)).to.equal(true);
      expect(new Set(ids).size, "one per node").to.equal(ids.length);
      expect(second.nodes.map((n :any)=>n.id)).to.deep.equal(ids);
    });

    it("keeps the stored document's ETag", async function(){
      const {id} = await writeLegacy();
      expect((await get(this)).headers).to.have.property("etag", `"${id}"`);
    });
  });

  it("changes the ETag when a new generation is written", async function(){
    let first = await request(this.server).get(`/scenes/${titleSlug}/scene.svx.json`)
    .set("Authorization", await bearer("bob"))
    .expect(200);

    await vfs.writeDoc(sampleDocString, {scene: scene_id, user_id: user.uid, name: "scene.svx.json", mime: "application/si-dpo-3d.document+json"});

    let second = await request(this.server).get(`/scenes/${titleSlug}/scene.svx.json`)
    .set("Authorization", await bearer("bob"))
    .expect(200);

    //Same bytes on disk, but a new generation the client must be able to tell apart
    expect(second.headers.etag).to.not.equal(first.headers.etag);
  });

  it("returns 304 on a conditional GET that matches the ETag", async function(){
    let first = await request(this.server).get(`/scenes/${titleSlug}/scene.svx.json`)
    .set("Authorization", await bearer("bob"))
    .expect(200);

    await request(this.server).get(`/scenes/${titleSlug}/scene.svx.json`)
    .set("Authorization", await bearer("bob"))
    .set("If-None-Match", first.headers.etag)
    .expect(304);
  });

});
