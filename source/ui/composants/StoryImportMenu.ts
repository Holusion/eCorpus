import { html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators.js";

import strings, { Language, LocalizedString } from "../state/strings";
import { Localization } from "../state/translate";

import { ListedFile, ModelUploadSession } from "../state/modelUpload";
import { normalizePath, readDroppedFiles, UploadEntry } from "../state/uploads";
import { ImportPlan, isHdr, isImage, isModel, planImport, putSceneFile } from "../state/sceneImport";

import styles from "../styles/story-import-menu.css?lit";

/** A model of the scene the import may go to (Voyager's IImportTarget) */
export interface ImportTarget{
  id: string;
  name: string;
  qualities: string[];
}

/** What to do with the imported files (Voyager's IFileImportResult) */
export type ImportResult =
  | {kind: "model", target: string | null, name: string, derivatives: Array<{quality: string, uri: string}>}
  | {kind: "environment", uri: string}
  | {kind: "overlay", target: string, uri: string}
  | {kind: "plane", uri: string}
  /** Files for the scene to use later: nothing more to do */
  | null;

export interface ImportMenuOptions{
  /** Scene the files are imported into */
  scene: string;
  /** The files to import, by path among them. More can be added in the menu */
  files: Map<string, File>;
  /** The scene's models */
  models: ImportTarget[];
}

/** What can be done with the files, as the plan allows */
type Choice = "new" | "existing" | "environment" | "overlay" | "plane" | "files";

/** Every quality, in the order they're listed */
const allQualities = ["Thumb", "Low", "Medium", "High", "Highest", "AR"];
/** Qualities from lowest to highest, as Voyager picks derivatives */
const qualityRanks = ["Thumb", "AR", "Low", "Medium", "High", "Highest"];
/** Selected by default: a quick one to show first, and the one to keep */
const defaultQualities = ["Thumb", "High"];

function basename(path: string){
  return path.slice(path.lastIndexOf("/") + 1);
}

/** The menu last closed with files in it, as it was: the "Import" button shows it again */
let kept: StoryImportMenu | null = null;

/**
 * Voyager Story's import menu, for its `import-files` event (see handlers/story.ts): the scene's gateway for files.
 * It goes in steps:
 * 1. The files, that can be removed, or added with a picker or by dropping them anywhere in the page while the menu is open.
 *    What they're for is guessed from them (see {@link planImport}). A model's files are sent right away, and checked:
 *    the menu tells what's missing, what doesn't seem to be used, other models and files out of the model's folder.
 * 2. Once the files look right, what to do with them, chosen deliberately:
 *    a new model or an existing one's for a model; an environment map, an overlay map, an image plane or a scene file for an image.
 * 3. That choice's options: the model's name or the model it goes to, qualities and whether to optimize them.
 *
 * Closing it, with its button, Escape or a click beside it, only hides it: its files keep being sent, an import goes on,
 * and the "Import" button shows it again as it was. Files dropped since start over: its upload is abandoned.
 */
@customElement("story-import-menu")
export default class StoryImportMenu extends LitElement{
  scene: string;
  models: ImportTarget[] = [];
  lang: Language = "en";

  /** The files, by path among them */
  @state() entries = new Map<string, File>();
  /** A model's upload, while the files are a model's */
  session: ModelUploadSession | null = null;
  /** Its model's path among the files, and the folder it's in */
  #sessionPlan: {main: string, prefix: string} | null = null;

  @state() choice: Choice | null = null;
  /** The new model's name: its file's base name, until it's changed */
  @state() newName = "";
  #nameEdited = false;
  @state() chosen: ImportTarget | null = null;
  @state() qualities: string[] = defaultQualities.slice();
  @state() optimize = true;
  @state() importing: "upload" | "process" | null = null;
  @state() error = "";
  /** Whether importing was tried while the chosen use needed something: what it needs shows as errors from then on */
  @state() attempted = false;
  @state() dragging = false;
  /** The explanation shown for an indicator that was clicked, and where */
  @state() note: {key: string, text: string, top: number, left: number} | null = null;

  #controller = new AbortController();
  #resolve: (r: ImportResult)=>void;
  #reject: (e: any)=>void;

  /**
   * Resolves with what was imported. Rejects with an AbortError once it's abandoned for files dropped since it was closed,
   * or shown again for another import: the other one is answered then.
   */
  static show(parent: HTMLElement, {scene, files, models}: ImportMenuOptions): Promise<ImportResult>{
    const previous = kept;
    kept = null;
    //From the "Import" button: as it was closed
    if(previous?.scene === scene && files.size === 0) return previous.#reopen(parent, models);
    previous?.close();

    const menu = new StoryImportMenu();
    menu.scene = scene;
    menu.models = models;
    //The page's language, as the server chose it
    const lang = document.documentElement.lang.split("-")[0].toLowerCase();
    menu.lang = (["en", "fr"].includes(lang) ? lang : Localization.Instance.language) as Language;
    const done = menu.#answer();
    menu.setFiles(new Map(Array.from(files, ([path, file])=>[normalizePath(path) || file.name, file])));
    parent.appendChild(menu);
    return done;
  }

  /** A new answer to Voyager's request: what imported, or an AbortError */
  #answer(){
    return new Promise<ImportResult>((resolve, reject)=>{
      this.#resolve = resolve;
      this.#reject = reject;
    });
  }

  /** Show it again, as it was closed, for a new request: the previous one is answered with an AbortError */
  #reopen(parent: HTMLElement, models: ImportTarget[]): Promise<ImportResult>{
    //The scene's models may have changed since
    this.models = models;
    if(this.chosen) this.chosen = models.find(m=>m.id === this.chosen.id) ?? null;
    this.#reject(new DOMException("The import menu was shown again", "AbortError"));
    const done = this.#answer();
    parent.appendChild(this);
    this.updateComplete.then(()=>this.renderRoot.querySelector<HTMLElement>("[role=dialog]")?.focus());
    return done;
  }

  constructor(){
    super();
    this.onSessionChange = this.onSessionChange.bind(this);
    this.onWindowDragOver = this.onWindowDragOver.bind(this);
    this.onWindowDragLeave = this.onWindowDragLeave.bind(this);
    this.onWindowDrop = this.onWindowDrop.bind(this);
  }

  t(key: keyof typeof strings.storyImport, params: Record<string, string|number> = {}): string{
    const s = strings.storyImport[key] as LocalizedString;
    return Localization.Instance.interpolate(s[this.lang] ?? s.en, params);
  }

  get plan(): ImportPlan{
    return planImport(this.entries.keys());
  }

  /** Whether the files look right, so that what to do with them can be chosen */
  get checked(): boolean{
    const plan = this.plan;
    if(plan.kind === "model") return !!this.session?.checked && !this.session.error;
    return plan.kind !== "none";
  }

  /** Whether the files can still change */
  get editable(){
    return !this.importing && !this.session?.sealed;
  }

  /** What the chosen use still needs, by field, from top to bottom: the import waits for it */
  get incomplete(): Array<{field: "name" | "model" | "qualities", message: string}>{
    const incomplete: Array<{field: "name" | "model" | "qualities", message: string}> = [];
    const choice = this.choice;
    if(choice === "new" && !this.newName.trim()) incomplete.push({field: "name", message: this.t("nameRequired")});
    if((choice === "existing" || choice === "overlay") && !this.chosen) incomplete.push({field: "model", message: this.t("selectModel")});
    if((choice === "new" || choice === "existing") && this.qualities.length === 0) incomplete.push({field: "qualities", message: this.t("selectQuality")});
    return incomplete;
  }

  /** Whether `field` is one the import waits for */
  #needs(field: "name" | "model" | "qualities"){
    return this.incomplete.some(i=>i.field === field);
  }

  /** Whether `field` shows as an error: once importing was tried without it */
  #flagged(field: "name" | "model" | "qualities"){
    return this.attempted && this.#needs(field);
  }

  connectedCallback(){
    super.connectedCallback();
    // Captured before Voyager's drop zone gets them: they go with these files
    window.addEventListener("dragover", this.onWindowDragOver, {capture: true});
    window.addEventListener("dragleave", this.onWindowDragLeave, {capture: true});
    window.addEventListener("drop", this.onWindowDrop, {capture: true});
  }

  disconnectedCallback(){
    super.disconnectedCallback();
    window.removeEventListener("dragover", this.onWindowDragOver, {capture: true});
    window.removeEventListener("dragleave", this.onWindowDragLeave, {capture: true});
    window.removeEventListener("drop", this.onWindowDrop, {capture: true});
  }

  protected firstUpdated(){
    this.renderRoot.querySelector<HTMLElement>("[role=dialog]")?.focus();
    // The note would stay where its indicator was
    this.renderRoot.addEventListener("scroll", ()=>this.note = null, {capture: true});
  }

  /** Hide it as it is, for the "Import" button to show it again. Without files, there's nothing to keep */
  dismiss(){
    if(this.entries.size === 0) return this.close();
    this.note = null;
    this.dragging = false;
    this.remove();
    kept = this;
  }

  /** Abandon it: its upload is deleted */
  close(){
    if(kept === this) kept = null;
    this.#controller.abort();
    this.session?.close();
    this.remove();
    this.#reject(new DOMException("The import menu was closed", "AbortError"));
  }

  ////////////////////////////////////////////////////////////////////////////
  // Files

  /**
   * Set the list of files, then follow what it's guessed to be for:
   * a model's files get an upload, started anew when the model changes. The choice goes when the guess changes.
   */
  setFiles(entries: Map<string, File>){
    const before = this.plan.kind;
    this.entries = entries;
    const plan = this.plan;
    //A new model by default. Other files' use is the user's to choose
    if(plan.kind !== before) this.choice = plan.kind === "model" ? "new" : null;

    if(plan.kind === "model"){
      if(this.#sessionPlan?.main !== plan.main){
        this.#closeSession();
        const inside = Array.from(entries)
        .filter(([path])=>path !== plan.main && path.startsWith(plan.prefix))
        .map(([path, file])=>({path: path.slice(plan.prefix.length), file}));
        this.session = new ModelUploadSession({path: basename(plan.main), file: entries.get(plan.main)}, inside, {scene: this.scene, isModel});
        this.session.addEventListener("change", this.onSessionChange);
        this.#sessionPlan = {main: plan.main, prefix: plan.prefix};
        if(!this.#nameEdited) this.newName = this.baseName;
      }
    }else{
      this.#closeSession();
    }
  }

  #closeSession(){
    if(!this.session) return;
    this.session.removeEventListener("change", this.onSessionChange);
    this.session.close();
    this.session = null;
    this.#sessionPlan = null;
  }

  /** The model's file name, without its extension */
  get baseName(){
    const main = this.#sessionPlan?.main;
    return (main && basename(main).replace(/\.[^.]*$/, "")) || "Model";
  }

  /** Add files: those of a model's upload go in its model's folder */
  addFiles(files: UploadEntry[]){
    if(!this.editable) return;
    const entries = new Map(this.entries);
    for(const {path, file} of files){
      const p = normalizePath(path) || file.name;
      const plan = this.#sessionPlan;
      if(plan && this.session){
        // Where the upload put it. Other models are listed by it too: they're flagged, and not sent
        const [added] = this.session.add([{path: p, file}]);
        if(added) entries.set(plan.prefix + added, file);
      }else{
        entries.set(plan ? plan.prefix + p : p, file);
      }
    }
    this.setFiles(entries);
  }

  /** Take a file out, by path among the files */
  removeFile(path: string){
    if(!this.editable) return;
    const plan = this.#sessionPlan;
    if(plan && path !== plan.main && path.startsWith(plan.prefix)){
      this.session?.remove(path.slice(plan.prefix.length));
    }
    const entries = new Map(this.entries);
    entries.delete(path);
    this.setFiles(entries);
  }

  ////////////////////////////////////////////////////////////////////////////
  // Import

  async confirm(){
    if(this.importing) return;
    const plan = this.plan;
    const choice = plan.kind === "files" ? "files" : this.choice;
    if(!choice){
      this.error = this.t("selectChoice");
    }else if(this.incomplete.length){
      //Shown as errors from now on, starting with the first one
      this.attempted = true;
      await this.updateComplete;
      this.renderRoot.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
    }else{
      this.error = "";
      try{
        const result = await this.#import(plan, choice);
        this.session = null;
        //It may have been closed meanwhile: done all the same
        if(kept === this) kept = null;
        this.remove();
        this.#resolve(result);
      }catch(e: any){
        if(this.#controller.signal.aborted) return;
        console.error("Import failed:", e);
        this.error = e?.message || this.t("uploadFailed");
      }finally{
        this.importing = null;
      }
    }
  }

  async #import(plan: ImportPlan, choice: Choice): Promise<ImportResult>{
    const signal = this.#controller.signal;
    if(plan.kind === "model"){
      const session = this.session;
      this.importing = session.sealed ? "process" : "upload";
      if(!session.sealed){
        //Once every file is sent, what's missing is known
        await session.sync();
        if(session.error) throw session.error;
        const {missing, rejected} = session.problem;
        if(rejected.length) throw new Error(rejected[0]);
        if(missing.length) throw new Error(this.t("missingHint"));
      }
      const qualities = allQualities.filter(q=>this.qualities.includes(q))
      .sort((a, b)=>qualityRanks.indexOf(a) - qualityRanks.indexOf(b));
      const derivatives = await session.importModel({qualities, optimize: this.optimize});
      return {
        kind: "model",
        target: choice === "existing" ? this.chosen.id : null,
        name: this.newName.trim(),
        //Voyager shows the last one
        derivatives: derivatives.map(({quality, uri})=>({quality, uri}))
        .sort((a, b)=>qualityRanks.indexOf(a.quality) - qualityRanks.indexOf(b.quality)),
      };
    }

    this.importing = "upload";
    if(plan.kind === "image" && choice !== "files"){
      const file = this.entries.get(plan.image);
      // Where Voyager puts them: environment maps with articles' images, overlays and planes at the root
      const uri = await putSceneFile(this.scene, (choice === "environment" ? "articles/" : "") + basename(plan.image), file, {signal});
      if(choice === "overlay") return {kind: "overlay", target: this.chosen.id, uri};
      return {kind: choice as "environment" | "plane", uri};
    }
    for(const [path, file] of this.entries){
      await putSceneFile(this.scene, isImage(path) ? `articles/${basename(path)}` : path, file, {signal});
    }
    return null;
  }

  ////////////////////////////////////////////////////////////////////////////
  // Events

  private onSessionChange(){
    if(this.importing === "upload" && this.session && !this.session.busy) this.importing = "process";
    this.requestUpdate();
  }

  private onKeyDown(e: KeyboardEvent){
    if(e.key === "Escape"){
      e.stopPropagation();
      if(this.note) this.note = null;
      else this.dismiss();
    }
  }

  /** Show what an indicator means under it, or hide it if it's shown already */
  private onClickIndicator(e: MouseEvent, key: string, text: string){
    e.stopPropagation();
    if(this.note?.key === key){
      this.note = null;
      return;
    }
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    this.note = {key, text, top: rect.bottom + 4, left: rect.right};
  }

  private onTabKeyDown(e: KeyboardEvent){
    if(e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const next = this.choice === "new" ? "existing" : "new";
    if(next === "existing" && this.models.length === 0) return;
    this.onChoose(next);
    this.updateComplete.then(()=>this.renderRoot.querySelector<HTMLElement>(`#tab-${next}`)?.focus());
  }

  private onChoose(choice: Choice){
    if(this.importing) return;
    this.choice = choice;
    this.error = "";
    this.attempted = false;
  }

  /** The name typed is kept, even an empty one: the import waits for a name */
  private onNameInput(e: Event){
    this.#nameEdited = true;
    this.newName = (e.target as HTMLInputElement).value;
  }

  private onClickModel(model: ImportTarget){
    if(this.importing) return;
    this.chosen = model;
    this.error = "";
  }

  private onClickQuality(e: Event, quality: string){
    e.preventDefault();
    if(this.importing) return;
    this.qualities = this.qualities.includes(quality) ? this.qualities.filter(q=>q !== quality) : [...this.qualities, quality];
  }

  private onPickFiles(e: Event){
    const input = e.target as HTMLInputElement;
    this.addFiles(Array.from(input.files ?? [], file=>({path: file.name, file})));
    input.value = "";
  }

  private onWindowDragOver(e: DragEvent){
    if(!e.dataTransfer?.types.includes("Files")) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = this.editable ? "copy" : "none";
    this.dragging = this.editable;
  }

  private onWindowDragLeave(e: DragEvent){
    // Out of the window
    if(e.relatedTarget === null) this.dragging = false;
  }

  private onWindowDrop(e: DragEvent){
    if(!e.dataTransfer?.types.includes("Files")) return;
    e.preventDefault();
    e.stopPropagation();
    this.dragging = false;
    if(!this.editable) return;
    readDroppedFiles(e.dataTransfer).then(files=>this.addFiles(files), error=>{
      console.error("Failed to read dropped files:", error);
    });
  }

  ////////////////////////////////////////////////////////////////////////////
  // Rendering

  private renderRemove(path: string){
    if(!this.editable) return nothing;
    const label = this.t("remove", {path});
    return html`<button type="button" class="remove" title=${label} aria-label=${label} @click=${()=>this.removeFile(path)}>✕</button>`;
  }

  /** A file's path, cut short by an ellipsis in its middle when it's too long: its extension stays visible */
  private renderFileName(path: string){
    const dot = path.lastIndexOf(".");
    const cut = dot > path.lastIndexOf("/") + 1 ? dot : path.length;
    return html`<span class="file-name" title=${path}><span class="stem">${path.slice(0, cut)}</span><span class="ext">${path.slice(cut)}</span></span>`;
  }

  /** A file's warning, or error: clicking it tells what it means */
  private renderIndicator(path: string, level: "warning" | "error", label: string, text: string){
    const key = `${path}\n${label}`;
    return html`<button type="button" class=${"tag indicator " + level} aria-expanded=${this.note?.key === key ? "true" : "false"} aria-controls="note"
      @click=${(e: MouseEvent)=>this.onClickIndicator(e, key, text)}>${label}</button>`;
  }

  /** A row of a model's file, by path relative to its folder */
  private renderModelFile(f: ListedFile, prefix: string){
    let tag = null, warning = null, status = null;
    //Voyager's icon for models, as in its Navigator: <ff-icon> is defined on Story's page
    if(f.role === "main") tag = html`<span class="tag model-icon" title=${this.t("model")}><ff-icon name="cube" aria-hidden="true"></ff-icon><span class="sr-only">${this.t("model")}</span></span>`;
    else if(f.role === "missing") warning = this.renderIndicator(f.path, "error", this.t("missing"), this.t("missingHint"));
    else if(f.role === "model") warning = this.renderIndicator(f.path, "warning", this.t("otherModel"), this.t("otherModelHint"));
    else if(f.unused) warning = this.renderIndicator(f.path, "warning", this.t("unused"), this.t("unusedHint"));
    if(f.transfer?.status === "sending"){
      //The loader is the progressbar, named and valued: the percentage next to it is for the eyes
      const percent = f.transfer.total ? Math.floor(100 * f.transfer.loaded / f.transfer.total) : 0;
      status = html`<cube-loader aria-label=${this.t("sending")} aria-valuemin="0" aria-valuemax="100" aria-valuenow=${percent}></cube-loader> <span aria-hidden="true">${percent}%</span>`;
    }else if(f.transfer?.status === "sent"){
      status = this.t("sent");
    }else if(f.transfer?.status === "waiting"){
      status = this.t("waiting");
    }
    return html`<li class=${f.role}>
      <div class="row">
        ${this.renderFileName(f.path)}
        ${tag}${warning}
        ${status ? html`<span class="status">${status}</span>` : nothing}
        ${f.role === "missing" ? nothing : this.renderRemove(prefix + f.path)}
      </div>
      ${f.error ? html`<div class="file-error">${f.error}</div>` : nothing}
    </li>`;
  }

  private renderFiles(){
    const plan = this.plan;
    const rows = [];
    const hints = [];
    if(plan.kind === "model" && this.session){
      const files = this.session.list();
      rows.push(...files.map(f=>this.renderModelFile(f, plan.prefix)));
      const outside = Array.from(this.entries.keys()).filter(path=>!path.startsWith(plan.prefix)).sort();
      rows.push(...outside.map(path=>html`<li class="outside"><div class="row">
        ${this.renderFileName(path)}
        ${this.renderIndicator(path, "warning", this.t("outside"), this.t("outsideHint"))}
        ${this.renderRemove(path)}
      </div></li>`));
      if(this.session.error && !this.importing) hints.push(html`<div class="hint error">${this.session.error.message || this.t("uploadFailed")}</div>`);
    }else{
      for(const path of Array.from(this.entries.keys()).sort()){
        rows.push(html`<li><div class="row">
          ${this.renderFileName(path)}
          ${isImage(path) ? html`<span class="tag">${this.t("image")}</span>` : nothing}
          ${this.renderRemove(path)}
        </div></li>`);
      }
      if(plan.kind === "files" && Array.from(this.entries.keys()).filter(isImage).length > 1){
        hints.push(html`<div class="hint warning">${this.t("severalImages")}</div>`);
      }
      if(plan.kind === "image" && isHdr(plan.image)) hints.push(html`<div class="hint">${this.t("hdrHint")}</div>`);
    }
    return html`<section class="box files" aria-label=${this.t("files")}>
      <div class="header">${this.t("files")}</div>
      ${rows.length ? html`<ul>${rows}</ul>` : html`<div class="empty">${this.t("noFiles")}</div>`}
      ${hints.length ? html`<div class="notes">${hints}</div>` : nothing}
      ${this.editable ? html`<div class="footer add-files">
        <button type="button" class="button" @click=${()=>this.renderRoot.querySelector<HTMLInputElement>("input[type=file]")?.click()}>${this.t("addFiles")}</button>
        ${rows.length ? html`<span class="hint">${this.t("dropHint")}</span>` : nothing}
        <input type="file" multiple hidden @change=${this.onPickFiles}>
      </div>` : nothing}
    </section>`;
  }

  /**
   * What to do with the files. A model's options show as soon as there's a model, as a new model by default:
   * only importing waits for its files to be right. No choice is made for the user for other files.
   */
  private renderChoices(){
    const plan = this.plan;
    if(plan.kind === "model") return this.renderModelTabs();
    if(!this.checked) return nothing;
    if(plan.kind === "files"){
      return html`<section class="box choices" aria-label=${this.t("whatToDo")}>
        <div class="header">${this.t("whatToDo")}</div>
        <div class="body"><div class="hint">${this.t("filesHint")}</div></div>
      </section>`;
    }
    const noModels = this.models.length === 0;
    const hdr = plan.kind === "image" && isHdr(plan.image);
    const choices: Array<[Choice, string, boolean]> = [
      ["environment", this.t("environment"), false],
      ["overlay", this.t("overlay"), noModels || hdr],
      ["plane", this.t("plane"), hdr],
      ["files", this.t("sceneFile"), false],
    ];
    return html`<section class="box choices" aria-label=${this.t("whatToDo")}>
      <div class="header">${this.t("whatToDo")}</div>
      <div class="body">
        <div class="options">
          ${choices.map(([choice, label, disabled])=>html`<button type="button" class="option-button"
            aria-pressed=${this.choice === choice ? "true" : "false"} ?disabled=${disabled || !!this.importing}
            @click=${()=>this.onChoose(choice)}>${label}</button>`)}
        </div>
        ${this.choice === "files" ? html`<div class="hint">${this.t("sceneFileHint")}</div>` : nothing}
      </div>
    </section>`;
  }

  /** The models of the scene, to pick one: until then, the message under the import button asks for one */
  private renderModelPicker(){
    return html`<div class="models" role="listbox" aria-label=${this.t("model")}
      aria-invalid=${this.#flagged("model") ? "true" : "false"} aria-describedby=${this.#needs("model") ? "needs-model" : nothing}>
      ${this.models.map(model=>html`<div class="option" role="option" aria-selected=${model === this.chosen ? "true" : "false"}
        @click=${()=>this.onClickModel(model)}>${model.name}</div>`)}
    </div>`;
  }

  private renderModelList(){
    return html`<section class=${"box target" + (this.#flagged("model") ? " invalid" : "")} aria-label=${this.t("model")}>
      <div class="header">${this.t("model")}</div>
      ${this.renderModelPicker()}
    </section>`;
  }

  /**
   * A model's two uses, as tabs: a new model at first.
   * The selected one's panel has the new model's name, or the model it goes to.
   */
  private renderModelTabs(){
    const tab = (choice: "new" | "existing", label: string, disabled = false)=>{
      const selected = this.choice === choice;
      return html`<button type="button" class="tab" role="tab" id=${"tab-" + choice} aria-controls="panel"
        aria-selected=${selected ? "true" : "false"} tabindex=${selected ? "0" : "-1"}
        ?disabled=${disabled || !!this.importing} @click=${()=>this.onChoose(choice)} @keydown=${this.onTabKeyDown}>${label}</button>`;
    };
    return html`<section class="box tabbed">
      <div class="tabs" role="tablist" aria-label=${this.t("whatToDo")}>
        ${tab("new", this.t("newModel"))}
        ${tab("existing", this.t("existingModel"), this.models.length === 0)}
      </div>
      ${this.choice === "new" ? html`<div class="panel" role="tabpanel" id="panel" aria-labelledby="tab-new">
        <label class="field">
          <span>${this.t("name")}</span>
          <input type="text" ?disabled=${!!this.importing} .value=${this.newName} @input=${this.onNameInput}
            aria-invalid=${this.#flagged("name") ? "true" : "false"} aria-describedby=${this.#needs("name") ? "needs-name" : nothing}>
        </label>
      </div>` : this.choice === "existing" ? html`<div class=${"panel picker" + (this.#flagged("model") ? " invalid" : "")} role="tabpanel" id="panel" aria-labelledby="tab-existing">
        ${this.renderModelPicker()}
      </div>` : nothing}
    </section>`;
  }

  private renderQualities(){
    const present = new Set(this.choice === "existing" ? this.chosen?.qualities ?? [] : []);
    const needed = this.#needs("qualities");
    return html`<section class=${"box qualities" + (this.#flagged("qualities") ? " invalid" : "")} aria-label=${this.t("qualities")}>
      <div class="header">${this.t("qualities")}</div>
      <div class="body">
      <div class="chips" role="group" aria-label=${this.t("qualities")} aria-describedby=${needed ? "needs-qualities" : nothing}>
        ${allQualities.map(quality=>{
          const selected = this.qualities.includes(quality);
          //Already in the model: replaced if it's made again
          const replaced = selected && present.has(quality);
          return html`<div class=${"chip" + (present.has(quality) ? " present" : "")} role="checkbox" tabindex="0"
            aria-checked=${selected ? "true" : "false"} title=${replaced ? this.t("present") : ""}
            @click=${(e: Event)=>this.onClickQuality(e, quality)}
            @keydown=${(e: KeyboardEvent)=>(e.key === "Enter" || e.key === " ") && this.onClickQuality(e, quality)}>${quality}</div>`;
        })}
      </div>
      ${this.qualities.some(q=>present.has(q)) ? html`<div class="hint legend">${this.t("present")}</div>` : nothing}
      <label class="optimize">
        <input type="checkbox" .checked=${this.optimize} ?disabled=${!!this.importing}
          @change=${(e: Event)=>this.optimize = (e.target as HTMLInputElement).checked}>
        ${this.t("optimize")}
      </label>
      ${(this.optimize || this.qualities.length < 2) ? nothing : html`<div class="hint">${this.t("notOptimizedHint")}</div>`}
      </div>
    </section>`;
  }

  /** The chosen use's options */
  private renderChoiceOptions(){
    if(this.plan.kind !== "model" && !this.checked) return nothing;
    switch(this.choice){
      case "new":
      case "existing":
        return this.renderQualities();
      case "overlay":
        return this.renderModelList();
      default:
        return nothing;
    }
  }

  private renderBusy(){
    const {loaded, total} = this.session?.progress ?? {loaded: 0, total: 0};
    const measured = this.importing === "upload" && 0 < total;
    const status = this.importing === "process" ? this.t("processing")
      : this.t("uploading") + (measured ? ` ${Math.floor(100 * loaded / total)}%` : "");
    return html`<div class="busy" role="status" aria-live="polite">
      <div>${status}</div>
      ${measured ? html`<progress max=${total} .value=${loaded}></progress>` : nothing}
    </div>`;
  }

  protected render(){
    const plan = this.plan;
    const ready = plan.kind === "model" ? this.choice !== null : this.checked && (this.choice !== null || plan.kind === "files");
    //Until a model's files are right: the indicators tell why, the note says what's left
    let blocked = "";
    if(plan.kind === "model" && this.session && !this.session.sealed){
      const {missing, rejected} = this.session.problem;
      if(rejected.length) blocked = rejected[0];
      else if(missing.length) blocked = this.t("missingHint");
      else if(!this.session.checked && !this.session.error) blocked = this.t("checking");
    }
    //Then what the chosen use still needs, each by its field: hints until importing is tried
    const notes = [
      ...(blocked ? [html`<div class="hint" id="blocked">${blocked}</div>`] : []),
      ...this.incomplete.map(({field, message})=>html`<div class=${"hint" + (this.attempted ? " error" : "")} id=${"needs-" + field}>${message}</div>`),
    ];
    const describedBy = [...(blocked ? ["blocked"] : []), ...this.incomplete.map(({field})=>"needs-" + field)].join(" ");
    return html`<div class="backdrop" @click=${this.dismiss}></div>
    <div class=${"menu" + (this.dragging ? " dragging" : "")} role="dialog" aria-modal="true" aria-labelledby="title"
      tabindex="-1" @keydown=${this.onKeyDown} @click=${()=>this.note = null}>
      ${this.importing ? this.renderBusy() : nothing}
      <div class="top">
        <h2 id="title">${this.t("title")}</h2>
        <button type="button" class="close" title=${this.t("close")} aria-label=${this.t("close")} @click=${this.dismiss}>✕</button>
      </div>
      ${this.renderFiles()}
      ${this.renderChoices()}
      ${this.renderChoiceOptions()}
      ${ready ? html`<div class="actions">
        <button type="button" class="button primary" ?disabled=${!!this.importing || !!blocked}
          aria-disabled=${this.incomplete.length ? "true" : "false"}
          aria-describedby=${describedBy || nothing} @click=${this.confirm}>
          ${plan.kind === "model" ? this.t("import") : this.t("importFiles")}
        </button>
        ${notes}
      </div>` : nothing}
      <div class="error-msg">${this.error}</div>
      ${this.note ? html`<div class="note" id="note" role="note" style=${`top: ${this.note.top}px; left: ${this.note.left}px`}>${this.note.text}</div>` : nothing}
    </div>`;
  }

  static styles = styles;
}
