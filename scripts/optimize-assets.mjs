#!/usr/bin/env node
// Writes download-friendly copies of the 3D asset packs to client/public/assets/opt/<pack>/.
// Textures are resized and re-encoded (JPEG when opaque, lossless PNG when they carry real alpha)
// and every .gltf is rewritten to point at them; .bin files are copied byte-for-byte, .glb files too
// unless they embed a texture big enough to be worth re-encoding. File names of models stay the same,
// so the game switches by changing its asset base path. Re-running only re-encodes what changed.
//
//   node scripts/optimize-assets.mjs [--src <assets dir>] [--out <output dir>] [--force]

import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const PACKS = ["village", "props", "kaykit/town", "kaykit/characters"];

const MAX_SIZE = 1024;
const TILING_MAX_SIZE = 2048;
const TILING = /UnevenBrick|Brick|RoundTiles|Plaster|RockTrim/;
const JPEG_QUALITY = { color: 85, data: 85, normal: 92 };
const ALPHA_VISIBLE = 250;
const GLB_IMAGE_MIN_BYTES = 64 * 1024;
const MIN_SAVING = 0.9;
const RECIPE = { v: 1, MAX_SIZE, TILING_MAX_SIZE, TILING: TILING.source, JPEG_QUALITY, ALPHA_VISIBLE, GLB_IMAGE_MIN_BYTES, MIN_SAVING };
const IMAGE_EXT = new Set([".png", ".jpg", ".jpeg"]);
const CONCURRENCY = Math.max(2, Math.min(4, Math.floor(os.availableParallelism() / 2)));

// Same encoder features as sharp's `mozjpeg: true` preset minus progressive scans, which save ~3%
// but roughly double decode time for 40 big textures. Full chroma: normal/ORM channels are
// independent data, and it keeps the painted trims crisp for a few percent more bytes.
const jpegOptions = (kind) => ({
  quality: JPEG_QUALITY[kind],
  chromaSubsampling: "4:4:4",
  trellisQuantisation: true,
  overshootDeringing: true,
  optimiseCoding: true,
  quantisationTable: 3,
});

const RANK = { color: 0, data: 1, normal: 2 };
const stricter = (a, b) => (a && RANK[a] >= RANK[b] ? a : b);
const TEXTURE_SLOTS = [
  [(m) => m.normalTexture, "normal"],
  [(m) => m.occlusionTexture, "data"],
  [(m) => m.pbrMetallicRoughness?.metallicRoughnessTexture, "data"],
  [(m) => m.pbrMetallicRoughness?.baseColorTexture, "color"],
  [(m) => m.emissiveTexture, "color"],
];

/** Image index → how the materials sample it ("color" | "data" | "normal"). */
export function imageKinds(gltf) {
  const kinds = new Map();
  for (const material of gltf.materials ?? []) {
    for (const [slot, kind] of TEXTURE_SLOTS) {
      const image = gltf.textures?.[slot(material)?.index]?.source;
      if (image !== undefined) kinds.set(image, stricter(kinds.get(image), kind));
    }
  }
  return kinds;
}

export const kindFromName = (name) =>
  /normal/i.test(name) ? "normal" : /_(ORM|Roughness|Metallic|Metalness|Occlusion|AO)(\.\w+)?$/i.test(name) ? "data" : "color";

/** Best encoding of one texture, or `kept: true` with the input bytes when re-encoding does not pay. */
export async function encodeTexture(input, name, kind) {
  const meta = await sharp(input).metadata();
  const stats = await sharp(input).stats();
  const alpha = Boolean(meta.hasAlpha) && stats.channels.at(-1).min < ALPHA_VISIBLE;
  const max = TILING.test(name) ? TILING_MAX_SIZE : MAX_SIZE;
  const resized = Math.max(meta.width, meta.height) > max;
  const pipeline = () => {
    const image = sharp(input).resize({ width: max, height: max, fit: "inside", withoutEnlargement: true });
    return alpha ? image : image.removeAlpha();
  };
  const encode = async (format, options) => {
    const { data, info } = await pipeline()[format](options).toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height, ext: format === "jpeg" ? ".jpg" : ".png", mimeType: `image/${format}` };
  };
  const candidates = alpha ? [] : [await encode("jpeg", jpegOptions(kind))];
  // Flat-colour atlases can beat JPEG as PNG; photo-like textures never do, so skip the slow attempt.
  if (alpha || candidates[0].data.length > input.length / 2) {
    for (const adaptiveFiltering of [false, true]) candidates.push(await encode("png", { compressionLevel: 9, adaptiveFiltering }));
  }
  const best = candidates.reduce((a, b) => (b.data.length < a.data.length ? b : a));
  if (!resized && best.data.length > input.length * MIN_SAVING) {
    const ext = path.extname(name).toLowerCase();
    const mimeType = ext === ".png" ? "image/png" : "image/jpeg";
    return { data: input, width: meta.width, height: meta.height, ext, mimeType, alpha, kept: true };
  }
  return { ...best, alpha, kept: false };
}

