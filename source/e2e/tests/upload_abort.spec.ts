import path from "node:path";
import type { Page } from "@playwright/test";

import { test, expect } from '../fixtures.js';

const fixtures = path.resolve(import.meta.dirname, "../__test_fixtures");

test.use({ storageState: 'playwright/.auth/user.json', cimode: true });

/**
 * Starts an upload whose data never makes it to the server: its task keeps waiting for it.
 * @returns the id of its task
 */
async function startStalledUpload(page: Page): Promise<number> {
  await page.route("**/uploads/*/files/**", () => { /* Held */ });
  await page.goto("/ui/upload");
  const created = page.waitForResponse(res => res.request().method() === "POST" && new URL(res.url()).pathname === "/uploads");
  const sending = page.waitForRequest(req => req.method() === "PUT");
  await page.locator('input[type="file"]').setInputFiles(path.join(fixtures, "cube.glb"));
  const { task_id } = await (await created).json();
  await sending;
  expect((await (await page.request.get(`/tasks/${task_id}`)).json()).task).toHaveProperty("status", "initializing");
  return task_id;
}

test("deletes the task of an aborted upload", async ({ page }) => {
  const task_id = await startStalledUpload(page);
  const deletes: string[] = [];
  page.on("request", req => { if (req.method() === "DELETE") deletes.push(req.url()) });

  const deleted = page.waitForResponse(res => res.request().method() === "DELETE");
  await page.getByTitle("abort upload").click();
  expect((await deleted).status()).toBe(204);
  expect((await page.request.get(`/tasks/${task_id}`)).status()).toBe(404);

  //Removing it from the list doesn't try to delete it again
  await page.getByTitle("abort upload").click();
  await expect(page.locator(".upload-line")).toHaveCount(0);
  expect(deletes).toHaveLength(1);
});

test("deletes the task of an upload whose page is left", async ({ page }) => {
  const task_id = await startStalledUpload(page);
  await page.goto("/ui/");
  await expect.poll(async () => (await page.request.get(`/tasks/${task_id}`)).status()).toBe(404);
});
