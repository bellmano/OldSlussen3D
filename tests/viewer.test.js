import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { vi, test, expect, beforeEach, afterEach } from "vitest";
import { createPanorama } from "../src/panorama.js";

vi.mock("../src/panorama.js", () => ({ createPanorama: vi.fn() }));
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const get = (selector) => document.querySelector(selector);
const all = (selector) => [...document.querySelectorAll(selector)];
const click = (selector) => get(selector).click();
const frame = () => vi.advanceTimersByTime(16);
const key = (code, options = {}) =>
  window.dispatchEvent(
    new window.KeyboardEvent("keydown", { code, ...options }),
  );
const draw = vi.fn();
const load = vi.fn();
const preload = vi.fn();
const start = () => import("../src/script.js");
function go(hash) {
  history.replaceState(null, "", "#" + hash);
  window.dispatchEvent(new window.Event("hashchange"));
  frame();
}
function resize(width, height) {
  vi.stubGlobal("innerWidth", width);
  vi.stubGlobal("innerHeight", height);
  window.dispatchEvent(new window.Event("resize"));
  frame();
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  const { window } = new JSDOM(html, {
    url: "https://gamlaslussen.se/#011",
    pretendToBeVisual: true,
  });
  for (const name of [
    "window",
    "document",
    "history",
    "location",
    "Option",
    "innerWidth",
    "innerHeight",
  ])
    vi.stubGlobal(name, window[name]);
  vi.stubGlobal("requestAnimationFrame", (fn) => setTimeout(fn, 16));
  get("footer").getBoundingClientRect = () => ({ top: innerHeight - 60 });
  get("#panel").showModal = () => {
    get("#panel").open = true;
  };
  get("#panel").close = () => {
    get("#panel").open = false;
  };
  get("#options").matches = () => false;
  get("#options").hidePopover = vi.fn();
  get("#view").setPointerCapture = vi.fn();
  load.mockImplementation((_, ready) => ready());
  createPanorama.mockReturnValue({ draw, load, preload });
});
afterEach(() => {
  window.close();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

const positionKey = "oldslussen3d.lastScene";

test("A visit without a link resumes even an excavation panorama", async () => {
  history.replaceState(null, "", "/");
  window.localStorage.setItem(positionKey, "030");
  await start();
  expect(location.hash).toBe("#030");
  expect(document.title).toBe("Gamla Slussen 3D");
});

test("Direct links and navigation update the saved panorama", async () => {
  window.localStorage.setItem(positionKey, "030");
  await start();
  expect(window.localStorage.getItem(positionKey)).toBe("011");
  expect(document.title).toBe(get("#name").textContent + " - Gamla Slussen 3D");
  go("030");
  expect(window.localStorage.getItem(positionKey)).toBe("030");
});

test("Random starts skip excavation scenes when storage is blocked", async () => {
  vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
    throw new Error("blocked");
  });
  history.replaceState(null, "", "/");
  const random = vi.spyOn(Math, "random").mockReturnValue(0);
  await start();
  const starts = new Set();
  expect(document.title).toBe("Gamla Slussen 3D");
  expect(get("h1").textContent).toBe(document.title);
  for (let i = 0; i < 62; i++) {
    random.mockReturnValue((i + 0.5) / 62);
    go("");
    starts.add(location.hash);
  }
  expect(starts.size).toBe(62);
  for (const hash of ["#026", "#028", "#029", "#030"])
    expect(starts.has(hash)).toBe(false);
});

test("Only the preferred exit of the settled panorama is preloaded", async () => {
  await start();
  go("013");
  go("011");
  vi.advanceTimersByTime(350);
  expect(preload).toHaveBeenCalledOnce();
  expect(preload.mock.calls[0][0].id).toBe("003");
  go("013");
  click("#map");
  vi.advanceTimersByTime(350);
  expect(preload).toHaveBeenCalledOnce();
});

test("Place search combines route, year and text and opens the selected view", async () => {
  await start();
  expect(location.hash).toBe("#011");
  click("#all");
  const input = get(".filters input");
  expect(document.activeElement).toBe(input);
  expect(all(".tile")).toHaveLength(66);
  const [route, year] = all(".filters select");
  route.selectedIndex = 1;
  route.onchange();
  expect(all(".tile").length).toBeLessThan(66);
  year.value = "2014";
  year.onchange();
  input.value = " SW013 ";
  input.oninput();
  expect(get(".filters output").textContent).toBe("1 av 66");
  click(".tile");
  expect(location.hash).toBe("#013");
  expect(get("#panel").open).toBe(false);
  resize(390, 844);
  key("KeyB");
  get(".filters input").value = "missing";
  get(".filters input").oninput();
  expect(get(".tiles").textContent).toContain("Inga träffar");
});

