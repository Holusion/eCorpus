// Encodes the PNG masters into the doc site's WebP images, picking per image the smallest
// candidate that shows no visible difference.
//
//   node encode.mjs [name-filter-regex]      → ../assets/img/doc/<Name>.webp
//
// Resolution: full-viewport shots (2160 px wide) are stored at 1808 px, 2× the ~904 CSS px text
// column; crops keep their master size (1.5× their natural CSS size), capped at 1808 px.
//
// Candidates (see README.md for the study behind them):
//  - lossless WebP after quantizing to 128 or 256 colours, and near-lossless 40/60: accepted when
//    DSSIM ≤ 0.002 against the resized master. Flat UI shots and crops land here.
//  - lossy WebP q82, effort 6, sharp YUV: always acceptable. Calibrated by eye on text, thin lines,
//    gradients and 3D texture at 2× zoom: no visible difference (q75 starts softening text).
// The smallest acceptable candidate wins.
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";
import { dssim } from "./study.mjs";
import { MASTERS } from "./lib.mjs";

const OUT = process.env.OUT_DIR ?? path.resolve(import.meta.dirname, "../assets/img/doc");
const MAX_WIDTH = 1808;
const THRESHOLD = 0.002;
const filter = process.argv[2] ? new RegExp(process.argv[2]) : null;
const tmp = fs.mkdtempSync(path.join(fs.realpathSync("/tmp"), "encode-"));

const candidates = [
  ["palette 128", async ref => sharp(await sharp(ref).png({ palette: true, colours: 128, dither: 0, effort: 10 }).toBuffer()).webp({ lossless: true, effort: 6 }).toBuffer(), true],
  ["palette 256", async ref => sharp(await sharp(ref).png({ palette: true, colours: 256, dither: 0, effort: 10 }).toBuffer()).webp({ lossless: true, effort: 6 }).toBuffer(), true],
  ["near-lossless 40", ref => sharp(ref).webp({ nearLossless: true, quality: 40, effort: 6 }).toBuffer(), true],
  ["near-lossless 60", ref => sharp(ref).webp({ nearLossless: true, quality: 60, effort: 6 }).toBuffer(), true],
  ["lossy q82", ref => sharp(ref).webp({ quality: 82, effort: 6, smartSubsample: true }).toBuffer(), false],
];

const manifestFile = path.resolve(import.meta.dirname, "sizes.json");
const manifest = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, "utf8")) : {};
let total = 0;
for (const file of fs.readdirSync(MASTERS).filter(f => f.endsWith(".png") && !f.includes(".failed")).sort()) {
  const name = file.replace(/\.png$/, "");
  if (filter && !filter.test(name)) continue;
  const meta = await sharp(path.join(MASTERS, file)).metadata();
  const width = Math.min(meta.width, MAX_WIDTH);
  const refFile = path.join(tmp, "ref.png");
  await sharp(path.join(MASTERS, file)).resize({ width, kernel: "lanczos3" }).png().toFile(refFile);
  let best = null;
  for (const [label, enc, measured] of candidates) {
    const buf = await enc(refFile);
    let d = 0;
    if (measured) {
      const dec = path.join(tmp, "dec.png");
      await sharp(buf).png().toFile(dec);
      d = dssim(refFile, dec);
      if (!(d <= THRESHOLD)) continue;
    }
    if (!best || buf.length < best.buf.length) best = { label, buf, d };
  }
  fs.writeFileSync(path.join(OUT, `${name}.webp`), best.buf);
  // natural CSS size: the master is at ×1.5
  manifest[name] = { css: [Math.round(meta.width / 1.5), Math.round(meta.height / 1.5)], stored: width, encoding: best.label, bytes: best.buf.length };
  total += best.buf.length;
  console.log(`${name}.webp\t${width}px\t${best.label}\t${(best.buf.length / 1024).toFixed(1)}K\tdssim ${best.d.toFixed(5)}`);
}
fs.writeFileSync(manifestFile, JSON.stringify(Object.fromEntries(Object.entries(manifest).sort()), null, 1) + "\n");
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`total ${(total / 1024).toFixed(0)}K`);
