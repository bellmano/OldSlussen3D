import { panoramaPath } from "./imagePaths.js";
import fs from "node:fs";
import sharp from "sharp";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { routes } from "../database/routes.js";
import views from "../database/views.json" with { type: "json" };

// Pass a directory of source JPEGs to generate missing panorama sizes.
const input = process.argv[2] && resolve(process.argv[2]);
process.chdir(fileURLToPath(new URL("../", import.meta.url)));
for (const size of [8192, 4096, 1536, "thumbnails"])
  fs.mkdirSync("img/panoramas/" + size, { recursive: true });
const original = input
  ? fs.readdirSync(input).filter((n) => /^sw\d+.*\.jpg$/i.test(n))
  : [];
for (const name of original) {
  const id = name.match(/^sw(\d+[ab]?)/i)[1];
  if (!Object.hasOwn(views, id)) continue;
  for (const [w, q] of [
    [8192, 91],
    [4096, 87],
    [1536, 81],
  ]) {
    const file = panoramaPath(id, w);
    if (fs.existsSync(file)) continue;
    await sharp(w === 8192 ? input + "/" + name : panoramaPath(id, 8192), {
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
  throw Error("Fel antal panoraman: " + records.length);
const tau = 2 * Math.PI;
for (const [n, title, start] of records) {
  const id = String(n).padStart(3, "0");
  const v = views[id];
  if (!v) throw Error(id);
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