test("Map tabs, previews and excavation buttons navigate to the correct scene", async () => {
  await start();
  click("#map");
  expect(get(".pin.active i").style.transform).toContain("rotate");
  const tabs = all(".mapTabs button");
  for (const [index, count] of [14, 23, 25].entries()) {
    tabs[index].click();
    expect(all(".pin")).toHaveLength(count);
    expect(tabs[index].getAttribute("aria-pressed")).toBe("true");
  }
  const pin = all(".pin")[1];
  pin.focus();
  expect(pin.title).toContain(get(".mapCard strong").textContent);
  click('.unknown [aria-label^="SW030 "]');
  expect(location.hash).toBe("#030");
  key("KeyM");
  expect(get(".mapCard small").textContent).toContain("SW030");
  expect(all(".unknown button")).toHaveLength(4);
  click('.pin[aria-label^="SW011 "]');
  expect(location.hash).toBe("#011");
});

test("Photo archive filters nearby photos, wraps navigation and links to panoramas", async () => {
  await start();
  click("#archive");
  const nearby = all(".tile").length;
  expect(nearby).toBeGreaterThan(0);
  click(".actions button");
  expect(all(".tile")).toHaveLength(16);
  all(".tile")[8].click();
  expect(all(".tile")).toHaveLength(0);
  click(".actions button");
  click(".actions button:last-child");
  expect(all(".tile")).toHaveLength(nearby);
  click(".actions button");
  click(".tile");
  const title = get("#dialogTitle").textContent;
  click(".record");
  expect(get(".record").classList.contains("zoom")).toBe(true);
  click(".actions button:nth-child(2)");
  expect(get(".actions").textContent).toContain("16 / 16");
  click(".actions button:last-child");
  expect(get("#dialogTitle").textContent).toBe(title);
  click(".tile");
  expect(location.hash).toBe("#002");
  go("030");
  click("#archive");
  expect(all(".tile")).toHaveLength(16);
  expect(get(".actions button")).toBeNull();
});

test("Arrows turn before moving, label jumps and handle stacked exits and dead ends", async () => {
  await start();
  go("011,0.41,0,1.54");
  click(".way.best");
  expect(location.hash).toBe("#013");
  frame();
  expect(draw.mock.lastCall[0].yaw).toBeCloseTo(0.41);
  go("016,0.7,0,1.54");
  expect(get(".way.best em").textContent).toBe("Bildhopp · Till 2016");
  const exits = all(".way:not([hidden])");
  expect(exits).toHaveLength(2);
  expect(exits[0].style.top).not.toBe(exits[1].style.top);
  resize(844, 215);
  expect(all(".way:not([hidden])")).toHaveLength(1);
  resize(1280, 800);
  go("016,-2.43,0,1.54");
  click(".way.best");
  expect(location.hash).toBe("#031");
  go("014");
  click(".way.turn");
  frame();
  expect(location.hash).toBe("#014");
  click(".way.best");
  expect(location.hash).toBe("#015");
  go("030,-0.4,0,0.37");
  click(".way.turn");
  frame();
  expect(location.hash).toContain("#030,");
  expect(get(".way.best").classList.contains("turn")).toBe(false);
  go("030,0.58,0,1.54");
  click(".way.best");
  expect(location.hash).toBe("#029");
});

