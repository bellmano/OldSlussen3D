import { panoramaPath } from "./imagePaths.js";
import fs from "node:fs";
import sharp from "sharp";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { routes } from "../database/routes.js";
import views from "../database/views.json" with { type: "json" };

// Keep source JPEGs outside the repository. CLI arguments never supply paths.
const input = fileURLToPath(
  new URL("../../OldSlussen3D-originals", import.meta.url),
);
const args = process.argv.slice(2);
if (args.length > 1 || (args.length === 1 && args[0] !== "--originals")) {
  throw new Error("Usage: node src/images.js [--originals]");
}

function sourceImages() {
  const folder = fs.lstatSync(input, { throwIfNoEntry: false });
  if (!folder?.isDirectory() || folder.isSymbolicLink()) {
    throw new Error("Expected a regular directory: " + input);
  }
  return fs
    .readdirSync(input, { withFileTypes: true })
    .filter(
      (entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".jpg"),
    );
}

const originals = args.length ? sourceImages() : [];
process.chdir(fileURLToPath(new URL("../", import.meta.url)));
for (const size of [8192, 4096, 1536, "thumbnails"])
  fs.mkdirSync("img/panoramas/" + size, { recursive: true });

for (const { name } of originals) {
  const id = /^sw(\d{3}[ab]?)(?!\d)/i.exec(name)?.[1]?.toLowerCase();
  if (!id || !Object.hasOwn(views, id)) continue;
  for (const [w, q] of [
    [8192, 91],
    [4096, 87],
    [1536, 81],
  ]) {
    const file = panoramaPath(id, w);
    if (fs.existsSync(file)) continue;
    await sharp(w === 8192 ? join(input, name) : panoramaPath(id, 8192), {
      limitInputPixels: false,
    })
      .resize(w, w / 2, { fit: "fill" })
      .jpeg({ quality: q })
      .toFile(file);
  }
  console.log(id);
}

const records = routes.flatMap(([, group]) => group);
if (records.length !== 66)
  throw new Error("Fel antal panoraman: " + records.length);
const tau = 2 * Math.PI;
for (const [n, , start] of records) {
  const id = String(n).padStart(3, "0");
  if (!Object.hasOwn(views, id)) throw new Error(id);
  const {
    data,
    info: { width: w, height: h },
  } = await sharp(panoramaPath(id, 1536))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const width = 400,
    height = 236,
    out = Buffer.alloc(width * height * 3);
  const pitch = id === "011" ? -0.077 : -0.036;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const u = (x - width / 2) / 224,
        v = (height / 2 - y) / 224;
      const forward = Math.cos(pitch) - v * Math.sin(pitch),
        up = Math.sin(pitch) + v * Math.cos(pitch);
      const a = Math.atan2(u, forward) / tau + start;
      const b = 0.5 - Math.atan2(up, Math.hypot(u, forward)) / Math.PI;
      const from = 3 * (Math.floor(b * h) * w + (Math.floor((a + 1) * w) % w)),
        to = (y * width + x) * 3;
      for (let k = 0; k < 3; k++) out[to + k] = data[from + k];
    }
  await sharp(out, { raw: { width, height, channels: 3 } })
    .jpeg({ quality: 87 })
    .toFile(panoramaPath(id, "thumbnails"));
}
