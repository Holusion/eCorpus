// Compression study: encodes sample masters with many settings and measures size and DSSIM.
//
//   node study.mjs master1.png [master2.png…] > study.tsv
//
// Each candidate is judged at the resolution it's stored at: the reference is the master resized
// to that width (Lanczos3), so the metric measures the encoding alone. The resize is a choice of
// its own, judged by looking (see README.md).
// DSSIM comes from ImageMagick (`magick compare -metric DSSIM`): 0 is identical.
import sharp from "sharp";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "study-"));

export function dssim(a, b) {
  try {
    return parseFloat(execFileSync("magick", ["compare", "-metric", "DSSIM", a, b, "null:"], { stdio: ["ignore", "pipe", "pipe"] }).toString());
  } catch (e) {
    // compare exits 1 when the images differ: the metric is on stderr
    return parseFloat((e.stderr ?? "").toString());
  }
}

export const candidates = {
  "lossless e6": img => img.webp({ lossless: true, effort: 6 }),
  "near-lossless 80": img => img.webp({ nearLossless: true, quality: 80, effort: 6 }),
  "near-lossless 60": img => img.webp({ nearLossless: true, quality: 60, effort: 6 }),
  "near-lossless 40": img => img.webp({ nearLossless: true, quality: 40, effort: 6 }),
  "palette 256 + lossless": async img => sharp(await img.png({ palette: true, colours: 256, dither: 0, effort: 10 }).toBuffer()).webp({ lossless: true, effort: 6 }),
  "palette 128 + lossless": async img => sharp(await img.png({ palette: true, colours: 128, dither: 0, effort: 10 }).toBuffer()).webp({ lossless: true, effort: 6 }),
  ...Object.fromEntries([95, 92, 90, 88, 85, 82, 80, 75, 70].map(q => [`lossy q${q} sharp_yuv`, img => img.webp({ quality: q, effort: 6, smartSubsample: true })])),
  "lossy q90": img => img.webp({ quality: 90, effort: 6 }),
  "lossy q80": img => img.webp({ quality: 80, effort: 6 }),
  "lossy q90 sharp_yuv deblock": img => img.webp({ quality: 90, effort: 6, smartSubsample: true, smartDeblock: true }),
  "lossy q85 sharp_yuv text": img => img.webp({ quality: 85, effort: 6, smartSubsample: true, preset: "text" }),
  "lossy q85 sharp_yuv picture": img => img.webp({ quality: 85, effort: 6, smartSubsample: true, preset: "picture" }),
  "mozjpeg q85 444": img => img.jpeg({ quality: 85, mozjpeg: true, chromaSubsampling: "4:4:4" }),
  "mozjpeg q85 420": img => img.jpeg({ quality: 85, mozjpeg: true }),
  "mozjpeg q75 420": img => img.jpeg({ quality: 75, mozjpeg: true }),
};

async function run(master, width) {
  const ref = path.join(tmp, `ref-${width}.png`);
  const meta = await sharp(master).metadata();
  const w = Math.min(width, meta.width);
  await sharp(master).resize({ width: w, kernel: "lanczos3" }).png().toFile(ref);
  const rows = [];
  for (const [name, enc] of Object.entries(candidates)) {
    const t0 = Date.now();
    const out = await (await enc(sharp(ref))).toBuffer();
    const ms = Date.now() - t0;
    const dec = path.join(tmp, "dec.png");
    await sharp(out).png().toFile(dec);
    rows.push([path.basename(master), w, name, out.length, dssim(ref, dec).toFixed(6), ms]);
  }
  return rows;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const widths = (process.env.WIDTHS ?? "1808,1356,1080").split(",").map(Number);
  console.log(["image", "width", "candidate", "bytes", "dssim", "ms"].join("\t"));
  for (const m of process.argv.slice(2)) {
    const ws = (await sharp(m).metadata()).width < 1000 ? [99999] : widths; // crops: stored at master size
    for (const w of ws) for (const r of await run(m, w)) console.log(r.join("\t"));
  }
  fs.rmSync(tmp, { recursive: true, force: true });
}
