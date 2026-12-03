import path from "node:path";
import fs from "node:fs/promises";
import { randomUUID } from "node:crypto";

import { test, expect } from '../fixtures.js';
import type { Page, Response } from "@playwright/test";

const fixtures = path.resolve(import.meta.dirname, "../__test_fixtures");

test.use({ storageState: 'playwright/.auth/user.json' });

async function createAnnotation(page :Page){
  await page.getByRole("button", {name: "Annotations", exact: true}).click();
  await page.locator('sv-node-tree').getByText('Cube', { exact: true }).click();
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  const vp = page.viewportSize();
  await page.mouse.click(vp!.width/1.75, vp!.height/1.75);
  await expect(page.getByLabel('annotation', { exact: true })).toBeVisible();
}

/** Click Save, and return the response to the document's PUT */
async function save(page :Page, name :string) :Promise<Response>{
  const put = page.waitForResponse(resp =>
    resp.url().endsWith(`/scenes/${name}/scene.svx.json`) && resp.request().method() === "PUT"
  );
  await page.locator("sv-task-bar").getByRole('button', { name: 'Save' }).click();
  return await put;
}

// Two people edit the same scene in Story. The second save started from a document that
// is no longer current: the server merges it (205) if merges are enabled, or refuses it (412).
// Either way, Story says so and lets the user choose before anything else happens.
test("a save over somebody else's lets the user choose what happens", async ({browser, request, adminPage})=>{
  //Two Story loads, three saves and a reload: about 15s alone, and more than the default 30s
  //under a loaded CI worker. edition.spec.ts spreads as much over several tests.
  test.setTimeout(60000);
  const config = await (await adminPage.request.get("/admin/config")).json();
  const merge :boolean = config.enable_document_merge.value;

  const name = randomUUID();
  let res = await request.post(`/scenes/${encodeURIComponent(name)}`, {
    data: await fs.readFile(path.join(fixtures, "cube.glb")),
    headers: {"Content-Type": "model/gltf-binary"}
  });
  await expect(res).toBeOK();

  const context = await browser.newContext({ storageState: 'playwright/.auth/user.json' });
  const [first, second] = [await context.newPage(), await context.newPage()];
  for(const page of [first, second]){
    await page.goto(`/ui/scenes/${name}/edit`);
    await expect(page.locator('sv-node-tree').getByText('Cube', { exact: true })).toBeVisible();
  }

  await createAnnotation(first);
  expect((await save(first, name)).status()).toBe(204);
  await expect(first.getByText(/Scene saved to/)).toBeVisible();

  await createAnnotation(second);
  const put = await save(second, name);
  expect(put.request().headers()["if-match"], "the save names the document it started from").toMatch(/^"\d+"$/);

  if(merge){
    expect(put.status()).toBe(205);
    await expect(second.getByText(/Load the merged version now\?/)).toBeVisible();
    await second.getByRole("button", { name: "Yes", exact: true }).click();
    await expect(second.getByText(/Loaded the merged version/)).toBeVisible();

    const doc = await (await request.get(`/scenes/${encodeURIComponent(name)}/scene.svx.json`)).json();
    expect(doc.models[0].annotations, "both annotations").toHaveLength(2);

    //The reloaded scene is the merged one: saving it again changes nothing, and starts from the merge.
    const again = await save(second, name);
    expect(again.request().headers()["if-match"], "starts from the merged document").toBe(put.headers()["etag"]);
    expect(again.status()).toBe(204);
    const after = await (await request.get(`/scenes/${encodeURIComponent(name)}/scene.svx.json`)).json();
    expect(after.models[0].annotations.map((a :any)=>a.id).sort()).toEqual(doc.models[0].annotations.map((a :any)=>a.id).sort());
  }else{
    expect(put.status()).toBe(412);
    await expect(second.getByText(/Save your version over theirs\?/)).toBeVisible();
    const overwrite = second.waitForResponse(resp =>
      resp.url().endsWith(`/scenes/${name}/scene.svx.json`) && resp.request().method() === "PUT"
    );
    await second.getByRole("button", { name: "Yes", exact: true }).click();
    const forced = await overwrite;
    expect(forced.request().headers()).not.toHaveProperty("if-match");
    expect(forced.status()).toBe(204);
    await expect(second.getByText(/Scene saved to/)).toBeVisible();

    const doc = await (await request.get(`/scenes/${encodeURIComponent(name)}/scene.svx.json`)).json();
    expect(doc.models[0].annotations, "only the overwriting save's annotation").toHaveLength(1);
  }

  for(const page of [first, second]) await page.close({runBeforeUnload: false});
  await context.close();
});
