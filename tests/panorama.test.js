import { test, expect, vi, beforeEach, afterEach } from "vitest";
import { createPanorama } from "../src/panorama.js";

const first = { id: "011", uv: [0, 0, 0, 0] };
const next = { id: "013", uv: [0.5, 0, 0, 0] };
const view = { yaw: 0, pitch: 0, scale: 1 };
const ready = vi.fn(),
  failed = vi.fn(),
  refresh = vi.fn();
const bitmap = () => ({ close: vi.fn() });
const response = () => ({ ok: true, blob: async () => new Blob() });

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", vi.fn(response));
  vi.stubGlobal("createImageBitmap", vi.fn(bitmap));
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: false })),
  );
  vi.stubGlobal("devicePixelRatio", 3);
  vi.stubGlobal("innerWidth", 800);
  vi.stubGlobal("innerHeight", 600);
  vi.spyOn(performance, "now").mockReturnValue(0);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function webgl(limit) {
  const gl = {
    NO_ERROR: 0,
    getError: vi.fn(() => 0),
    getParameter: () => limit,
    getShaderParameter: () => true,
    getProgramParameter: () => true,
    getShaderInfoLog: () => "compile error",
    getProgramInfoLog: () => "link error",
    createTexture: () => ({}),
    getUniformLocation: (_, name) => name,
  };
  for (const method of [
    "createProgram",
    "createShader",
    "shaderSource",
    "compileShader",
    "attachShader",
    "linkProgram",
    "useProgram",
    "enable",
    "blendFunc",
    "bindTexture",
    "texParameteri",
    "texImage2D",
    "generateMipmap",
    "deleteTexture",
    "uniformMatrix3fv",
    "uniform4fv",
    "uniform2f",
    "uniform1f",
    "viewport",
    "drawArrays",
  ])
    gl[method] = vi.fn();
  return gl;
}
function viewer(gl, flat) {
  return createPanorama(
    { getContext: (type) => (type === "webgl2" ? gl : flat) },
    refresh,
  );
}

test("An in-flight preview is shared with the click and full resolution still loads", async () => {
  const panorama = viewer(webgl(8192));
  const pending = Promise.withResolvers();
  fetch.mockReturnValueOnce(pending.promise);
  panorama.preload(next);
  expect(fetch.mock.calls[0][1].priority).toBe("low");
  const loading = panorama.load(next, ready, failed);
  pending.resolve(response());
  await loading;
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    "img/panoramas/1536/sw013.jpg",
    "img/panoramas/8192/sw013.jpg",
  ]);
  expect(ready).toHaveBeenCalledTimes(2);
});

test("Unused previews are cancelled, failures retry on demand and data saver skips preloading", async () => {
  const panorama = viewer(webgl(2048));
  panorama.preload(first);
  await panorama.load(next, ready, failed);
  expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
  fetch.mockRejectedValueOnce(new Error("offline"));
  panorama.preload(first);
  await panorama.load(first, ready, failed);
  expect(ready).toHaveBeenCalledTimes(2);
  expect(failed).not.toHaveBeenCalled();
  vi.stubGlobal("navigator", { connection: { saveData: true } });
  panorama.preload(next);
  vi.stubGlobal("navigator", { connection: { effectiveType: "2g" } });
  panorama.preload(next);
  expect(fetch).toHaveBeenCalledTimes(4);
});

test("Shader compilation and linking failures include the driver message", () => {
  const gl = webgl(8192);
  gl.getProgramParameter = () => false;
  expect(() => viewer(gl)).toThrow("link error");
  gl.getShaderParameter = () => false;
  expect(() => viewer(gl)).toThrow("compile error");
});

