import { expect, test } from '../fixtures.js';

//Authenticated as admin
test.use({ storageState: 'playwright/.auth/admin.json', cimode: true });

//Ensure mode is "serial" otherwise we'd have race conditions
test.describe.configure({ mode: 'serial' });

test("can change a config option", async ({page, request})=>{
  //We expect whatever value at the start, that may or may not be an empty string
  //so we should be resilient to isolation errors
  await page.goto("/ui/admin/");
  const brand_row = page.locator(".conf-line").filter({has: page.locator("#conf-brand")});
  await expect(brand_row).toBeVisible();
  await brand_row.locator("[data-action='edit']").click();
  const save_btn = brand_row.getByRole("button", {name: "labels.save"})
  await expect(save_btn).toBeVisible();
  await brand_row.getByRole("textbox").fill("Hello World");
  await save_btn.click();
  await expect(save_btn).not.toBeVisible();
  await expect(page).toHaveTitle("Administration — Hello World — eCorpus");
  const res = await request.get("/admin/config");
  const config = await res.json();
  expect(config).toHaveProperty("brand", {
    value: "Hello World",
    locked: false,
    type: "text",
    defaultValue: "",
  })
});

test("can reset a config option", async ({page, request})=>{
  await page.goto("/ui/admin/");
  const brand_row = page.locator(".conf-line").filter({has: page.locator("#conf-brand")});
  await brand_row.locator("[data-action='edit']").click();
  await brand_row.getByRole("textbox").fill("Hello World");
  await brand_row.getByRole("button", {name: "labels.restore"}).click()
  const save_btn = brand_row.getByRole("button", {name: "labels.save"});
  await save_btn.click();
  await expect(save_btn).not.toBeVisible();

  await expect(page).toHaveTitle("Administration — eCorpus");
  await expect(brand_row.getByRole("textbox")).toHaveValue("");
  const res = await request.get("/admin/config");
  const config = await res.json();
  expect(config).toHaveProperty("brand", {
    value: "",
    locked: false,
    type: "text",
    defaultValue: "",
  });
});

test("can toggle checkboxes", async ({page, request})=>{
  let res = await request.get("/admin/config");
  let {experimental: experimental_initial} = await res.json();

  expect(experimental_initial).toHaveProperty("value");
  expect(typeof experimental_initial.value).toEqual("boolean")

  await page.goto("/ui/admin/");

  try{
    const row = page.locator(".conf-line").filter({has: page.locator("#conf-experimental")});
    await row.locator("[data-action='edit']").click();
    await row.getByRole("checkbox").click();
    const save_btn = row.getByRole("button", {name: "labels.save"});
    await save_btn.click();
    await expect(save_btn).not.toBeVisible();


    res = await request.get("/admin/config");
    const config = await res.json();
    expect(config).toHaveProperty("experimental", {
      value: !experimental_initial.value,
      locked: false,
      type: "checkbox",
      defaultValue: experimental_initial.defaultValue,
    });
  }finally{
    //Other settings follow it, like enable_document_merge: the rest of the suite runs as it started
    await expect(await request.patch("/admin/config", {data: {experimental: experimental_initial.value}})).toBeOK();
  }
});