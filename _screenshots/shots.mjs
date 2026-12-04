// The doc site's screenshots: one entry per image, named as in assets/img/doc.
//
// run(page, { lang, t }) stages the page and returns a clip rectangle (CSS px), or nothing for the
// full 1440×900 viewport. t(fr, en) picks a label in the shot's language.
// `shared: true` marks a shot with no visible text, captured once for both languages.
// `as` logs in as another user: { user, password }, or "anonymous".
import path from "node:path";
import { ui, voyager, task, node, around, rect, settle, enc, closeIntro } from "./helpers.mjs";

const MODELS = process.env.MODELS_DIR ?? "/tmp/claude-1000/docs-screenshots/models";
const model = name => path.join(MODELS, name);

/** The scene the scene-creation tutorial follows */
const TUTO = "Calice_8K";

export default [
  // tutorials/import: Story's Import menu
  {
    name: "SceneEdition_09",
    async run(page, { lang, t }) {
      await voyager(page, TUTO, lang);
      await page.getByText("Import", { exact: true }).first().click();
      const chooser = page.waitForEvent("filechooser");
      await page.getByText(t("Ajouter des fichiers", "Add files"), { exact: true }).click();
      await (await chooser).setFiles(model("Pied_croix_dome.glb"));
      await page.getByText(t("Envoyé", "Sent"), { exact: true }).waitFor({ timeout: 60000 });
      await page.waitForTimeout(500);
      return around(page, "story-import-menu .menu", 16);
    },
  },
];