const GLB_MAGIC = 0x46546c67;
const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;

export function readGlb(buf) {
  if (buf.length < 20 || buf.readUInt32LE(0) !== GLB_MAGIC || buf.readUInt32LE(4) !== 2) return null;
  let json;
  let bin;
  for (let at = 12; at + 8 <= buf.length; ) {
    const length = buf.readUInt32LE(at);
    const type = buf.readUInt32LE(at + 4);
    const chunk = buf.subarray(at + 8, at + 8 + length);
    if (type === JSON_CHUNK) json = JSON.parse(chunk.toString("utf8"));
    else if (type === BIN_CHUNK && !bin) bin = chunk;
    at += 8 + length;
  }
  return json ? { json, bin } : null;
}

export function writeGlb(json, bin) {
  const pad = (b, fill) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, fill)]);
  const chunk = (type, body) => {
    const head = Buffer.alloc(8);
    head.writeUInt32LE(body.length, 0);
    head.writeUInt32LE(type, 4);
    return Buffer.concat([head, body]);
  };
  const body = Buffer.concat([chunk(JSON_CHUNK, pad(Buffer.from(JSON.stringify(json)), 0x20)), chunk(BIN_CHUNK, pad(bin, 0))]);
  const head = Buffer.alloc(12);
  head.writeUInt32LE(GLB_MAGIC, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + body.length, 8);
  return Buffer.concat([head, body]);
}

/** A GLB with its big embedded textures re-encoded, or null when it is best shipped byte-for-byte. */
export async function optimizeGlb(buf, name) {
  const glb = readGlb(buf);
  if (!glb?.bin || glb.json.extensionsRequired?.length || glb.json.buffers?.length !== 1) return null;
  const { json, bin } = glb;
  const views = json.bufferViews ?? [];
  const dataViews = new Set((json.accessors ?? []).flatMap((a) => [a.bufferView, a.sparse?.indices.bufferView, a.sparse?.values.bufferView]));
  const kinds = imageKinds(json);
  const replaced = new Map();
  for (const [i, image] of (json.images ?? []).entries()) {
    const view = views[image.bufferView];
    if (!view || dataViews.has(image.bufferView) || view.byteLength < GLB_IMAGE_MIN_BYTES) continue;
    const start = view.byteOffset ?? 0;
    const out = await encodeTexture(bin.subarray(start, start + view.byteLength), image.name ?? `${name}#${i}`, kinds.get(i) ?? "color");
    if (out.kept) continue;
    replaced.set(image.bufferView, out.data);
    image.mimeType = out.mimeType;
  }
  if (!replaced.size) return null;
  // Repack view by view on 4-byte boundaries: accessor offsets are view-relative, so they stay valid.
  const parts = [];
  let offset = 0;
  for (const [i, view] of views.entries()) {
    const start = view.byteOffset ?? 0;
    const data = replaced.get(i) ?? bin.subarray(start, start + view.byteLength);
    const pad = (4 - (offset % 4)) % 4;
    parts.push(Buffer.alloc(pad), data);
    view.byteOffset = offset + pad;
    view.byteLength = data.length;
    offset += pad + data.length;
  }
  json.buffers[0].byteLength = offset;
  return writeGlb(json, Buffer.concat(parts));
}

const sha = (buf) => createHash("sha256").update(buf).digest("hex").slice(0, 16);
const extOf = (name) => path.extname(name).toLowerCase();
const isExternal = (uri) => typeof uri === "string" && !uri.startsWith("data:");

async function filesIn(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  return entries.filter((e) => e.isFile()).map((e) => e.name).sort();
}

async function sizeOf(dir, names) {
  const sizes = await Promise.all(names.map(async (n) => (await fs.stat(path.join(dir, n))).size));
  return sizes.reduce((a, b) => a + b, 0);
}

async function writeIfChanged(file, data) {
  const old = await fs.readFile(file).catch(() => null);
  if (old?.equals(data)) return false;
  await fs.writeFile(file, data);
  return true;
}

