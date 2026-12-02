import path from "node:path";
import fs from "node:fs/promises";
import { randomUUID } from "node:crypto";

import { test, expect } from '../fixtures.js';
import type { APIRequestContext, Browser, Page, Response } from "@playwright/test";

const fixtures = path.resolve(import.meta.dirname, "../__test_fixtures");

test.use({ storageState: 'playwright/.auth/user.json' });

// Two people edit the same scene in Story: the second save started from a document that is no longer current.
// The server merges it (205) if merges are enabled, or refuses it (412). Each test sets which: it's the server's,
// so they run one at a time, and set it back.
//Two Story loads, three saves and a reload: about 15s alone, and more than the default 30s under a loaded CI worker
test.describe.configure({ mode: "serial", timeout: 60000 });

/** Enable or disable document merges for the test, then set them back as they were */
async function useMerges(admin :APIRequestContext, enabled :boolean){
  const {enable_document_merge: initial} = await (await admin.get("/admin/config")).json();
  test.skip(initial.locked, "enable_document_merge is set by the server's environment");
  await expect(await admin.patch("/admin/config", {data: {enable_document_merge: enabled}})).toBeOK();
  return async ()=>{
    await expect(await admin.patch("/admin/config", {data: {enable_document_merge: initial.value}})).toBeOK();
  };
}

/** A scene with a model, and optionally the article of `__test_fixtures/scene.svx.json` */
async function createScene(request :APIRequestContext, {article = false} = {}){
  const name = randomUUID();
  let res = await request.post(`/scenes/${encodeURIComponent(name)}`, {
    data: await fs.readFile(path.join(fixtures, "cube.glb")),
    headers: {"Content-Type": "model/gltf-binary"}
  });
  await expect(res).toBeOK();
  if(article){
    res = await request.put(`/scenes/${encodeURIComponent(name)}/articles/new-article-OKiTjtY6zrbJ-EN.html`, {
      data: await fs.readFile(path.join(fixtures, "new-article-OKiTjtY6zrbJ-EN.html")),
      headers: {"Content-Type": "text/html"}
    });
    await expect(res).toBeOK();
    res = await request.put(`/scenes/${encodeURIComponent(name)}/scene.svx.json`, {
      data: await fs.readFile(path.join(fixtures, "scene.svx.json")),
      headers: {"Content-Type": "application/json"}
    });
    await expect(res).toBeOK();
  }
  return name;
}

/** The same scene open in Story twice, by the same user */
async function openTwice(browser :Browser, name :string) :Promise<[Page, Page, ()=>Promise<void>]>{
  const context = await browser.newContext({ storageState: 'playwright/.auth/user.json' });
  const [first, second] = [await context.newPage(), await context.newPage()];
  for(const page of [first, second]){
    await page.goto(`/ui/scenes/${name}/edit`);
    await expect(page.locator('sv-node-tree').getByText('Cube', { exact: true })).toBeVisible();
  }
  return [first, second, async ()=>{
    for(const page of [first, second]) await page.close({runBeforeUnload: false});
    await context.close();
  }];
}

/** Create an annotation on the cube, where `at` is (a fraction of the view's size): each one at its own place */
async function createAnnotation(page :Page, at = 1/1.75){
  //Clicking the active task's button would end it
  const task = page.locator("sv-task-bar").getByRole("button", {name: "Annotations", exact: true});
  if(await task.getAttribute("selected") === null) await task.click();
  const annotations = page.getByLabel('annotation', { exact: true });
  const count = await annotations.count();
  await page.locator('sv-node-tree').getByText('Cube', { exact: true }).click();
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  const vp = page.viewportSize();
  await page.mouse.click(vp!.width * at, vp!.height * at);
  await expect(annotations).toHaveCount(count + 1);
}

/** The next PUT of `file` */
function nextPut(page :Page, file :string) :Promise<Response>{
  return page.waitForResponse(resp => resp.url().endsWith(file) && resp.request().method() === "PUT");
}

/** Click Save, and return the response to the document's PUT */
async function save(page :Page, name :string) :Promise<Response>{
  const put = nextPut(page, `/scenes/${name}/scene.svx.json`);
  await page.locator("sv-task-bar").getByRole('button', { name: 'Save' }).click();
  return await put;
}

async function annotationIds(request :APIRequestContext, name :string) :Promise<string[]>{
  const doc = await (await request.get(`/scenes/${encodeURIComponent(name)}/scene.svx.json`)).json();
  return (doc.models[0].annotations ?? []).map((a :any)=>a.id).sort();
}

test("a save over somebody else's is merged, and the merged version can be loaded", async ({browser, request, adminPage})=>{
  const restore = await useMerges(adminPage.request, true);
  const name = await createScene(request);
  const [first, second, close] = await openTwice(browser, name);
  try{
    await createAnnotation(first);
    expect((await save(first, name)).status()).toBe(204);
    await expect(first.getByText(/Scene saved to/)).toBeVisible();

    await createAnnotation(second);
    const put = await save(second, name);
    expect(put.request().headers()["if-match"], "the save names the document it started from").toMatch(/^"\d+"$/);
    expect(put.status()).toBe(205);
    await expect(second.getByText(/Load the merged version now\?/)).toBeVisible();
    await second.getByRole("button", { name: "Yes", exact: true }).click();
    await expect(second.getByText(/Loaded the merged version/)).toBeVisible();

    const merged = await annotationIds(request, name);
    expect(merged, "both annotations").toHaveLength(2);

    //The reloaded scene is the merged one: saving it again changes nothing, and starts from the merge.
    const again = await save(second, name);
    expect(again.request().headers()["if-match"], "starts from the merged document").toBe(put.headers()["etag"]);
    expect(again.status()).toBe(204);
    expect(await annotationIds(request, name)).toEqual(merged);
  }finally{
    await close();
    await restore();
  }
});