test("Dragging, pinching and zooming respect the partial panorama boundaries", async () => {
  await start();
  frame();
  const canvas = get("#view");
  const pointer = (pointerId, clientX, clientY = 0) => ({
    pointerId,
    clientX,
    clientY,
  });
  const camera = () => {
    frame();
    return draw.mock.lastCall[0];
  };
  canvas.onpointerdown(pointer(1, 0));
  canvas.onpointermove(pointer(1, 100));
  expect(camera().yaw).toBeLessThan(2.45);
  canvas.onpointerdown(pointer(2, 200));
  canvas.onpointermove(pointer(2, 300));
  expect(camera().scale).toBeCloseTo(Math.tan(1.14 / 2));
  canvas.onpointerdown(pointer(3, 10));
  canvas.onpointermove(pointer(3, 20));
  canvas.onpointerup(pointer(3, 20));
  window.dispatchEvent(new window.Event("blur"));
  canvas.onpointermove(pointer(1, 500));
  const wheel = new window.WheelEvent("wheel", {
    deltaY: 500,
    cancelable: true,
  });
  canvas.dispatchEvent(wheel);
  expect(wheel.defaultPrevented).toBe(true);
  expect(camera().scale).toBeCloseTo(Math.tan(1.39 / 2));
  canvas.ondblclick();
  expect(camera().scale).toBeCloseTo(Math.tan(0.69 / 2));
  canvas.ondblclick();
  expect(camera().scale).toBeCloseTo(Math.tan(1.39 / 2));
  expect(
    canvas.dispatchEvent(new window.Event("contextmenu", { cancelable: true })),
  ).toBe(false);
  go("030,2,2,3");
  expect(camera().pitch).toBe(0.25);
  expect(camera().yaw).toBeCloseTo(1.91 - 1.85 / 2);
});

test("Shortcuts respect dialogs and modifiers, and fullscreen errors expire", async () => {
  await start();
  key("PageDown", { repeat: true });
  key("PageDown", { ctrlKey: true });
  expect(location.hash).toBe("#011");
  key("PageDown");
  expect(location.hash).toBe("#013");
  key("PageUp");
  expect(location.hash).toBe("#011");
  key("KeyH");
  frame();
  expect(document.body.classList.contains("clean")).toBe(true);
  key("Escape");
  expect(document.body.classList.contains("clean")).toBe(false);
  click("#options .creator");
  expect(get("#options").hidePopover).not.toHaveBeenCalled();
  click("#info");
  expect(get("#options").hidePopover).toHaveBeenCalledOnce();
  key("PageDown");
  expect(location.hash).toBe("#011");
  click("#close");
  key("KeyI");
  const panel = get("#panel");
  expect(get("#dialogTitle").textContent).toBe("Om Gamla Slussen 3D");
  panel.click();
  expect(panel.open).toBe(true);
  panel.dispatchEvent(new window.MouseEvent("click", { clientY: 100 }));
  expect(panel.open).toBe(false);
  key("KeyF");
  expect(get("#status").textContent).toContain("Helskärm");
  vi.advanceTimersByTime(2700);
  expect(get("#status").hidden).toBe(true);
  Object.defineProperty(document, "fullscreenEnabled", { value: true });
  document.documentElement.requestFullscreen = vi.fn().mockResolvedValue();
  click("#full");
  expect(document.documentElement.requestFullscreen).toHaveBeenCalledOnce();
  Object.defineProperty(document, "fullscreenElement", {
    value: document.documentElement,
  });
  document.exitFullscreen = vi.fn().mockResolvedValue();
  key("KeyF");
  expect(document.exitFullscreen).toHaveBeenCalledOnce();
});

test("Slow loading, missing previews and context recovery show the right status", async () => {
  load.mockImplementationOnce(() => {});
  await start();
  resize(800, 600);
  expect(draw).not.toHaveBeenCalled();
  vi.advanceTimersByTime(450);
  const status = get("#status");
  expect(status.textContent).toContain("Läser in");
  const [, ready, fail] = load.mock.lastCall;
  ready();
  ready();
  frame();
  fail("offline", true);
  expect(status.textContent).toContain("mindre bild");
  vi.advanceTimersByTime(4500);
  expect(status.hidden).toBe(true);
  load.mockImplementationOnce((_, __, reject) => reject("missing", false));
  key("PageDown");
  expect(status.textContent).toBe("missing");
  const canvas = get("#view");
  canvas.dispatchEvent(new window.Event("webglcontextlost"));
  expect(status.textContent).toContain("Återställer");
  canvas.dispatchEvent(new window.Event("webglcontextrestored"));
  frame();
  expect(createPanorama).toHaveBeenCalledTimes(2);
  expect(status.hidden).toBe(true);
  expect(location.hash).toBe("#013");
});

test("Startup errors stay visible when the renderer cannot initialize", async () => {
  const error = new Error("WebGL error");
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  createPanorama.mockImplementationOnce(() => {
    throw error;
  });
  await start();
  expect(log).toHaveBeenCalledWith(error);
  expect(get("#status").textContent).toBe(error.message);
});
