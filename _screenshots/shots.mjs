// The doc site's screenshots: one entry per image, named as in assets/img/doc.
//
// run(page, { lang, t }) stages the page and returns a clip rectangle (CSS px), or nothing for the
// full 1440×900 viewport. t(fr, en) picks a label in the shot's language.
// `shared: true` marks a shot with no visible text, captured once for both languages.
// `as` logs in as another user ({ user, password }) or "anonymous".
// `prep: true` entries stage data and take no screenshot. Order matters: shots run top to bottom.
import path from "node:path";
import { ui, voyager, task, node, around, span, rect, settle, enc, closeIntro, blur, growTaskPanel } from "./helpers.mjs";

const MODELS = process.env.MODELS_DIR ?? path.resolve(import.meta.dirname, "out/models");
const model = name => path.join(MODELS, name);

/** The scene the scene-creation tutorial creates and follows. Its model comes from a public Inrap scene. */
const NEW = "Sifflet_oiseau";
const NEW_FILE = "Sifflet_oiseau.glb";
const NEW_NODE = "Sifflet";
const NEW_META = {
  titles: { FR: "Sifflet en forme d'oiseau", EN: "Bird-shaped whistle" },
  intros: { FR: "Modèle 3D : Inrap.", EN: "3D model: Inrap." },
};

async function api(page, method, route, data, headers = {}) {
  const r = await page.request.fetch(route, { method, data, headers });
  return r;
}

/** Marks the user's notifications as read: no unread badge, no "created scenes" list */
async function markAllRead(page) {
  const me = await (await api(page, "GET", "/auth/login", undefined, { Accept: "application/json" })).json();
  const r = await api(page, "GET", `/users/${me.uid}/activity`, undefined, { Accept: "application/json" });
  const ids = (await r.json()).notifications.filter(n => !n.read).map(n => n.notification_id);
  if (ids.length) await api(page, "POST", `/users/${me.uid}/activity/read`, { ids }, { "Content-Type": "application/json" });
}