async function pool(items, limit, work) {
  let next = 0;
  const worker = async () => {
    while (next < items.length) await work(items[next++]);
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

/** Writes one pack; returns its manifest entry plus counters for the summary. */
async function optimizePack(pack, { src, out, force, previous, warn }) {
  const srcDir = path.join(src, pack);
  const outDir = path.join(out, pack);
  const names = await filesIn(srcDir);
  if (!names.length) throw new Error(`no files in ${srcDir}`);
  await fs.mkdir(outDir, { recursive: true });

  const gltfs = new Map();
  const kinds = new Map();
  for (const name of names.filter((n) => extOf(n) === ".gltf")) {
    const gltf = JSON.parse(await fs.readFile(path.join(srcDir, name), "utf8"));
    gltfs.set(name, gltf);
    for (const [i, kind] of imageKinds(gltf)) {
      const uri = gltf.images?.[i]?.uri;
      if (isExternal(uri)) kinds.set(decodeURIComponent(uri), stricter(kinds.get(decodeURIComponent(uri)), kind));
    }
  }

  const files = new Map();
  const written = new Set();
  const claim = (name) => {
    if (written.has(name)) throw new Error(`${pack}: two sources would write ${name}`);
    written.add(name);
  };
  const stats = { encoded: 0, cached: 0, glbOptimized: 0 };

  // Cached outputs are reused when source, recipe and the output on disk are all unchanged.
  const reuse = async (name, key) => {
    const prev = previous?.files?.[name];
    if (force || prev?.key !== key) return null;
    const data = await fs.readFile(path.join(outDir, prev.out)).catch(() => null);
    return data && sha(data) === prev.hash ? prev : null;
  };

  const textures = names.filter((n) => IMAGE_EXT.has(extOf(n)));
  const glbs = names.filter((n) => extOf(n) === ".glb");
  const stems = textures.map((n) => n.slice(0, -extOf(n).length));
  const clash = stems.find((s, i) => stems.indexOf(s) !== i);
  if (clash) throw new Error(`${pack}: several textures named ${clash}.*, their outputs would collide`);

  await pool(textures, CONCURRENCY, async (name) => {
    const input = await fs.readFile(path.join(srcDir, name));
    const kind = kinds.get(name) ?? kindFromName(name);
    const key = sha(JSON.stringify({ RECIPE, kind, src: sha(input) }));
    const cached = await reuse(name, key);
    if (cached) {
      stats.cached++;
      files.set(name, cached);
      return;
    }
    const enc = await encodeTexture(input, name, kind);
    const outName = enc.kept ? name : name.slice(0, -extOf(name).length) + enc.ext;
    await writeIfChanged(path.join(outDir, outName), enc.data);
    stats.encoded++;
    files.set(name, {
      out: outName, mimeType: enc.mimeType, kind, alpha: enc.alpha, width: enc.width, height: enc.height,
      srcBytes: input.length, outBytes: enc.data.length, key, hash: sha(enc.data),
    });
  });
  for (const name of textures) claim(files.get(name).out);

  for (const name of glbs) {
    const input = await fs.readFile(path.join(srcDir, name));
    const key = sha(JSON.stringify({ RECIPE, src: sha(input) }));
    const cached = await reuse(name, key);
    const data = cached ? null : ((await optimizeGlb(input, name)) ?? input);
    if (data) await writeIfChanged(path.join(outDir, name), data);
    const entry = cached ?? { out: name, srcBytes: input.length, outBytes: data.length, key, hash: sha(data) };
    if (entry.outBytes !== entry.srcBytes) stats.glbOptimized++;
    files.set(name, entry);
    claim(name);
  }

  for (const [name, gltf] of gltfs) {
    for (const image of gltf.images ?? []) {
      if (!isExternal(image.uri)) continue;
      const texture = files.get(decodeURIComponent(image.uri));
      if (!texture) {
        warn(`${pack}/${name}: image ${image.uri} is not in the pack, left as is`);
        continue;
      }
      image.uri = encodeURI(texture.out);
      image.mimeType = texture.mimeType;
    }
    for (const buffer of gltf.buffers ?? []) {
      if (isExternal(buffer.uri) && !names.includes(decodeURIComponent(buffer.uri))) warn(`${pack}/${name}: buffer ${buffer.uri} is not in the pack`);
    }
    await writeIfChanged(path.join(outDir, name), Buffer.from(JSON.stringify(gltf)));
    claim(name);
  }

  for (const name of names.filter((n) => !written.has(n) && !files.has(n))) {
    await writeIfChanged(path.join(outDir, name), await fs.readFile(path.join(srcDir, name)));
    claim(name);
  }

  for (const name of await filesIn(outDir)) {
    if (!written.has(name)) await fs.rm(path.join(outDir, name));
  }

  const textureOut = [...files.values()].filter((f) => f.kind);
  return {
    entry: {
      before: await sizeOf(srcDir, names),
      after: await sizeOf(outDir, [...written]),
      texturesBefore: textureOut.reduce((a, f) => a + f.srcBytes, 0),
      texturesAfter: textureOut.reduce((a, f) => a + f.outBytes, 0),
      files: Object.fromEntries([...files].sort(([a], [b]) => (a < b ? -1 : 1))),
    },
    count: names.length,
    stats,
  };
}

/** Licence files beside nested packs (kaykit/LICENSE-*.txt) travel with them. */
async function copyParentLicences(packs, { src, out }) {
  const parents = new Set(packs.map((p) => path.dirname(p)).filter((d) => d !== "."));
  for (const dir of parents) {
    for (const name of (await filesIn(path.join(src, dir))).filter((n) => /^licen[cs]e/i.test(n))) {
      await fs.mkdir(path.join(out, dir), { recursive: true });
      await writeIfChanged(path.join(out, dir, name), await fs.readFile(path.join(src, dir, name)));
    }
  }
}

const mib = (bytes) => `${(bytes / 1048576).toFixed(1)} MiB`;

function printTable(rows) {
  const header = ["pack", "files", "textures before", "textures after", "total before", "total after", "saved"];
  const line = (r) => [r.pack, String(r.count), mib(r.texturesBefore), mib(r.texturesAfter), mib(r.before), mib(r.after), `${Math.round((1 - r.after / r.before) * 100)}%`];
  const total = rows.reduce(
    (t, r) => ({ ...t, count: t.count + r.count, before: t.before + r.before, after: t.after + r.after, texturesBefore: t.texturesBefore + r.texturesBefore, texturesAfter: t.texturesAfter + r.texturesAfter }),
    { pack: "TOTAL", count: 0, before: 0, after: 0, texturesBefore: 0, texturesAfter: 0 },
  );
  const body = rows.map(line);
  const widths = header.map((_, c) => Math.max(...[header, ...body, line(total)].map((r) => r[c].length)));
  const fmt = (r) => r.map((cell, c) => (c === 0 ? cell.padEnd(widths[c]) : cell.padStart(widths[c]))).join("  ");
  const rule = widths.map((w) => "-".repeat(w)).join("  ");
  console.log([fmt(header), rule, ...body.map(fmt), rule, fmt(line(total))].join("\n"));
}

export async function main(argv = process.argv.slice(2)) {
  const option = (flag, fallback) => (argv.includes(flag) ? path.resolve(argv[argv.indexOf(flag) + 1]) : fallback);
  const src = option("--src", path.join(ROOT, "client/public/assets"));
  const out = option("--out", path.join(ROOT, "client/public/assets/opt"));
  const force = argv.includes("--force");
  if (PACKS.some((p) => path.join(src, p) === path.join(out, p))) throw new Error("--out must differ from --src");

  const manifestFile = path.join(out, "manifest.json");
  const previous = JSON.parse(await fs.readFile(manifestFile, "utf8").catch(() => "{}"));
  const warnings = [];
  const manifest = { generator: "scripts/optimize-assets.mjs", recipe: RECIPE, packs: {} };
  const rows = [];
  const started = Date.now();
  for (const pack of PACKS) {
    const { entry, count, stats } = await optimizePack(pack, { src, out, force, previous: previous.packs?.[pack], warn: (w) => warnings.push(w) });
    manifest.packs[pack] = entry;
    rows.push({ pack, count, ...entry });
    const glbNote = stats.glbOptimized ? `, ${stats.glbOptimized} .glb re-encoded` : "";
    console.log(`${pack}: ${stats.encoded} textures encoded, ${stats.cached} unchanged${glbNote}`);
  }
  await copyParentLicences(PACKS, { src, out });
  await writeIfChanged(manifestFile, Buffer.from(`${JSON.stringify(manifest, null, 1)}\n`));
  console.log();
  printTable(rows);
  for (const w of warnings) console.warn(`warning: ${w}`);
  console.log(`\n${path.relative(ROOT, out) || out}/ written in ${((Date.now() - started) / 1000).toFixed(1)} s`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
