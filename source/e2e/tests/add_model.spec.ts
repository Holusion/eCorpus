import path from "node:path";

import { test, expect } from '../fixtures.js';

const fixtures = path.resolve(import.meta.dirname, "../__test_fixtures");

const meters_index = "2";

//Authenticated as user
test.use({ storageState: 'playwright/.auth/user.json', locale: "en" });
test.setTimeout(90_000);

test("uses expected units", async ({userPage, createScene})=>{
  //Voyager tends to default to "cm" for scene and model units.
  // we don't want that
  // https://github.com/Smithsonian/dpo-voyager/discussions/463
  let name = await createScene();
  await userPage.goto(`/ui/scenes/${encodeURIComponent(name)}/edit`);

  let nodeTree = userPage.locator('sv-node-tree');
  let globalUnit = userPage.locator('sv-pose-task-view sv-property-options').filter({ hasText: 'Global Units' }).getByRole('combobox');
  let itemUnit = userPage.locator('sv-pose-task-view sv-property-options').filter({ hasText: 'Item Units' }).getByRole('combobox');

  //Select the cube, then pose it: Pose starts from the Settings header of a model
  await nodeTree.getByText('Cube', { exact: true }).click();
  await userPage.locator("sv-settings-panel").getByRole("button", {name: "Pose"}).click();
  await expect(globalUnit).toHaveValue(meters_index);
  await expect(itemUnit).toHaveValue(meters_index);

  // Drag&drop a second cube.glb into the viewport. simple-dropzone's drop
  // handler walks dataTransfer.items via webkitGetAsEntry(), which returns
  // null for synthesized DataTransfer objects — so we drive the hidden
  // <input id="fileInput"> that the same dropzone listens on for change.
  await userPage.locator("sv-explorer-panel #fileInput").setInputFiles(path.join(fixtures, "cube.glb"));
  const importMenu = userPage.getByRole("dialog", { name: "Import File" });
  await expect(importMenu).toBeVisible();
  //Thumb and High are chosen by default
  await importMenu.getByRole("tab", { name: "New model", exact: true }).click();
  await importMenu.getByRole("textbox", { name: "Name" }).fill("Cube2");
  await importMenu.getByRole('button', { name: 'Import Model' }).click();

  await expect(importMenu).not.toBeVisible();
  //Voyager selects the new model once it's loaded: wait for it, or it could take the selection back
  //Loading it can take a while on a busy CI runner
  await expect(userPage.locator("sv-settings-panel .sv-settings-title")).toContainText("Cube2", { timeout: 15_000 });

  //Ensure we clear the selection
  await nodeTree.getByText('Environment').click();
  await expect(globalUnit).not.toBeVisible();

  //Select the new model and wait for the selection to take effect

  await nodeTree.getByText('Cube2', { exact: true }).click();

  //Check that our units are right
  await expect(globalUnit).toHaveValue(meters_index);
  await expect(itemUnit).toHaveValue(meters_index);
});