/** Upload page with a model selected: the scene name is prefilled from the file name */
async function uploadSelected(page, lang) {
  await ui(page, "/ui/upload", lang);
  await page.locator("upload-manager input[type=file]").setInputFiles(model(NEW_FILE));
  await page.locator("#sceneName").waitFor();
  await page.waitForFunction(() => document.querySelector("#sceneName")?.value?.length > 0, null, { timeout: 60000 });
  // upload done: the submit button replaces the progress
  await page.locator("upload-manager [type=submit], upload-manager button.btn-main").first().waitFor({ timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(1500);
}

/** The scene of the Voyager tutorials: annotations, articles, a tour, several languages */
const RICH = "Calice_8K";
/** The scene of the audio tutorial: a French narration */
const AUDIO = "Monument_aux_masques";
/** The scene of the tools page: the Nu au fardeau statue */
const TOOLS = "Nu_au_fardeau_CSAKY";
/** The animated tours exercise: the lock, built from the models of /assets/3d/ExerciceTuto.zip */
const LOCK = "Exercice_serrure";
const LOCK_DIR = path.join(MODELS, "lock");
const LOCK_MODELS = [["Lock_Stator.glb", "Stator"], ["Lock_Panneton_Barillet.glb", "Barillet"], ["Lock_Goupille1.glb", "Goupille 1"],
  ["Lock_ContreGoupille1.glb", "Contre-goupille 1"], ["Lock_Ressort1.glb", "Ressort 1"]];

/** Opens Story's Import menu with a file in it */
async function importMenu(page, file) {
  await page.locator("sv-navigator-panel ff-button", { hasText: "Import" }).first().click();
  const chooser = page.waitForEvent("filechooser");
  await page.locator("story-import-menu .add-files button").first().click();
  await (await chooser).setFiles(file);
  await page.locator("story-import-menu .status").filter({ hasText: /^(Envoyé|Sent)$/ }).first().waitFor({ timeout: 60000 });
  await page.waitForTimeout(400);
}

/** Selects an annotation in the Annotations task's list; the camera moves to its view */
async function annotation(page, t, fr, en) {
  await page.locator("sv-annotation-list").getByText(t(fr, en), { exact: true }).first().click();
  await page.waitForTimeout(2500);
  await blur(page);
}

/** The audio scene opens with its articles list: close it */
async function audioScene(page, lang, opts = {}) {
  await voyager(page, AUDIO, lang, opts);
  await page.locator(".sv-main-menu ff-button[icon=article]").first().click();
  await page.waitForTimeout(800);
  await blur(page);
}

/** Explorer of the tools page's scene with its tool bar open on a tool */
async function tool(page, lang, label, { edit = false } = {}) {
  await voyager(page, TOOLS, lang, { edit });
  await page.locator(".sv-main-menu ff-button[icon=tools]").click();
  await page.waitForTimeout(600);
  if (label) await page.locator("sv-tool-bar").getByText(label).filter({ visible: true }).first().click();
  await page.waitForTimeout(800);
  await blur(page);
}
/** Clicks an option of the open tool */
async function option(page, label) {
  const b = page.locator("sv-tool-bar ff-button").filter({ hasText: label }).filter({ visible: true }).first();
  await b.click({ timeout: 5000 }).catch(() => b.click({ force: true }));
  await page.waitForTimeout(1200);
  await blur(page);
}
const toolbar = page => around(page, [page.locator("sv-tool-bar .sv-blue-bar").first(), page.locator("sv-tool-bar .sv-blue-bar").last()], 0);
/** the statue, without the tool bar */
const statue = rect(420, 50, 600, 750);

/** The Action task on the biface, whose model carries an animation, with a new action selected */
const ACTIONS = "02_Inrap_Biface Acheuleen";
async function newAction(page, lang) {
  await voyager(page, ACTIONS, lang);
  await page.locator("sv-node-tree .ff-header").filter({ has: page.locator(".sv-icon-model") }).first().click();
  await page.waitForTimeout(600);
  await task(page, "Action");
  await page.locator("sv-task-panel ff-button[icon=create]").click();
  await page.waitForTimeout(800);
  // the action's selects, in order: Trigger, Type, then the type's own (Style, Animation for an animation)
  const order = { Trigger: 0, Type: 1, Style: 2, Animation: 3 };
  return name => ({ locator: () => null, select: page.locator("sv-task-panel sv-property-view select").nth(order[name]) });
}

async function openArticle(page, lang) {
  await voyager(page, RICH, lang);
  await task(page, "Articles");
  await page.locator("sv-task-panel").getByText("HUGO ME FECIT").first().click();
  await page.waitForTimeout(2500);
  await blur(page);
}

async function openTour(page, lang) {
  await voyager(page, RICH, lang);
  await task(page, lang === "fr" ? "Visites" : "Tours");
  await page.locator("sv-task-panel").getByText(lang === "fr" ? "Calice dit" : "Chalice attributed").first().click();
  await page.waitForTimeout(2500);
  await blur(page);
}

export default [
  //////////////////////// staging ////////////////////////
  {
    name: "prep:new-scene",
    prep: true,
    async run(page, { lang }) {
      const exists = (await api(page, "GET", `/scenes/${NEW}`, undefined, { Accept: "application/json" })).ok();
      if (!exists) {
        await uploadSelected(page, lang);
        await page.getByRole("button", { name: "créer une scène" }).click();
        for (let i = 0; i < 120; i++) {
          const r = await api(page, "GET", `/scenes/${NEW}/scene.svx.json`);
          if (r.ok()) break;
          await page.waitForTimeout(1000);
        }
        await page.waitForTimeout(5000); // optimization tasks
      }
      const doc = await (await api(page, "GET", `/scenes/${NEW}/scene.svx.json`)).json();
      doc.metas ??= [{}];
      doc.metas[0].collection = { ...(doc.metas[0].collection ?? {}), ...NEW_META };
      doc.asset.copyright = "Inrap";
      // The model node is named after the GLB's internal name: give it a readable one
      for (const n of doc.nodes) if (n.model !== undefined && n.name !== NEW_NODE) n.name = NEW_NODE;
      const put = await api(page, "PUT", `/scenes/${NEW}/scene.svx.json`, doc, { "Content-Type": "application/si-dpo-3d.document+json" });
      if (!put.ok()) throw new Error(`svx PUT ${put.status()}`);
      await api(page, "PATCH", `/scenes/${NEW}`, { tags: ["Préhistoire"] }, { "Content-Type": "application/json" });
      // Thumbnail, from Story's Capture task
      const thumb = await api(page, "GET", `/scenes/${NEW}/scene-image-thumb.jpg`);
      if (!thumb.ok()) {
        await voyager(page, NEW, lang);
        await task(page, "Capture");
        await page.getByText("Take Screenshot", { exact: true }).click();
        await page.waitForTimeout(2000);
        await page.locator("sv-capture-task-view ff-button, .sv-capture-task-view ff-button", { hasText: "Sauvegarder" }).first().click()
          .catch(async () => page.locator("ff-button[text=Sauvegarder]").nth(1).click());
        await page.waitForTimeout(4000);
      }
      await markAllRead(page);
    },
  },

  {
    name: "prep:audio-scene",
    prep: true,
    // Imported beforehand from the public scene "Masques d'artistes du XIXe siècle et ses contemporains,
    // Bloch Armand, 1913" (ecorpus.fr-scv.fr), renamed AUDIO: its only scene with a narration.
    async run(page) {
      const doc = await (await api(page, "GET", `/scenes/${AUDIO}/scene.svx.json`)).json();
      const meta = doc.metas.find(m => m.collection) ?? doc.metas[0];
      meta.collection = { ...meta.collection, titles: { FR: "Monument aux quatre-vingts masques, Armand Bloch, 1913", EN: "Monument with eighty masks, Armand Bloch, 1913" } };
      const put = await api(page, "PUT", `/scenes/${AUDIO}/scene.svx.json`, doc, { "Content-Type": "application/si-dpo-3d.document+json" });
      if (!put.ok()) throw new Error(`svx PUT ${put.status()}`);
    },
  },

  {
    name: "prep:lock-scene",
    prep: true,
    async run(page, { lang }) {
      if (!(await api(page, "GET", `/scenes/${LOCK}`, undefined, { Accept: "application/json" })).ok()) {
        await ui(page, "/ui/upload", lang);
        await page.locator("upload-manager input[type=file]").setInputFiles(path.join(LOCK_DIR, "Lock_Key.glb"));
        await page.waitForFunction(() => document.querySelector("#sceneName")?.value?.length > 0, null, { timeout: 60000 });
        await page.waitForTimeout(1500);
        await page.locator("#sceneName").fill(LOCK);
        await page.getByRole("button", { name: "créer une scène" }).click();
        for (let i = 0; i < 60 && !(await api(page, "GET", `/scenes/${LOCK}/scene.svx.json`)).ok(); i++) await page.waitForTimeout(1000);
        await page.waitForTimeout(4000);
      }
      const names = async () => (await (await api(page, "GET", `/scenes/${LOCK}/scene.svx.json`)).json()).nodes.map(n => n.name);
      for (const [file, name] of LOCK_MODELS) {
        if ((await names()).includes(name)) continue;
        await voyager(page, LOCK, lang);
        await importMenu(page, path.join(LOCK_DIR, file));
        const input = page.locator("story-import-menu .panel input[type=text]");
        await input.fill(name);
        await page.locator("story-import-menu .optimize input").uncheck();
        await page.getByRole("button", { name: /^(Importer le modèle|Import Model)$/ }).click();
        await page.locator("story-import-menu .menu").waitFor({ state: "detached", timeout: 120000 }).catch(() => {});
        await page.waitForTimeout(3000);
        await page.locator("sv-task-bar ff-button.sv-save-button").click();
        await page.waitForTimeout(3000);
        console.log("  imported", name, (await names()).includes(name));
      }
      // a tour, for the step 5 screenshots (no steps yet: the text creates them)
      const svx = await (await api(page, "GET", `/scenes/${LOCK}/scene.svx.json`)).json();
      svx.setups[0].tours ??= [];
      if (!svx.setups[0].tours.length) {
        svx.setups[0].tours.push({ id: "exoTour00001", steps: [], titles: { FR: "Exercice Visites Guidées animées", EN: "Animated guided tours exercise" }, leads: {} });
        const r = await api(page, "PUT", `/scenes/${LOCK}/scene.svx.json`, svx, { "Content-Type": "application/si-dpo-3d.document+json" });
        if (!r.ok()) throw new Error(`svx PUT ${r.status()}`);
      }
      // the key's node: name it like the others
      const doc = await (await api(page, "GET", `/scenes/${LOCK}/scene.svx.json`)).json();
      let changed = false;
      for (const n of doc.nodes) if (n.model !== undefined && /key/i.test(n.name) && n.name !== "Clef") { n.name = "Clef"; changed = true; }
      if (changed) await api(page, "PUT", `/scenes/${LOCK}/scene.svx.json`, doc, { "Content-Type": "application/si-dpo-3d.document+json" });
      await markAllRead(page);
    },
  },

  //////////////////////// tutorials/compte ////////////////////////
  {
    name: "Account_Connect_01",
    as: "anonymous",
    async run(page, { lang }) {
      await ui(page, "/auth/login/", lang);
      await page.locator("#username").fill("alice");
      await page.locator("#password").fill("correct horse");
      await page.locator("#username").blur();
    },
  },
  {
    name: "Account_Connect_02",
    async run(page, { lang }) {
      await ui(page, "/ui/", lang);
    },
  },
  {
    name: "Account_Connect_03",
    async run(page, { lang }) {
      await ui(page, "/ui/user/", lang);
    },
  },
  {
    name: "Account_Connect_04",
    as: "anonymous",
    async run(page, { lang }) {
      await ui(page, "/auth/login/", lang);
      await page.locator(".recovery-link a").first().hover();
      return around(page, ".user-login", 16);
    },
  },

  //////////////////////// tutorials/import ////////////////////////
  {
    name: "SceneCreation_06",
    async run(page, { lang }) {
      await uploadSelected(page, lang);
    },
  },
  {
    name: "SceneCreation_01",
    async run(page, { lang, t }) {
      await ui(page, "/ui/", lang);
      await page.locator("nav a", { hasText: t("créer", "upload") }).first().hover();
    },
  },
  {
    name: "SceneCreation_03",
    async run(page, { lang }) {
      await ui(page, "/ui/", lang);
      const card = page.locator(`#scene-list .scene-card, .scene-card`).filter({ hasText: NEW }).first();
      await card.locator(".tool-link").first().hover();
      return around(page, card.locator(".tools"), 10);
    },
  },
  {
    name: "SceneCreation_04",
    async run(page, { lang }) {
      await ui(page, "/ui/", lang);
      const card = page.locator(".scene-card").filter({ hasText: NEW }).first();
      await card.locator(".tool-link").nth(1).hover();
      return around(page, card.locator(".tools"), 10);
    },
  },
  {
    name: "SceneCreation_05",
    async run(page, { lang }) {
      await ui(page, "/ui/", lang);
      const card = page.locator(".scene-card").filter({ hasText: NEW }).first();
      await card.locator(".card-header").hover();
      return around(page, card, 0);
    },
  },
  {
    name: "AdminSettings_01",
    async run(page, { lang }) {
      await ui(page, `/ui/scenes/${NEW}/`, lang);
    },
  },
  {
    name: "AdminSettings_03",
    async run(page, { lang, t }) {
      await ui(page, `/ui/scenes/${NEW}/settings`, lang);
      const section = page.locator("section, .section, .container").filter({ hasText: t("Droits d'accès", "Access rights") }).first();
      // bob already has write access (seeded): chloe is being added
      await api(page, "PATCH", `/auth/access/${NEW}`, [{ username: "bob", access: "write" }], { "Content-Type": "application/json" });
      await ui(page, `/ui/scenes/${NEW}/settings`, lang);
      await page.getByPlaceholder(t("Nom d'utilisateur", "Username")).fill("chloe");
      return around(page, section, 0);
    },
  },
  {
    name: "AdminSettings_04",
    async run(page, { lang, t }) {
      await ui(page, `/ui/scenes/${NEW}/settings`, lang);
      const section = page.locator("section, .section, .container").filter({ hasText: t("Modifier les tags", "Edit tags") }).first();
      await section.scrollIntoViewIfNeeded();
      const input = section.locator("input[type=text], input:not([type])").first();
      await input.fill("Orf");
      await page.waitForTimeout(500);
      return around(page, section, 0);
    },
  },
  {
    name: "AdminSettings_02",
    async run(page, { lang }) {
      await ui(page, `/ui/scenes/${NEW}/history`, lang);
    },
  },

  //////////////////////// tutorials/import: Story ////////////////////////
  {
    name: "SceneEdition_01",
    async run(page, { lang }) {
      await voyager(page, NEW, lang);
    },
  },
  {
    name: "SceneEdition_02",
    async run(page, { lang }) {
      await voyager(page, NEW, lang);
      await task(page, "Collection");
    },
  },
  {
    name: "SceneEdition_03",
    async run(page, { lang }) {
      await voyager(page, NEW, lang);
      const group = page.locator("sv-task-bar .ff-group").last();
      await group.locator("ff-button.sv-save-button").hover();
      return around(page, group, 6);
    },
  },
  {
    name: "SceneEdition_04",
    async run(page, { lang }) {
      await voyager(page, NEW, lang);
      await task(page, "Capture");
      await page.getByText("Take Screenshot", { exact: true }).click();
      await page.waitForTimeout(2500);
    },
  },
  {
    name: "SceneEdition_05",
    async run(page, { lang }) {
      await voyager(page, NEW, lang);
      await task(page, "Capture");
      await page.getByText("Take Screenshot", { exact: true }).click();
      await page.waitForTimeout(2500);
      return around(page, "sv-task-panel", 0);
    },
  },
  {
    name: "SceneEdition_07",
    async run(page, { lang }) {
      await voyager(page, NEW, lang);
      await node(page, NEW_NODE);
      await page.locator(".sv-pose-button").click();
      await page.waitForTimeout(2500);
    },
  },
  {
    name: "SceneEdition_08",
    async run(page, { lang }) {
      await voyager(page, NEW, lang);
      await node(page, NEW_NODE);
      await page.locator(".sv-pose-button").click();
      await page.waitForTimeout(1500);
      await page.locator("sv-task-panel ff-button").filter({ hasText: /^(Centrer|Center)$/ }).first().hover();
      return span(page, "sv-task-panel", page.locator("sv-pose-task-view sv-property-view").last(), 6);
    },
  },
  {
    name: "SceneEdition_09",
    async run(page, { lang, t }) {
      await voyager(page, NEW, lang);
      await page.locator("sv-navigator-panel ff-button", { hasText: "Import" }).first().click();
      const chooser = page.waitForEvent("filechooser");
      await page.getByText(t("Ajouter des fichiers", "Add files"), { exact: true }).click();
      await (await chooser).setFiles(model("Pied_croix_dome.glb"));
      await page.getByText(t("Envoyé", "Sent"), { exact: true }).waitFor({ timeout: 60000 });
      await page.waitForTimeout(500);
      return around(page, "story-import-menu .menu", 16);
    },
  },

  //////////////////////// tutorials/annotation (Calice_8K) ////////////////////////
  {
    name: "Annotation_01",
    async run(page, { lang }) {
      await voyager(page, RICH, lang, { edit: false });
      await page.locator(".sv-main-menu ff-button").nth(2).click(); // annotations
      await page.waitForTimeout(1500);
      await blur(page);
    },
  },
  {
    name: "Annotation_02",
    async run(page, { lang }) {
      await voyager(page, RICH, lang);
      await task(page, "Annotations");
      await page.waitForTimeout(1000);
    },
  },
  ...[["Annotation_03", /^(Sélectionner|Select)$/, false], ["Annotation_04", /^(Déplacer|Move)$/, true], ["Annotation_05", /^(Créer|Create)$/, false], ["Annotation_06", /^(Supprimer|Delete)$/, true]].map(([name, button, select]) => ({
    name,
    async run(page, { lang, t }) {
      await voyager(page, RICH, lang);
      await task(page, "Annotations");
      if (select) await annotation(page, t, "Le filigrane", "Filigree");
      await page.locator("sv-task-panel ff-button").filter({ hasText: button }).first().hover();
      await page.waitForTimeout(400);
      return span(page, "sv-task-panel", "sv-annotation-list", 0);
    },
  })),
  {
    name: "Annotation_07",
    async run(page, { lang, t }) {
      await voyager(page, RICH, lang);
      await task(page, "Annotations");
      await growTaskPanel(page);
      await annotation(page, t, "Le filigrane", "Filigree");
      return around(page, "sv-task-panel", 0);
    },
  },
  {
    name: "Annotation_08",
    async run(page, { lang, t }) {
      await voyager(page, RICH, lang);
      await task(page, "Annotations");
      await annotation(page, t, "Le filigrane", "Filigree");
      const props = page.locator("sv-task-panel sv-property-view");
      return around(page, [props.nth(0), props.nth(3)], 4);
    },
  },
  // Styles: shown on annotations that stay visible from their own view
  ...[["Annotation_09", "Standard", ["HUGO ME FECIT", "HUGO ME FECIT"]], ["Annotation_10", "Circle", ["HUGO ME FECIT", "HUGO ME FECIT"]],
      ["Annotation_11", "Extended", ["Un calice démontable", "A detachable chalice"]]].map(([name, style, [fr, en]]) => ({
    name,
    async run(page, { lang, t }) {
      await voyager(page, RICH, lang);
      await task(page, "Annotations");
      await annotation(page, t, fr, en);
      const styleSelect = page.locator("sv-task-panel sv-property-view").nth(0).locator("select");
      // Circle markers are drawn in WebGL: crop where the HTML label of the Standard style sits
      await styleSelect.selectOption("Standard");
      await page.waitForTimeout(1000);
      const label = await around(page, page.locator(".sv-annotation").filter({ hasText: t(fr, en) }).first(), 24);
      await styleSelect.selectOption(style);
      await page.waitForTimeout(1200);
      await blur(page);
      if (style === "Circle") return rect(label.x - 30, label.y - 30, 110, 110);
      return around(page, page.locator(".sv-annotation").filter({ hasText: t(fr, en) }).first(), 24);
    },
  })),
  {
    name: "Annotation_12",
    async run(page, { lang, t }) {
      await voyager(page, RICH, lang);
      await task(page, "Annotations");
      await annotation(page, t, "HUGO ME FECIT", "HUGO ME FECIT");
      return around(page, page.locator(".sv-annotation").filter({ hasText: "HUGO ME FECIT" }).first(), 24);
    },
  },

  //////////////////////// tutorials/article (Calice_8K) ////////////////////////
  {
    name: "Article_01",
    async run(page, { lang }) {
      await openArticle(page, lang);
    },
  },
  {
    name: "Article_02",
    async run(page, { lang }) {
      await voyager(page, RICH, lang, { edit: false });
      const menu = page.locator(".sv-main-menu ff-button");
      await page.locator(".sv-main-menu ff-button[icon=article]").hover();
      return around(page, [menu.first(), menu.last()], 8);
    },
  },
  {
    name: "Article_03",
    async run(page, { lang }) {
      await voyager(page, RICH, lang, { edit: false });
      await page.locator(".sv-bottom-bar ff-button").filter({ hasText: /^(FR|EN)$/ }).first().click();
      await page.waitForTimeout(800);
    },
  },
  {
    name: "Article_04",
    async run(page, { lang }) {
      await openArticle(page, lang);
      return around(page, "sv-task-panel", 0);
    },
  },
  {
    name: "Article_05",
    async run(page, { lang }) {
      await openArticle(page, lang);
      return around(page, "sv-editor-panel", 0);
    },
  },
  {
    name: "Article_06",
    async run(page, { lang }) {
      await openArticle(page, lang);
      const save = page.locator("sv-editor-panel").getByText(/^(Save|Sauvegarder|Enregistrer)$/).first();
      await save.hover();
      const b = await save.boundingBox();
      return rect(320, Math.floor(b.y - 8), 520, Math.ceil(b.height + 16));
    },
  },
  {
    name: "Article_07",
    async run(page, { lang }) {
      await openArticle(page, lang);
      await page.locator("sv-task-panel ff-button").filter({ hasText: /^(Delete|Supprimer)$/ }).first().hover();
      return span(page, "sv-task-panel", page.locator("sv-task-panel .ff-list, sv-task-panel [class*=list]").first(), 0);
    },
  },

  //////////////////////// tutorials/tours (Calice_8K) ////////////////////////
  {
    name: "Tour_01",
    async run(page, { lang }) {
      await voyager(page, RICH, lang, { edit: false });
      await page.locator(".sv-main-menu ff-button").first().click();
      await page.waitForTimeout(1200);
      await blur(page);
    },
  },
  {
    name: "Tour_02",
    async run(page, { lang, t }) {
      await voyager(page, RICH, lang);
      await task(page, t("Visites", "Tours"));
      await page.waitForTimeout(800);
    },
  },
  {
    name: "Tour_03",
    async run(page, { lang }) {
      await openTour(page, lang);
      return around(page, "sv-task-panel", 0);
    },
  },
  {
    name: "Tour_04",
    async run(page, { lang }) {
      await openTour(page, lang);
    },
  },
  ...[["Tour_05", /^(Create|Créer)$/], ["Tour_06", /^(Update|Mettre à jour|Metre à jour)$/]].map(([name, label]) => ({
    name,
    async run(page, { lang }) {
      await openTour(page, lang);
      // The tour editor docks under the 3D view: its toolbar is the row of buttons starting with Update
      const update = page.locator("ff-button").filter({ hasText: /^(Update|Mettre à jour|Metre à jour)$/ }).first();
      const top = (await update.boundingBox()).y - 4;
      const buttons = page.locator("ff-button").filter({ hasText: label });
      for (let i = 0; i < await buttons.count(); i++) {
        const b = await buttons.nth(i).boundingBox();
        if (b && Math.abs(b.y - top - 4) < 6) { await buttons.nth(i).hover(); break; }
      }
      return rect(320, top, 1120, 900 - top);
    },
  })),

  //////////////////////// tutorials/audio (Monument_aux_masques) ////////////////////////
  {
    name: "Audio_01",
    async run(page, { lang }) {
      await audioScene(page, lang);
    },
  },
  ...[["Audio_02", null], ["Audio_10", 20], ["Audio_09", 98]].map(([name, x]) => ({
    name,
    async run(page, { lang }) {
      await audioScene(page, lang);
      await page.locator("ff-dock-strip.sv-column-side ff-dock-panel-header").nth(1).click(); // Media
      await page.waitForTimeout(800);
      // the Media panel's toolbar: new folder, rename, delete, refresh (icons without labels)
      const panel = page.locator("ff-dock-strip.sv-column-side ff-dock-stack").first();
      const b = await panel.boundingBox();
      if (x !== null) {
        await page.mouse.move(x, b.y + 38);
        await page.waitForTimeout(300);
        return rect(b.x, b.y, b.width, 130);
      }
      // more room for the file tree
      await page.locator("sv-media-tree, .sv-media-tree, .ff-tree").first().waitFor().catch(() => {});
      const sp = await page.locator("ff-dock-strip.sv-column-side ff-splitter").first().boundingBox();
      await page.mouse.move(sp.x + sp.width / 2, sp.y + sp.height / 2);
      await page.mouse.down(); await page.mouse.move(sp.x + sp.width / 2, 620, { steps: 8 }); await page.mouse.up();
      await page.waitForTimeout(600);
      return around(page, page.locator("ff-dock-strip.sv-column-side ff-dock-stack").first(), 0);
    },
  })),
  {
    name: "Audio_03",
    async run(page, { lang }) {
      await audioScene(page, lang);
      await task(page, "Audio");
    },
  },
  {
    name: "Audio_04",
    async run(page, { lang }) {
      await audioScene(page, lang);
      await task(page, "Audio");
      await page.locator("sv-task-panel ff-button[icon=create]").first().hover();
      return around(page, "sv-task-panel", 0);
    },
  },
  ...[["Audio_05", /^(isNarration|IsNarration)$/i, false], ["Audio_11", /^Filepath$/i, true]].map(([name, row, rows]) => ({
    name,
    async run(page, { lang }) {
      await audioScene(page, lang);
      await task(page, "Audio");
      await page.locator("sv-task-panel").getByText("Armand Bloch", { exact: true }).first().click();
      await page.waitForTimeout(800);
      await page.locator("sv-task-panel").getByText(row).first().hover().catch(() => {});
      if (rows) {
        const props = page.locator("sv-task-panel sv-property-view");
        return around(page, [props.first(), props.nth(3)], 6);
      }
      return around(page, "sv-task-panel", 0);
    },
  })),
  {
    name: "Audio_06",
    async run(page, { lang }) {
      await audioScene(page, lang, { edit: false });
      await page.locator(".sv-main-menu ff-button[icon=audio]").first().click();
      await page.waitForTimeout(3000);
      await blur(page);
    },
  },
  // Audio_07 and Audio_08 (an annotation linked to an audio element) are not recaptured: selecting an
  // element in an annotation's Audio property reverts to "None" (see the PR). The old images stay.

  //////////////////////// tutorials/lights (Sifflet_oiseau: the default lights of a new scene) ////////////////////////
  ...[["Lights_01", false], ["Lights_add_light", true]].map(([name, hover]) => ({
    name,
    shared: true, // Navigator, node names: the same in both languages
    async run(page, { lang }) {
      await voyager(page, NEW, lang);
      const tree = page.locator("sv-navigator-panel");
      if (hover) await tree.locator(".ff-header", { hasText: "Lights" }).locator("ff-button, .ff-button, [class*=add]").first().hover().catch(async () => {
        const b = await tree.getByText("Lights", { exact: true }).boundingBox();
        await page.mouse.move(299, b.y + b.height / 2);
      });
      return around(page, tree, 0);
    },
  })),

  //////////////////////// tutorials/embed ////////////////////////
  {
    name: "embed_link",
    async run(page, { lang }) {
      await voyager(page, RICH, lang, { edit: false });
      await page.locator(".sv-main-menu ff-button[icon=share]").click();
      await page.waitForTimeout(1200);
      // The embed code holds the page's origin: show an example domain rather than the docs server's
      await page.evaluate(() => {
        const walk = root => { for (const e of root.querySelectorAll("*")) {
          if ((e.tagName === "TEXTAREA" || e.tagName === "INPUT") && e.value.includes(location.origin)) e.value = e.value.replaceAll(location.origin, "https://ecorpus.example.org");
          else if (e.childNodes.length === 1 && e.firstChild.nodeType === 3 && e.textContent.includes(location.origin)) e.textContent = e.textContent.replaceAll(location.origin, "https://ecorpus.example.org");
          if (e.shadowRoot) walk(e.shadowRoot);
        } };
        walk(document);
      });
    },
  },

  //////////////////////// explainers/permissions ////////////////////////
  // croix-clairmarais: a group (Musée, write) and a named user (emma, read) besides alice. See seed.mjs.
  {
    name: "Confidentialite_01",
    async run(page, { lang }) {
      await ui(page, "/ui/scenes/croix-clairmarais/settings", lang);
    },
  },
  {
    name: "Confidentialite_02",
    async run(page, { lang, t }) {
      await ui(page, "/ui/scenes/croix-clairmarais/settings", lang);
      return around(page, page.locator("section, .section, .container").filter({ hasText: t("Droits d'accès", "Access rights") }).first(), 0);
    },
  },
  // the title row of a scene's page: badge (public access) and padlock (default access)
  ...[["Confidentialite_03", "Monument_aux_masques"], ["Confidentialite_04", "croix-clairmarais"], ["Confidentialite_05", "pyxide-pediculee"]].map(([name, scene]) => ({
    name,
    async run(page, { lang }) {
      await ui(page, `/ui/scenes/${enc(scene)}/`, lang);
      const b = await page.locator(".section-column .col > div").first().boundingBox();
      return rect(Math.floor(b.x - 10), Math.floor(b.y - 6), Math.ceil(b.width + 12), Math.ceil(b.height + 4));
    },
  })),
  {
    name: "Confidentialite_06",
    async run(page, { lang }) {
      await ui(page, "/ui/admin/groups", lang);
    },
  },
  {
    name: "Confidentialite_07",
    async run(page, { lang }) {
      await ui(page, "/ui/admin/groups", lang);
      await page.getByRole("link", { name: "Musée", exact: true }).click();
      await page.waitForLoadState("load");
      await settle(page, { quiet: 800 });
    },
  },

  //////////////////////// advancedUses/userAdministration ////////////////////////
  {
    name: "UserManagement",
    async run(page, { lang }) {
      await ui(page, "/ui/admin/users", lang);
    },
  },

  //////////////////////// advancedUses/tools (and actions, its copy) ////////////////////////
  { name: "Tools_01", async run(page, { lang }) { await tool(page, lang, /^(Vue|View)$/); } },
  { name: "Tools_02", async run(page, { lang }) { await tool(page, lang, /^(Vue|View)$/); return toolbar(page); } },
  { name: "Tools_03", async run(page, { lang }) { await tool(page, lang, /^(Vue|View)$/); await option(page, /^(Orthographique|Orthographic)$/); return toolbar(page); } },
  ...[["Tools_04", "Take Screenshot", false], ["Tools_05", /^(Télécharger|Download)$/, true]].map(([name, button, take]) => ({
    name,
    async run(page, { lang }) {
      await voyager(page, TOOLS, lang);
      await task(page, "Capture");
      if (take) { await page.getByText("Take Screenshot", { exact: true }).click(); await page.waitForTimeout(2500); }
      await page.locator("sv-task-panel").getByText(button).first().hover();
      return around(page, "sv-task-panel", 0);
    },
  })),
  { name: "Tools_06", async run(page, { lang }) { await tool(page, lang, /^(Texture|Material)$/); return toolbar(page); } },
  ...[["Tools_07", /^(Defaut|Défaut|Default)$/], ["Tools_08", /^(Argile|Clay)$/], ["Tools_09", /^(Rayons X|X-Ray|XRay)$/], ["Tools_10", /^(Normales|Normals)$/], ["Tools_11", /^(Fil de fer|Wireframe)$/]].map(([name, material]) => ({
    name,
    shared: true,
    async run(page, { lang }) { await tool(page, lang, "Texture"); await option(page, material); return statue; },
  })),
  ...[["Tools_12", /^(Defaut|Défaut|Default)$/], ["Tools_13", /^(Fil de fer|Wireframe)$/]].map(([name, material]) => ({
    name,
    shared: true,
    // a lighter mesh than the statue's
    async run(page, { lang }) {
      await voyager(page, NEW, lang, { edit: false });
      await page.locator(".sv-main-menu ff-button[icon=tools]").click();
      await page.locator("sv-tool-bar").getByText("Texture").first().click();
      await option(page, material);
      return rect(470, 150, 500, 600);
    },
  })),
  { name: "Tools_14", async run(page, { lang }) { await tool(page, lang, /^(Environnement|Environment)$/); return toolbar(page); } },
  { name: "Tools_15", async run(page, { lang }) { await tool(page, lang, /^(Éclairage|Light|Lights|Lighting)$/); return toolbar(page); } },
  { name: "Tools_16", async run(page, { lang }) { await tool(page, lang, /^(Mesure|Measure|Tape)$/); return toolbar(page); } },
  {
    name: "Tools_17",
    async run(page, { lang }) { await tool(page, lang, /^(Mesure|Measure|Tape)$/); await option(page, /^Off$/); },
  },
  ...[["Tools_18", 1], ["Tools_19", 2]].map(([name, clicks]) => ({
    name,
    async run(page, { lang }) {
      await tool(page, lang, /^(Mesure|Measure|Tape)$/);
      await option(page, /^Off$/);
      await page.mouse.click(745, 520); await page.waitForTimeout(800);
      if (clicks > 1) { await page.mouse.click(700, 180); await page.waitForTimeout(1200); }
      await page.mouse.move(1300, 400);
      return rect(520, 100, 440, 560);
    },
  })),
  {
    name: "Tools_26",
    async run(page, { lang }) {
      await voyager(page, TOOLS, lang);
      await page.locator("sv-node-tree .ff-header").filter({ has: page.locator(".sv-icon-model") }).first().click();
      await page.waitForTimeout(600);
      await page.locator(".sv-pose-button").click();
      await page.waitForTimeout(1500);
      await page.locator("sv-pose-task-view sv-property-view").filter({ hasText: /Global Units/ }).first().hover();
      return span(page, "sv-task-panel", page.locator("sv-pose-task-view sv-property-view").last(), 6);
    },
  },
  { name: "Tools_20", async run(page, { lang }) { await tool(page, lang, /^(Coupe|Slice)$/); await option(page, /^Off$/); } },
  ...[["Tools_22", "X"], ["Tools_23", "Y"], ["Tools_24", "Z"]].map(([name, axis]) => ({
    name,
    async run(page, { lang }) {
      await tool(page, lang, /^(Coupe|Slice)$/);
      await option(page, /^Off$/);
      await option(page, new RegExp(`^${axis}$`));
      return rect(240, 0, 960, 900);
    },
  })),

  //////////////////////// advancedUses/setup ////////////////////////
  {
    name: "scene_node",
    shared: true,
    async run(page, { lang }) {
      await voyager(page, NEW, lang);
      const row = page.locator("sv-node-tree .ff-header").filter({ hasText: "VScene" }).first();
      await row.click();
      await page.mouse.move(700, 600);
      const b = await row.boundingBox();
      return rect(b.x, b.y, 106, b.height); // icon and label, for an inline image
    },
  },

  //////////////////////// advancedUses/animatedtours: the lock exercise (steps 2 and 3) ////////////////////////
  ...[["AnimatedTour_Exo_01", false], ["AnimatedTour_Exo_02", true]].map(([name, set]) => ({
    name,
    async run(page, { lang }) {
      await voyager(page, LOCK, lang);
      await importMenu(page, path.join(LOCK_DIR, "Lock_Ressort2.glb"));
      if (set) {
        await page.locator("story-import-menu .panel input[type=text]").fill("Ressort 2");
        await page.locator("story-import-menu [role=checkbox]").filter({ hasText: "Thumb" }).click();
        await page.waitForTimeout(400);
      }
      return around(page, "story-import-menu .menu", 16);
    },
  })),
  {
    name: "AnimatedTour_Exo_03",
    async run(page, { lang }) {
      await voyager(page, LOCK, lang);
      const sp = await page.locator("ff-dock-strip.sv-column-side ff-splitter").first().boundingBox();
      await page.mouse.move(sp.x + sp.width / 2, sp.y + sp.height / 2);
      await page.mouse.down(); await page.mouse.move(sp.x + sp.width / 2, 400, { steps: 8 }); await page.mouse.up();
      await node(page, "Clef");
      return around(page, "sv-navigator-panel", 0);
    },
  },
  {
    name: "AnimatedTour_Exo_04",
    async run(page, { lang }) {
      await voyager(page, LOCK, lang);
      await node(page, "Clef");
    },
  },
  {
    name: "AnimatedTour_Exo_05",
    async run(page, { lang }) {
      await voyager(page, LOCK, lang);
      await node(page, "Clef");
      await growTaskPanel(page, 300);
      return around(page, page.locator("ff-dock-strip.sv-column-side ff-dock-stack").nth(1), 0);
    },
  },
  {
    name: "AnimatedTour_Exo_06",
    async run(page, { lang }) {
      await voyager(page, LOCK, lang);
      await node(page, "Clef");
      await page.locator(".sv-pose-button").hover();
      const stack = await page.locator("ff-dock-strip.sv-column-side ff-dock-stack").nth(1).boundingBox();
      return rect(stack.x, stack.y, stack.width, 56);
    },
  },
  {
    name: "AnimatedTour_Exo_07",
    async run(page, { lang }) {
      await voyager(page, LOCK, lang);
      await node(page, "Clef");
      await page.locator(".sv-pose-button").click();
      await page.waitForTimeout(1500);
      await page.locator("sv-pose-task-view sv-property-view").filter({ hasText: /Global Units/ }).first().hover();
      return span(page, "sv-task-panel", page.locator("sv-pose-task-view sv-property-view").last(), 6);
    },
  },

  //////////////////////// doc home (index.html) ////////////////////////
  {
    name: "story_interface",
    async run(page, { lang }) {
      await openArticle(page, lang);
      await page.locator(".sv-main-menu ff-button[icon=comment]").click();
      await page.waitForTimeout(1500);
      await blur(page);
    },
  },

  //////////////////////// advancedUses/animatedtours: step 5, the tour ////////////////////////
  {
    name: "AnimatedTour_Exo_09",
    async run(page, { lang, t }) {
      await voyager(page, LOCK, lang);
      await task(page, t("Visites", "Tours"));
      return around(page, "sv-task-bar", 0);
    },
  },
  ...[["AnimatedTour_Exo_10", "create", false], ["AnimatedTour_Exo_11", "bars", false], ["AnimatedTour_Exo_12", "bars", true]].map(([name, icon, open]) => ({
    name,
    async run(page, { lang, t }) {
      await voyager(page, LOCK, lang);
      await task(page, t("Visites", "Tours"));
      await page.locator("sv-task-panel").getByText(t("Exercice Visites", "Animated guided"), { exact: false }).first().click();
      await page.waitForTimeout(1000);
      const b = page.locator(`sv-task-panel ff-button[icon=${icon}]`).first();
      if (open) { await b.click(); await page.waitForTimeout(800); await page.mouse.move(700, 500); }
      else await b.hover();
      return around(page, "sv-task-panel", 0);
    },
  })),
  ...[["AnimatedTour_Exo_13", null], ["AnimatedTour_Exo_17", /^(Create|Créer)$/], ["AnimatedTour_Exo_21", /^(Update|Mettre à jour|Metre à jour)$/]].map(([name, label]) => ({
    name,
    async run(page, { lang, t }) {
      await voyager(page, LOCK, lang);
      await task(page, t("Visites", "Tours"));
      await page.locator("sv-task-panel").getByText(t("Exercice Visites", "Animated guided"), { exact: false }).first().click();
      await page.waitForTimeout(1500);
      await blur(page);
      const update = page.locator("ff-button").filter({ hasText: /^(Update|Mettre à jour|Metre à jour)$/ }).first();
      const top = (await update.boundingBox()).y - 4;
      if (label) {
        const buttons = page.locator("ff-button").filter({ hasText: label });
        for (let i = 0; i < await buttons.count(); i++) {
          const b = await buttons.nth(i).boundingBox();
          if (b && Math.abs(b.y - top - 4) < 6) { await buttons.nth(i).hover(); break; }
        }
        return rect(320, top, 1120, 40);
      }
      return rect(320, top, 1120, 900 - top);
    },
  })),
  {
    name: "AnimatedTour_Exo_22",
    async run(page, { lang }) {
      await voyager(page, LOCK, lang);
      await task(page, "Annotations");
      return around(page, "sv-task-bar", 0);
    },
  },
  // Step 6: the key's transform, moved (Exo_19) then turned (Exo_20). Not saved.
  ...[["AnimatedTour_Exo_19", "Position", "0.5"], ["AnimatedTour_Exo_20", "Rotation", "45"]].map(([name, row, value]) => ({
    name,
    async run(page, { lang }) {
      await voyager(page, LOCK, lang);
      await node(page, "Clef");
      const prop = page.locator("sv-property-view").filter({ hasText: new RegExp(`^${row}`) }).first();
      const z = prop.locator("sv-property-number").nth(2).locator("input");
      await z.fill(value);
      await z.press("Enter");
      await page.waitForTimeout(800);
      await blur(page);
      const scale = page.locator("sv-property-view").filter({ hasText: /^Scale/ }).first();
      return span(page, page.locator("ff-dock-strip.sv-column-side ff-dock-stack").first(), scale, 6);
    },
  })),
  // AnimatedTour_Exo_08/14/15/16/18/23/24/25 show the exercise half-way (materials, slices, transforms):
  // not recaptured, they keep their images.

  //////////////////////// advancedUses/actions: Story's Action task ////////////////////////
  {
    name: "Actions_01",
    async run(page, { lang }) {
      const prop = await newAction(page, lang);
      await prop("Animation").select.selectOption({ index: 1 });
      await page.waitForTimeout(600);
      await blur(page);
    },
  },
  {
    name: "Actions_02",
    async run(page, { lang }) {
      const prop = await newAction(page, lang);
      await prop("Animation").select.selectOption({ index: 1 });
      await page.waitForTimeout(600);
      await blur(page);
      return around(page, "sv-task-panel", 0);
    },
  },
  {
    name: "Actions_03",
    async run(page, { lang }) {
      const prop = await newAction(page, lang);
      await prop("Type").select.selectOption({ label: "StateChange" });
      await page.waitForTimeout(1500);
      await blur(page);
    },
  },
];
