# Doc screenshots

Scripts that capture the doc site's eCorpus screenshots and encode them. Jekyll skips this folder.

| File | What it does |
|---|---|
| `seed.mjs` | Seeds the demo data: users, groups, tags, scene access. Idempotent. |
| `capture.mjs` | Captures the shots of `shots.mjs` as lossless PNG masters, in French and English. |
| `shots.mjs` | One entry per image: how to stage it, and what to crop. Also the staging steps (`prep:`). |
| `helpers.mjs`, `lib.mjs` | Page helpers (Voyager, Story tasks, crops), configuration, browser contexts. |
| `encode.mjs` | Encodes the masters into `assets/img/doc/*.webp`, choosing per image (see below). Writes `sizes.json`. |
| `markup.py` | Rewrites the pages' `<img>` and video iframes to the common layout, with `sizes.json` and `alts.json`. |
| `alts.json` | `alt` texts per image and language. |
| `study.mjs` | The compression study: many encodings of sample masters, with size and DSSIM. |

## Rerunning against a server

You need a running eCorpus with the scenes the shots use. These scenes were imported as zips through
`POST /scenes`, logged in as an administrator:

- the three zips of the original run: `02_Inrap_Biface Acheuleen`, `Nu_au_fardeau_CSAKY`, and from eThesaurus
  `Breviaire_8K`, `Calice_8K`, `Cote_8K`, `croix-clairmarais`, `croix-reliquaire`, `Pied_croix_dome`,
  `pyxide-pediculee`;
- `Monument_aux_masques`: the public scene "Masques d'artistes du XIXe siècle et ses contemporains, Bloch Armand,
  1913" from https://ecorpus.fr-scv.fr (`curl -H 'Accept: application/zip' …`), renamed with
  `PATCH /scenes/<name> {"name": "Monument_aux_masques"}`.

The model files the shots upload go in `$MODELS_DIR` (default `out/models`, ignored by git):

- `Sifflet_oiseau.glb`: the `.glb` of the public scene "Sifflet en forme d'oiseau" (ecorpus.fr-scv.fr);
- `Pied_croix_dome.glb`: from the eThesaurus zip;
- `lock/*.glb`: the content of `/assets/3d/ExerciceTuto.zip`.

The `prep:` steps create the rest (the `Sifflet_oiseau` and `Exercice_serrure` scenes, titles, a tour) and are
idempotent.

```sh
npm ci
export ECORPUS_URL=http://localhost:8100 ECORPUS_USER=alice ECORPUS_PASSWORD_FILE=/path/to/password
export MASTERS_DIR=/somewhere/outside/the/repo   # lossless PNG masters: never commit them
node seed.mjs
node capture.mjs                      # everything, or a regex: node capture.mjs "Annotation_0[3-6]"
node capture.mjs Tools_ --lang en     # one language
node encode.mjs "Annotation_"         # → ../assets/img/doc/*.webp, sizes.json
python3 markup.py ../fr/doc/tutorials/annotation.md ../en/doc/tutorials/annotation.md
```

Voyager needs a real GPU: Chromium is launched with `--ignore-gpu-blocklist --enable-gpu --use-angle=gl`, or the 8K
textures take minutes in SwiftShader. Scene URLs carry `?prompt=false`, so the "drag to rotate" hint doesn't move
the camera.

Each language has its own browser context: the server follows `?lang` (kept on the session), while the Lit
components and Voyager follow the browser's locale. FR images are `Name.webp`, EN ones `Name_en.webp`. A shot
marked `shared` has no meaningful text and is captured once, as `Name.webp`, for both.

## Viewport and resolution

Every shot uses a 1440×900 CSS px viewport at `deviceScaleFactor` 1.5 (2160×1350 masters). Crops of a panel or a
dialog are cut from the same viewport.

`encode.mjs` stores full-viewport shots at 1808 px wide, which is 2× the ~904 px text column, and crops at their
master size (1.5× their natural CSS size). It never upscales.

## Encoding

`encode.mjs` encodes each master as several candidates, and keeps the smallest one that passes:

- WebP lossless, after quantizing to 128 or 256 colours, and WebP near-lossless 40 or 60. These pass when their
  DSSIM (ImageMagick's `compare -metric DSSIM`) against the resized master is ≤ 0.002. Flat UI shots and crops end
  up here;
- WebP lossy, quality 82, effort 6, sharp YUV. It always passes: it was calibrated by eye on 2× crops of text,
  thin lines, gradients and 3D texture, and showed no difference. Quality 75 starts to soften small text. Shots
  with a 3D view end up here.

`study.mjs` reruns the comparison on sample masters (`WIDTHS=1808,1356 node study.mjs master.png… > study.tsv`).
It runs on `sharp` (libvips 8.17, libwebp 1.6, mozjpeg) and ImageMagick. No other tool is needed.
