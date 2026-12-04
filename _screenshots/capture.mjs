// Captures the doc site's screenshots as lossless PNG masters.
//
//   node capture.mjs [name-filter-regex] [--lang fr|en]
//
// Each shot (see shots.mjs) is taken in French (Name.png) and English (Name_en.png),
// or once for both when it shows no text. Masters go to $MASTERS_DIR (default out/masters):
// encode them with encode.mjs.
import fs from "node:fs";
import path from "node:path";
import { launch, newContext, MASTERS, LANGS, VIEWPORT } from "./lib.mjs";
import shots from "./shots.mjs";

const args = process.argv.slice(2);
const langArg = args.includes("--lang") ? args[args.indexOf("--lang") + 1] : null;
const filter = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--lang");
const re = filter ? new RegExp(filter) : null;

fs.mkdirSync(MASTERS, { recursive: true });
const browser = await launch();
const contexts = {};
async function context(lang, as) {
  const key = `${lang}:${as ?? "default"}`;
  if (!contexts[key]) {
    contexts[key] = as === "anonymous" ? await newContext(browser, lang, { anonymous: true })
      : as ? await newContext(browser, lang, { user: as.user, password: as.password })
      : await newContext(browser, lang);
  }
  return contexts[key];
}

let failed = 0;
for (const shot of shots) {
  if (re && !re.test(shot.name)) continue;
  if (shot.prep) {
    // Staging without a screenshot: creates data the following shots show
    const page = await (await context(shot.lang ?? "fr", shot.as)).newPage();
    try { await shot.run(page, { lang: shot.lang ?? "fr", t: (fr, en) => fr }); console.log("·", shot.name); }
    catch (e) { failed++; console.error("✗", shot.name, e.message.split("\n")[0]); }
    finally { await page.close(); }
    continue;
  }
  const langs = shot.shared ? ["fr"] : Object.keys(LANGS).filter(l => !langArg || l === langArg);
  for (const lang of langs) {
    const file = path.join(MASTERS, `${shot.name}${shot.shared ? "" : LANGS[lang].suffix}.png`);
    const ctx = await context(lang, shot.as);
    const page = await ctx.newPage();
    try {
      const clip = await shot.run(page, { lang, t: (fr, en) => lang === "fr" ? fr : en });
      await page.screenshot({ path: file, clip: clip ?? undefined, animations: "disabled", caret: "hide" });
      console.log("✓", path.basename(file), clip ? `${Math.round(clip.width)}×${Math.round(clip.height)}` : `${VIEWPORT.width}×${VIEWPORT.height}`);
    } catch (e) {
      failed++;
      console.error("✗", path.basename(file), e.message.split("\n")[0]);
      await page.screenshot({ path: file.replace(/\.png$/, ".failed.png") }).catch(() => {});
    } finally {
      await page.close();
    }
  }
}
await browser.close();
process.exit(failed ? 1 : 0);