test("WebGL retries a failed 8K upload at 4K and releases replaced textures", async () => {
  const gl = webgl(8192);
  gl.getError.mockReturnValueOnce(0).mockReturnValueOnce(1);
  const panorama = viewer(gl);
  panorama.draw(view);
  expect(gl.drawArrays).not.toHaveBeenCalled();
  await panorama.load(first, ready, failed);
  expect(fetch.mock.calls.map(([url]) => url)).toEqual(
    [1536, 8192, 4096].map((size) => "img/panoramas/" + size + "/sw011.jpg"),
  );
  expect(ready).toHaveBeenCalledTimes(2);
  expect(failed).not.toHaveBeenCalled();
  expect(gl.deleteTexture).toHaveBeenCalledTimes(2);
  panorama.draw(view);
  expect(gl.viewport).toHaveBeenCalledWith(0, 0, 1600, 1200);
  expect(gl.uniform4fv).toHaveBeenCalledWith("uv", first.uv);
  expect(gl.drawArrays).toHaveBeenCalledOnce();
});

test("Small textures use previews and reduced motion skips the transition", async () => {
  const gl = webgl(2048);
  const panorama = viewer(gl);
  await panorama.load(first, ready, failed);
  await panorama.load(next, ready, failed);
  expect(fetch).toHaveBeenCalledTimes(2);
  panorama.draw(view);
  expect(gl.uniform1f).toHaveBeenLastCalledWith("opacity", 0);
  matchMedia.mockReturnValue({ matches: true });
  panorama.draw(view);
  expect(gl.uniform1f).toHaveBeenLastCalledWith("opacity", 1);
  expect(gl.deleteTexture).toHaveBeenCalledOnce();
});

test("Canvas fallback wraps the image and fades between views over 270 ms", async () => {
  const flat = { drawImage: vi.fn() };
  const panorama = viewer(null, flat);
  await panorama.load(first, ready, failed);
  panorama.draw(view);
  expect(flat.drawImage).toHaveBeenCalledTimes(3);
  const old = flat.drawImage.mock.calls[0][0];
  await panorama.load(next, ready, failed);
  performance.now.mockReturnValue(135);
  panorama.draw({ ...view, yaw: 1 });
  expect(flat.globalAlpha).toBe(0.5);
  expect(flat.drawImage).toHaveBeenCalledTimes(9);
  expect(old.close).not.toHaveBeenCalled();
  performance.now.mockReturnValue(270);
  panorama.draw(view);
  expect(old.close).toHaveBeenCalledOnce();
  expect(flat.globalAlpha).toBe(1);
});

test("Loading failures distinguish a missing panorama from a usable preview", async () => {
  const panorama = viewer(webgl(4096));
  fetch.mockResolvedValueOnce({ ok: false });
  await panorama.load(first, ready, failed);
  expect(failed).toHaveBeenCalledWith(
    expect.stringContaining("sw011.jpg"),
    false,
  );
  fetch
    .mockResolvedValueOnce(response())
    .mockRejectedValueOnce(new Error("offline"));
  await panorama.load(next, ready, failed);
  expect(failed).toHaveBeenLastCalledWith("offline", true);
  expect(ready).toHaveBeenCalledOnce();
});

test("Superseded requests cannot display stale images or report late errors", async () => {
  const panorama = viewer(webgl(2048));
  const stale = bitmap();
  const decoding = Promise.withResolvers();
  const started = Promise.withResolvers();
  createImageBitmap.mockImplementationOnce(() => {
    started.resolve();
    return decoding.promise;
  });
  const slow = panorama.load(first, ready, failed);
  await started.promise;
  fetch.mockRejectedValueOnce(new Error("aborted"));
  const aborted = panorama.load(first, ready, failed);
  const outdated = panorama.load(first, ready, failed);
  await panorama.load(next, ready, failed);
  decoding.resolve(stale);
  await Promise.all([slow, aborted, outdated]);
  expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
  expect(stale.close).toHaveBeenCalledOnce();
  expect(ready).toHaveBeenCalledOnce();
  expect(failed).not.toHaveBeenCalled();
});
