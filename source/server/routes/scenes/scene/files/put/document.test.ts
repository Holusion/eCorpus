import fs from "fs/promises";
import path from "path";
import { randomBytes } from "crypto";

import request from "supertest";

import User, { UserLevels } from "../../../../../auth/User.js";
import UserManager from "../../../../../auth/UserManager.js";
import uid from "../../../../../utils/uid.js";
import Vfs from "../../../../../vfs/index.js";

import { fixturesDir } from "../../../../../__test_fixtures/fixtures.js";

describe("PUT /scenes/:scene/scene.svx.json", function(){
  
  let vfs :Vfs, userManager :UserManager, user :User, admin :User, config :any;
  let sampleDocString :string;
  let titleSlug :string, scene_id :number, sampleDoc :any;
  let firstDocId :number;

  this.beforeAll(async function(){
    let locals = await createIntegrationContext(this);
    await locals.config.set("enable_document_merge", true);
    config = locals.config;
    vfs = locals.vfs;
    userManager = locals.userManager;
    user = await userManager.addUser("bob", "12345678");
    admin = await userManager.addUser("alice", "12345678", "admin");

    sampleDocString = await fs.readFile(path.resolve(fixturesDir,"documents/01_simple.svx.json"), {encoding:"utf8"});
  });

  this.beforeEach(async function(){
    //Initialize a unique scene for each test
    titleSlug = this.currentTest?.title.replace(/[^\w]/g, "_").slice(0, 15)+"_"+randomBytes(4).toString("base64url");
    scene_id = await vfs.createScene(titleSlug, user.uid);
    sampleDoc = JSON.parse(sampleDocString);
    firstDocId = (await vfs.writeDoc(sampleDocString, {scene: scene_id, user_id: user.uid, name: "scene.svx.json", mime: "application/si-dpo-3d.document+json"})).id;
  });



  it("can PUT a scene's document", async function(){
    sampleDoc.asset.copyright = "Something Else";
    await request(this.server).put(`/scenes/${titleSlug}/scene.svx.json`)
    .set("Authorization", await bearer("bob"))
    .set("Content-Type", "application/si-dpo-3d.document+json")
    .send(sampleDoc)
    .expect(204);

    let {ctime, mtime, size, data, id, ...doc} =  await vfs.getDoc(scene_id);
    expect(doc).to.deep.equal({
      name: 'scene.svx.json',
      author_id: user.uid,
      author: user.username,
      generation: 2,
      hash: "vpX0f_vG7OW_3GwXOPme_Cv2qNLoINjYdTX770KMdEg",
      mime: "application/si-dpo-3d.document+json",
    });
    expect(mtime).to.be.instanceof(Date);
    expect(ctime).to.be.instanceof(Date);
    expect(JSON.parse(data)).to.deep.equal(sampleDoc);
  });

  it("uses a merge algorithm when possible", async function(){
    //Insert a small change that happened between checkout and commit
    
    let currentDoc = JSON.parse(sampleDocString);
    currentDoc.models[0].annotations = [
      {id: uid(), title:"Annotation"}
    ];
    await vfs.writeDoc(JSON.stringify(currentDoc), {scene: scene_id, user_id: user.uid, name: "scene.svx.json", mime: "application/si-dpo-3d.document+json"});


    //Make our user reference the first doc generation
    sampleDoc.asset.id = firstDocId;
    sampleDoc.metas[0].collection.titles["FR"] = "Titre 1";
    //205: the stored document is a merge, not what was sent. The client must reload.
    let r = await request(this.server).put(`/scenes/${titleSlug}/scene.svx.json`)
    .set("Authorization", await bearer("bob"))
    .set("Content-Type", "application/si-dpo-3d.document+json")
    .send(sampleDoc)
    .expect(205);

    let {ctime, mtime, data:docString, id, ...doc} =  await vfs.getDoc(scene_id);
    const data = JSON.parse(docString);

    //This is some trivial reconciliation. See the merge module's tests for advanced cases.
    expect(data.models).to.have.length(1);
    expect(data.models[0], JSON.stringify(data.models[0])).to.have.property("annotations").to.have.length(1);
    expect(data.metas).to.have.length(1);
    expect(data.metas[0]?.collection?.titles["FR"], `From ${JSON.stringify(data.metas)}`).to.equal("Titre 1");
  });

  it("performs structured merge on the document", async function(){
    //This is a slightly less trivial case where we check if proper deduplication is applied
    //Insert a change that happened between checkout and commit
        
    let currentDoc = JSON.parse(sampleDocString);
    let idx = currentDoc.nodes.push({
      "id": "XFHQzCrGFKcc",
      "name": "Model 1",
      "model": 1,
    }) -1;
    currentDoc.scenes[0].nodes.push(idx);
    currentDoc.models.push({
      "units": "mm",
      "derivatives": [
        {
          "usage": "Web3D",
          "quality": "High",
          "assets": [{
              "uri": "models/model1.glb",
              "type": "Model",
            }
          ]
        }
      ]
    });

    await vfs.writeDoc(JSON.stringify(currentDoc), {scene: scene_id, user_id: user.uid, name: "scene.svx.json", mime: "application/si-dpo-3d.document+json"});

    //Make our user reference the first doc generation
    sampleDoc.asset.id = firstDocId;
    idx = sampleDoc.nodes.push({
      "id": "xpxZWrFw0Twi",
      "name": "Model 2",
      "model": 1,
    }) -1;
    sampleDoc.scenes[0].nodes.push(idx);
    sampleDoc.models.push({
      "units": "mm",
      "derivatives": [
        {
          "usage": "Web3D",
          "quality": "High",
          "assets": [{
              "uri": "models/model2.glb",
              "type": "Model",
            }
          ]
        }
      ]
    });
    let r = await request(this.server).put(`/scenes/${titleSlug}/scene.svx.json`)
    .set("Authorization", await bearer("bob"))
    .set("Content-Type", "application/si-dpo-3d.document+json")
    .send(sampleDoc)
    .expect(205);

    let {ctime, mtime, data:docString, id, ...doc} =  await vfs.getDoc(scene_id);
    const data = JSON.parse(docString);
    expect(data.models).to.have.length(3);
    expect(data.nodes).to.have.length(6);
  });

  it("records the merge, with its diff, in the task log", async function(){
    //The one thing worth knowing after the fact. It used to sit behind a condition
    //`writeDoc` can never satisfy, so no merge has ever been logged.
    let currentDoc = JSON.parse(sampleDocString);
    currentDoc.models[0].annotations = [{id: uid(), title:"Annotation"}];
    await vfs.writeDoc(JSON.stringify(currentDoc), {scene: scene_id, user_id: user.uid, name: "scene.svx.json", mime: "application/si-dpo-3d.document+json"});

    sampleDoc.asset.id = firstDocId;
    sampleDoc.metas[0].collection.titles["FR"] = "Titre 1";
    await request(this.server).put(`/scenes/${titleSlug}/scene.svx.json`)
    .set("Authorization", await bearer("bob"))
    .set("Content-Type", "application/si-dpo-3d.document+json")
    .send(sampleDoc)
    .expect(205);

    const logs = await vfs._db.all<{severity :string, message :string}>(
      `SELECT severity, message FROM tasks_logs ORDER BY log_id`
    );
    const messages = logs.filter(l=>l.severity === "info").map(l=>l.message);
    expect(messages.join("\n"), "the merge itself").to.match(/three-way merge: rebased #\d+ onto #\d+/);
    expect(messages.join("\n"), "and what it applied").to.contain('"Titre 1"');
  });

  it("answers 204 when nobody wrote in between", async function(){
    //Fast-forward: the reference is still the current document, so what gets stored is
    //exactly what was sent and the client has nothing to reload.
    sampleDoc.asset.id = firstDocId;
    sampleDoc.metas[0].collection.titles["FR"] = "Titre 1";
    await request(this.server).put(`/scenes/${titleSlug}/scene.svx.json`)
    .set("Authorization", await bearer("bob"))
    .set("Content-Type", "application/si-dpo-3d.document+json")
    .send(sampleDoc)
    .expect(204);

    const {data} = await vfs.getDoc(scene_id);
    delete sampleDoc.asset.id; //never stored
    expect(JSON.parse(data)).to.deep.equal(sampleDoc);
  });

  it("answers 204 when the document didn't change", async function(){
    sampleDoc.asset.id = firstDocId;
    await request(this.server).put(`/scenes/${titleSlug}/scene.svx.json`)
    .set("Authorization", await bearer("bob"))
    .set("Content-Type", "application/si-dpo-3d.document+json")
    .send(sampleDoc)
    .expect(204);

    expect((await vfs.getDoc(scene_id)).generation, "no new generation for a no-op").to.equal(1);
  });

  it("sets an ETag naming the document it wrote", async function(){
    //No reference id: the plain overwrite path, which merge-disabled instances always take.
    sampleDoc.asset.copyright = "Something Else";
    const res = await request(this.server).put(`/scenes/${titleSlug}/scene.svx.json`)
    .set("Authorization", await bearer("bob"))
    .set("Content-Type", "application/si-dpo-3d.document+json")
    .send(sampleDoc)
    .expect(204);

    const {id} = await vfs.getDoc(scene_id);
    expect(id).to.not.equal(firstDocId);
    expect(res.headers).to.have.property("etag", `"${id}"`);
  });

  it("sets an ETag on a fast-forward", async function(){
    sampleDoc.asset.id = firstDocId;
    sampleDoc.metas[0].collection.titles["FR"] = "Titre 1";
    const res = await request(this.server).put(`/scenes/${titleSlug}/scene.svx.json`)
    .set("Authorization", await bearer("bob"))
    .set("Content-Type", "application/si-dpo-3d.document+json")
    .send(sampleDoc)
    .expect(204);

    const {id} = await vfs.getDoc(scene_id);
    expect(res.headers).to.have.property("etag", `"${id}"`);
  });

  it("sets an ETag on a no-op, naming the document that is still current", async function(){
    sampleDoc.asset.id = firstDocId;
    const res = await request(this.server).put(`/scenes/${titleSlug}/scene.svx.json`)
    .set("Authorization", await bearer("bob"))
    .set("Content-Type", "application/si-dpo-3d.document+json")
    .send(sampleDoc)
    .expect(204);

    expect(res.headers).to.have.property("etag", `"${firstDocId}"`);
  });

  it("sets an ETag on a merge, naming the merged document", async function(){
    //This is what the client has to reload from, so it must be the same token a GET reports.
    let currentDoc = JSON.parse(sampleDocString);
    currentDoc.models[0].annotations = [{id: uid(), title:"Annotation"}];
    await vfs.writeDoc(JSON.stringify(currentDoc), {scene: scene_id, user_id: user.uid, name: "scene.svx.json", mime: "application/si-dpo-3d.document+json"});

    sampleDoc.asset.id = firstDocId;
    sampleDoc.metas[0].collection.titles["FR"] = "Titre 1";
    const res = await request(this.server).put(`/scenes/${titleSlug}/scene.svx.json`)
    .set("Authorization", await bearer("bob"))
    .set("Content-Type", "application/si-dpo-3d.document+json")
    .send(sampleDoc)
    .expect(205);

    const get = await request(this.server).get(`/scenes/${titleSlug}/scene.svx.json`)
    .set("Authorization", await bearer("bob"))
    .expect(200);

    expect(res.headers.etag, "PUT and GET must agree").to.equal(get.headers.etag);
    expect(JSON.parse(get.text).asset, "the revision is only in the ETag").not.to.have.property("id");
  });

  describe("If-Match", function(){
    /** Write a change somebody else made since `firstDocId` was read */
    async function concurrentChange(){
      let currentDoc = JSON.parse(sampleDocString);
      currentDoc.models[0].annotations = [{id: uid(), title:"Annotation"}];
      return (await vfs.writeDoc(JSON.stringify(currentDoc), {scene: scene_id, user_id: user.uid, name: "scene.svx.json", mime: "application/si-dpo-3d.document+json"})).id;
    }
    function put(this :Mocha.Context, ifMatch ?:string){
      const r = request(this.server).put(`/scenes/${titleSlug}/scene.svx.json`)
      .set("Content-Type", "application/si-dpo-3d.document+json");
      return (typeof ifMatch === "string")? r.set("If-Match", ifMatch): r;
    }

    this.afterEach(async function(){
      await config.set("enable_document_merge", true);
    });

    it("writes a save from the current document as is", async function(){
      sampleDoc.metas[0].collection.titles["FR"] = "Titre 1";
      const res = await put.call(this, `"${firstDocId}"`)
      .set("Authorization", await bearer("bob"))
      .send(sampleDoc)
      .expect(204);

      const {id, data} = await vfs.getDoc(scene_id);
      expect(res.headers).to.have.property("etag", `"${id}"`);
      expect(JSON.parse(data)).to.deep.equal(sampleDoc);
    });

    it("merges a save from an older document", async function(){
      await concurrentChange();
      sampleDoc.metas[0].collection.titles["FR"] = "Titre 1";
      const res = await put.call(this, `"${firstDocId}"`)
      .set("Authorization", await bearer("bob"))
      .send(sampleDoc)
      .expect(205);

      const {id, data} = await vfs.getDoc(scene_id);
      expect(res.headers).to.have.property("etag", `"${id}"`);
      const doc = JSON.parse(data);
      expect(doc.models[0].annotations, "their change").to.have.length(1);
      expect(doc.metas[0].collection.titles["FR"], "our change").to.equal("Titre 1");
    });

    it("counts, on a merge, what it replaced", async function(){
      const theirs = JSON.parse(sampleDocString);
      theirs.metas[0].collection.titles["FR"] = "Leur titre";
      theirs.nodes[1].name = "Their name";
      await vfs.writeDoc(JSON.stringify(theirs), {scene: scene_id, user_id: user.uid, name: "scene.svx.json", mime: "application/si-dpo-3d.document+json"});

      sampleDoc.metas[0].collection.titles["FR"] = "Notre titre";
      sampleDoc.nodes[2].name = "Our name";
      const res = await put.call(this, `"${firstDocId}"`)
      .set("Authorization", await bearer("bob"))
      .send(sampleDoc)
      .expect(205);

      expect(res.headers, "the title: both changed it").to.have.property("merge-conflicts", "1");
      const doc = JSON.parse((await vfs.getDoc(scene_id)).data);
      expect(doc.metas[0].collection.titles["FR"], "ours replaced theirs").to.equal("Notre titre");
      expect(doc.nodes[1].name, "theirs").to.equal("Their name");
      expect(doc.nodes[2].name, "ours").to.equal("Our name");
    });

    it("counts no conflict when a merge's changes don't overlap", async function(){
      await concurrentChange();
      sampleDoc.metas[0].collection.titles["FR"] = "Titre 1";
      const res = await put.call(this, `"${firstDocId}"`)
      .set("Authorization", await bearer("bob"))
      .send(sampleDoc)
      .expect(205);
      expect(res.headers).to.have.property("merge-conflicts", "0");
    });

    it("refuses a save from an older document when merges are disabled", async function(){
      await config.set("enable_document_merge", false);
      const currentId = await concurrentChange();
      sampleDoc.metas[0].collection.titles["FR"] = "Titre 1";
      const res = await put.call(this, `"${firstDocId}"`)
      .set("Authorization", await bearer("bob"))
      .send(sampleDoc)
      .expect(412);

      expect(res.headers, "names what the client would have had to start from").to.have.property("etag", `"${currentId}"`);
      const {id} = await vfs.getDoc(scene_id);
      expect(id, "nothing written").to.equal(currentId);
    });

    it("writes a save from the current document when merges are disabled", async function(){
      await config.set("enable_document_merge", false);
      const currentId = await concurrentChange();
      await put.call(this, `"${firstDocId}", "${currentId}"`)
      .set("Authorization", await bearer("bob"))
      .send(sampleDoc)
      .expect(204);
      expect((await vfs.getDoc(scene_id)).generation).to.equal(3);
    });

    it("refuses a tag that never named this document", async function(){
      const otherScene = await vfs.createScene(titleSlug+"_other", user.uid);
      const foreignId = (await vfs.writeDoc(sampleDocString, {scene: otherScene, user_id: user.uid, name: "scene.svx.json", mime: "application/si-dpo-3d.document+json"})).id;
      const fileId = (await vfs.writeDoc("<p>Hello</p>", {scene: scene_id, user_id: user.uid, name: "articles/hello.html", mime: "text/html"})).id;

      for(const tag of [`"${foreignId}"`, `"${fileId}"`, `"999999999"`, `W/"${firstDocId}"`, `"nonesuch"`]){
        const res = await put.call(this, tag)
        .set("Authorization", await bearer("bob"))
        .send(sampleDoc)
        .expect(412);
        expect(res.headers, tag).to.have.property("etag", `"${firstDocId}"`);
      }
      expect((await vfs.getDoc(scene_id)).id, "nothing written").to.equal(firstDocId);
    });

    it("writes anything on If-Match: *", async function(){
      await concurrentChange();
      await put.call(this, "*")
      .set("Authorization", await bearer("bob"))
      .send(sampleDoc)
      .expect(204);
      expect(JSON.parse((await vfs.getDoc(scene_id)).data)).to.deep.equal(sampleDoc);
    });

    it("takes precedence over a legacy asset.id", async function(){
      await config.set("enable_document_merge", false);
      await concurrentChange();
      sampleDoc.asset.id = firstDocId;
      await put.call(this, `"${firstDocId}"`)
      .set("Authorization", await bearer("bob"))
      .send(sampleDoc)
      .expect(412);
    });

    it("still overwrites on a legacy asset.id when merges are disabled", async function(){
      //Clients that predate If-Match only ever used asset.id to merge
      await config.set("enable_document_merge", false);
      await concurrentChange();
      sampleDoc.asset.id = firstDocId;
      await put.call(this)
      .set("Authorization", await bearer("bob"))
      .send(sampleDoc)
      .expect(204);
      delete sampleDoc.asset.id;
      expect(JSON.parse((await vfs.getDoc(scene_id)).data)).to.deep.equal(sampleDoc);
    });
  });

  describe("a document saved before nodes had ids", function(){
    let legacyId :number;
    this.beforeEach(async function(){
      const doc = JSON.parse(sampleDocString);
      for(const node of doc.nodes) delete node.id;
      legacyId = (await vfs.writeDoc(JSON.stringify(doc), {scene: scene_id, user_id: user.uid, name: "scene.svx.json", mime: "application/si-dpo-3d.document+json"})).id;
    });
    /** The document as Story loads it: Voyager makes up an id for a node that has none, and saves it with it */
    async function load(ctx :Mocha.Context){
      const doc = JSON.parse((await request(ctx.server).get(`/scenes/${titleSlug}/scene.svx.json`)
      .set("Authorization", await bearer("bob"))
      .expect(200)).text);
      for(const node of doc.nodes) node.id ??= uid();
      return doc;
    }
    async function save(ctx :Mocha.Context, doc :any){
      return await request(ctx.server).put(`/scenes/${titleSlug}/scene.svx.json`)
      .set("Content-Type", "application/si-dpo-3d.document+json")
      .set("Authorization", await bearer("bob"))
      .set("If-Match", `"${legacyId}"`)
      .send(doc);
    }

    it("merges two people's first saves without doubling its nodes", async function(){
      const [first, second] = [await load(this), await load(this)];
      first.metas[0].collection.titles["FR"] = "Titre 1";
      second.models[0].annotations = [{id: uid(), title: "Annotation"}];

      expect((await save(this, first)).status).to.equal(204);
      expect((await save(this, second)).status).to.equal(205);

      const doc = JSON.parse((await vfs.getDoc(scene_id)).data);
      expect(doc.nodes, "the same nodes").to.have.length(sampleDoc.nodes.length);
      expect(doc.models, "the same models").to.have.length(sampleDoc.models.length);
      expect(doc.nodes.map((n :any)=>n.id), "saved with the ids they were served with").to.deep.equal(first.nodes.map((n :any)=>n.id));
      expect(doc.metas[0].collection.titles["FR"], "the first change").to.equal("Titre 1");
      expect(doc.models[0].annotations, "the second change").to.have.length(1);
    });

    //As before nodes had ids: saved and merged by index
    it("merges a save without node ids, from a client that doesn't keep them", async function(){
      const first = await load(this);
      first.metas[0].collection.titles["FR"] = "Titre 1";
      expect((await save(this, first)).status).to.equal(204);

      const second = JSON.parse(sampleDocString);
      for(const node of second.nodes) delete node.id;
      second.models[0].annotations = [{id: uid(), title: "Annotation"}];
      expect((await save(this, second)).status).to.equal(205);

      const doc = JSON.parse((await vfs.getDoc(scene_id)).data);
      expect(doc.nodes).to.have.length(sampleDoc.nodes.length);
      expect(doc.models).to.have.length(sampleDoc.models.length);
      expect(doc.models[0].annotations).to.have.length(1);
    });

    it("is a no-op to save it as it was served", async function(){
      const res = await save(this, await load(this));
      expect(res.status).to.equal(204);
      expect(res.headers).to.have.property("etag", `"${legacyId}"`);
    });
  });

  it.skip("can't reference a foreign document to diff against", async function(){
    expect.fail("Unimplemented");
  });

});