test("declining the merged version keeps the user's, which is merged again on its next save", async ({browser, request, adminPage})=>{
  const restore = await useMerges(adminPage.request, true);
  const name = await createScene(request);
  const [first, second, close] = await openTwice(browser, name);
  try{
    await createAnnotation(first);
    expect((await save(first, name)).status()).toBe(204);

    await createAnnotation(second);
    const put = await save(second, name);
    expect(put.status()).toBe(205);
    await second.getByRole("button", { name: "No", exact: true }).click();
    await expect(second.getByText(/Kept your version/)).toBeVisible();
    const merged = await annotationIds(request, name);
    expect(merged).toHaveLength(2);

    //Still the version it started from: what it has on screen isn't the merged one
    await createAnnotation(second, 1/1.6);
    const again = await save(second, name);
    expect(again.request().headers()["if-match"], "still starts from the document it loaded").toBe(put.request().headers()["if-match"]);
    expect(again.status()).toBe(205);
    const after = await annotationIds(request, name);
    expect(after, "the first person's annotation is still there, the second's isn't doubled").toHaveLength(3);
    expect(after).toEqual(expect.arrayContaining(merged));
  }finally{
    await close();
    await restore();
  }
});

test("a merged save tells how many of somebody else's changes it replaced", async ({browser, request, adminPage})=>{
  const restore = await useMerges(adminPage.request, true);
  const name = await createScene(request);
  const [first, second, close] = await openTwice(browser, name);
  /** Retitle the scene in the Collection task */
  async function retitle(page :Page, title :string){
    await page.locator("sv-task-bar").getByRole("button", {name: "Collection", exact: true}).click();
    const input = page.locator('ff-line-edit[name="title"] input');
    await input.fill(title);
    await input.press("Enter");
  }
  try{
    await retitle(first, "Their title");
    expect((await save(first, name)).status()).toBe(204);

    await retitle(second, "Our title");
    const put = await save(second, name);
    expect(put.status()).toBe(205);
    //The title, and whatever else both saved differently: the lights follow the camera, which may have moved
    const replaced = parseInt(put.headers()["merge-conflicts"], 10);
    expect(replaced).toBeGreaterThanOrEqual(1);
    await expect(second.getByText(`${replaced} of your changes replaced theirs`)).toBeVisible();
    await second.getByRole("button", { name: "No", exact: true }).click();
  }finally{
    await close();
    await restore();
  }
});

test("a save over somebody else's is refused, and can be forced", async ({browser, request, adminPage})=>{
  const restore = await useMerges(adminPage.request, false);
  const name = await createScene(request);
  const [first, second, close] = await openTwice(browser, name);
  try{
    await createAnnotation(first);
    expect((await save(first, name)).status()).toBe(204);

    await createAnnotation(second);
    const put = await save(second, name);
    expect(put.status()).toBe(412);
    await expect(second.getByText(/Save your version over theirs\?/)).toBeVisible();
    const overwrite = nextPut(second, `/scenes/${name}/scene.svx.json`);
    await second.getByRole("button", { name: "Yes", exact: true }).click();
    const forced = await overwrite;
    expect(forced.request().headers()).not.toHaveProperty("if-match");
    expect(forced.status()).toBe(204);
    await expect(second.getByText(/Scene saved to/)).toBeVisible();

    expect(await annotationIds(request, name), "only the overwriting save's annotation").toHaveLength(1);
  }finally{
    await close();
    await restore();
  }
});

test("an article saved over somebody else's is refused, and can be forced", async ({browser, request})=>{
  const name = await createScene(request, {article: true});
  const article = `/scenes/${name}/articles/new-article-OKiTjtY6zrbJ-EN.html`;
  const [first, second, close] = await openTwice(browser, name);
  /** Open the article in the editor, as it is now */
  async function open(page :Page){
    await page.locator("sv-task-bar").getByRole("button", {name: "Articles", exact: true}).click();
    //Its title, in the default language and in the active one
    await page.locator("sv-article-list").getByText("First article").first().dblclick();
    const body = page.locator('sv-article-editor').getByRole('application').locator("iframe").contentFrame().locator("body");
    await expect(body).not.toBeEmpty();
    return body;
  }
  /** Write `text` at the end of the article open in the editor, and save it */
  async function edit(page :Page, text :string) :Promise<Response>{
    const body = page.locator('sv-article-editor').getByRole('application').locator("iframe").contentFrame().locator("body");
    await body.click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.type(text);
    const put = nextPut(page, article);
    await page.locator('sv-article-editor').getByRole("button", {name: "Save", exact: true}).click();
    return await put;
  }
  try{
    //Both read it before either saves it
    await open(first);
    await open(second);
    expect((await edit(first, "First edit")).status(), "a new version of the article").toBe(200);
    const refused = await edit(second, "Second edit");
    expect(refused.status()).toBe(412);
    await expect(second.getByText(/Save your version over theirs\?/)).toBeVisible();
    const overwrite = nextPut(second, article);
    await second.getByRole("button", { name: "Yes", exact: true }).click();
    const forced = await overwrite;
    expect(forced.request().headers()).not.toHaveProperty("if-match");
    expect(forced.ok()).toBe(true);

    const text = await (await request.get(article)).text();
    expect(text).toContain("Second edit");
    expect(text, "the version saved over").not.toContain("First edit");
  }finally{
    await close();
  }
});
