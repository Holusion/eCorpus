// Page helpers shared by the shots.
import { VIEWPORT } from "./lib.mjs";

/** Waits until no new resource has loaded for `quiet` ms (models, textures, thumbnails). */
export async function settle(page, { quiet = 1500, timeout = 60000 } = {}) {
  const start = Date.now();
  let last = -1, since = Date.now();
  while (Date.now() - start < timeout) {
    const n = await page.evaluate(() => performance.getEntriesByType("resource").length);
    if (n !== last) { last = n; since = Date.now(); }
    else if (Date.now() - since >= quiet) break;
    await page.waitForTimeout(250);
  }
  // fonts and images in the DOM
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].filter(i => !i.complete).map(i => new Promise(r => { i.onload = i.onerror = r; })));
  });
}

/** Opens a server-rendered page in the context's language */
export async function ui(page, route, lang) {
  const u = new URL(route, "http://x");
  u.searchParams.set("lang", lang);
  await page.goto(u.pathname + u.search + u.hash);
  await settle(page, { quiet: 800 });
}

/** Scene URL segment */
export const enc = encodeURIComponent;

/**
 * Opens Voyager (Story with `edit`, else the Explorer), with the "drag to rotate" hint off,
 * waits for the models at full quality and closes the intro dialog.
 */
export async function voyager(page, scene, lang, { edit = true, keepIntro = false, extra = "" } = {}) {
  await page.goto(`/ui/scenes/${enc(scene)}/${edit ? "edit" : "view"}?prompt=false&lang=${lang}${extra}`);
  await page.waitForLoadState("load");
  await settle(page, { quiet: 2500, timeout: 120000 });
  if (!keepIntro) await closeIntro(page);
  await page.waitForTimeout(800);
}

export async function closeIntro(page) {
  // The intro dialog (title, description, "Show help") opens over a blurred view
  for (let i = 0; i < 3; i++) {
    const open = await page.locator(".sv-help-blur, .sv-blur").count();
    if (!open) return;
    await page.keyboard.press("Escape");
    await page.waitForTimeout(700);
  }
}

/** Clicks a Story task bar button by its label */
export async function task(page, label) {
  await page.locator("sv-task-bar ff-button", { hasText: label }).first().click();
  await page.waitForTimeout(800);
}

/** Selects a node of Story's Navigator tree by its name */
export async function node(page, name) {
  await page.getByText(name, { exact: true }).first().click();
  await page.waitForTimeout(600);
}

/**
 * Clip rectangle around one or several elements, with a margin, kept inside the viewport.
 * Used for crops of a panel, a dialog or a button.
 */
export async function around(page, locators, margin = 12) {
  const boxes = [];
  for (const l of [].concat(locators)) {
    const loc = typeof l === "string" ? page.locator(l).first() : l;
    const b = await loc.boundingBox();
    if (!b) throw new Error(`no box for ${l}`);
    boxes.push(b);
  }
  let x0 = Math.min(...boxes.map(b => b.x)) - margin, y0 = Math.min(...boxes.map(b => b.y)) - margin;
  let x1 = Math.max(...boxes.map(b => b.x + b.width)) + margin, y1 = Math.max(...boxes.map(b => b.y + b.height)) + margin;
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0));
  x1 = Math.min(VIEWPORT.width, Math.ceil(x1)); y1 = Math.min(VIEWPORT.height, Math.ceil(y1));
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/** A fixed rectangle in CSS px */
export const rect = (x, y, width, height) => ({ x, y, width, height });
