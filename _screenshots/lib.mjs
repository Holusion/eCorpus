// Shared helpers for the capture scripts: configuration, API session, browser contexts.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

export const BASE_URL = process.env.ECORPUS_URL ?? "http://localhost:8100";
export const USER = process.env.ECORPUS_USER ?? "alice";
export const PASSWORD = process.env.ECORPUS_PASSWORD
  ?? (process.env.ECORPUS_PASSWORD_FILE ? fs.readFileSync(process.env.ECORPUS_PASSWORD_FILE, "utf8").trim() : undefined);
/** Where the lossless PNG masters go. Never commit them. */
export const MASTERS = process.env.MASTERS_DIR ?? path.resolve(import.meta.dirname, "out/masters");

/** The one viewport of every shot: 1440×900 CSS px at ×1.5 → 2160×1350 PNG. */
export const VIEWPORT = { width: 1440, height: 900 };
export const SCALE = 1.5;

export const LANGS = {
  fr: { locale: "fr-FR", suffix: "" },
  en: { locale: "en-US", suffix: "_en" },
};

export async function login() {
  if (!PASSWORD) throw new Error("Set ECORPUS_PASSWORD or ECORPUS_PASSWORD_FILE");
  const r = await fetch(new URL("/auth/login", BASE_URL), {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify({ username: USER, password: PASSWORD }),
  });
  if (!r.ok) throw new Error(`login failed: ${r.status} ${await r.text()}`);
  const cookie = r.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
  return { cookie };
}

export async function api(session, method, route, body, { ok = [200, 201, 204] } = {}) {
  const r = await fetch(new URL(route, BASE_URL), {
    method,
    headers: {
      "Cookie": session.cookie,
      "Accept": "application/json",
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!ok.includes(r.status)) throw new Error(`${method} ${route}: ${r.status} ${await r.text()}`);
  return r;
}

export async function launch() {
  // A real GPU: SwiftShader is far too slow for the 8K textures
  return chromium.launch({ args: ["--ignore-gpu-blocklist", "--enable-gpu", "--use-angle=gl"] });
}

/**
 * One browser context per language: the server follows `?lang` (kept on the session),
 * the Lit components and Voyager follow the browser's locale.
 */
export async function newContext(browser, lang, { user = USER, password = PASSWORD, anonymous = false } = {}) {
  const ctx = await browser.newContext({
    baseURL: BASE_URL,
    viewport: VIEWPORT,
    deviceScaleFactor: SCALE,
    locale: LANGS[lang].locale,
    colorScheme: "dark",
    timezoneId: "Europe/Paris",
  });
  if (!anonymous) {
    const r = await ctx.request.post("/auth/login", { data: { username: user, password } });
    if (!r.ok()) throw new Error(`login as ${user} failed: ${r.status()}`);
  }
  // Sets the session's language once
  const page = await ctx.newPage();
  await page.goto(`/ui/?lang=${lang}`);
  await page.close();
  return ctx;
}

/** Adds `lang` (and `prompt=false` for Voyager) to a URL */
export function withLang(url, lang) {
  const u = new URL(url, BASE_URL);
  u.searchParams.set("lang", lang);
  return u.pathname + u.search;
}
