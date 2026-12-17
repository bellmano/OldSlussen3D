import { panoramaPath, archivePath } from "../src/imagePaths.js";
import { test, expect } from "vitest";
import sharp from "sharp";
import { scenes, byId } from "../src/scenes.js";
import { mapLevel, mapPosition } from "../src/map.js";
import views from "../database/views.json" with { type: "json" };
import archive from "../database/archive.json" with { type: "json" };

test("All 66 panoramas have unique IDs and bidirectional links", () => {
  expect(scenes).toHaveLength(66);
  expect([...byId.keys()].sort()).toEqual(Object.keys(views).sort());
  expect(scenes.flatMap((s) => s.links)).toHaveLength(152);
  for (const scene of scenes) {
    expect(Number.isFinite(scene.yaw)).toBe(true);
    expect(new Set(scene.links.map((link) => link.to)).size).toBe(
      scene.links.length,
    );
    for (const { to, bearing, gap } of scene.links) {
      expect(Number.isFinite(bearing)).toBe(true);
      expect(to).not.toBe(scene);
      expect(to.links.find((link) => link.to === scene)?.gap).toBe(gap);
    }
  }
});
test("The main walk, northern quay and excavation form three separate networks", () => {
  const seen = new Set();
  for (const [start, count] of [
    ["011", 58],
    ["055", 4],
    ["026", 4],
  ]) {
    const area = new Set([byId.get(start)]);
    for (const scene of area) {
      expect(seen.has(scene)).toBe(false);
      seen.add(scene);
      for (const link of scene.links) area.add(link.to);
    }
    expect(area.size).toBe(count);
  }
  expect(seen.size).toBe(scenes.length);
});
test("The map shows 24 scan-based positions and 38 estimated positions", () => {
  expect(scenes.filter((s) => s.p)).toHaveLength(24);
  expect(
    scenes
      .filter((s) => mapLevel(s) === -1)
      .map((s) => s.id)
      .sort(),
  ).toEqual(["026", "028", "029", "030"]);
  for (const scene of scenes.filter((s) => mapLevel(s) !== -1)) {
    const [x, y] = mapPosition(scene);
    expect([0, 1, 2]).toContain(mapLevel(scene));
    expect(x).toBeGreaterThanOrEqual(90);
    expect(x).toBeLessThanOrEqual(1520);
    expect(y).toBeGreaterThanOrEqual(115);
    expect(y).toBeLessThanOrEqual(1465);
  }
});
test("All panoramas have the expected dimensions in all four image sizes", async () => {
  for (const { id } of scenes) {
    for (const [folder, width, height] of [
      ["thumbnails", 400, 236],
      [1536, 1536, 768],
      [4096, 4096, 2048],
      [8192, 8192, 4096],
    ]) {
      const path = panoramaPath(id, folder);
      const image = await sharp(path).metadata();
      expect(image, path).toMatchObject({
        width,
        height,
        format: "jpeg",
      });
    }
  }
});
test("The archive contains 16 unique photos with thumbnails", async () => {
  expect(archive).toHaveLength(16);
  expect(new Set(archive.map((item) => item.id)).size).toBe(16);
  for (const { id, url } of archive) {
    expect(new URL(url).hostname).toBe("commons.wikimedia.org");
    for (const folder of ["photos", "thumbnails"]) {
      const image = await sharp(archivePath(id, folder)).metadata();
      expect(image.format).toBe("jpeg");
    }
  }
});
