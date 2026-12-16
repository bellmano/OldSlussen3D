import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { defineConfig } from "vitest/config";
import archive from "./database/archive.json" with { type: "json" };
import views from "./database/views.json" with { type: "json" };
import { archivePath, panoramaPath } from "./src/imagePaths.js";

const localFolders = ["**/.local/**", "**/assets/**"];
const fontLicenses = ["Barlow-LICENSE.txt", "DM-Sans-LICENSE.txt"];

// Vite cannot discover image URLs that the viewer constructs at runtime.
const images = [
  "img/graphics/oversikt.svg",
  ...Object.keys(views).flatMap((id) =>
    [1536, 4096, 8192, "thumbnails"].map((size) => panoramaPath(id, size)),
  ),
  ...archive.flatMap(({ id }) => [
    archivePath(id, "photos"),
    archivePath(id, "thumbnails"),
  ]),
];

const copyViewerAssets = {
  name: "slussen-assets",
  apply: "build",
  writeBundle({ dir }) {
    for (const file of images) {
      const target = join(dir, file);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(file, target);
    }

    for (const file of fontLicenses) {
      copyFileSync(join("src/font", file), join(dir, file));
    }
  },
};

export default defineConfig({
  base: "./",
  publicDir: false,
  appType: "mpa",
  server: {
    host: "127.0.0.1",
    watch: { ignored: localFolders },
    fs: {
      // Keep Vite's default exclusions alongside the local source archives.
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        ...localFolders,
        "**/*.{las,laz,zip}",
      ],
    },
  },
  plugins: [copyViewerAssets],
  test: {
    include: ["tests/**/*.test.js"],
    coverage: {
      provider: "istanbul",
      reporter: ["text", "lcov", "html"],
      include: ["src/**/*.js"],
      exclude: ["src/images.js"],
    },
  },
});
