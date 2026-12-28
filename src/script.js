import { archivePath, panoramaPath } from "./imagePaths.js";
import archive from "../database/archive.json";
import { routes as groups } from "../database/routes.js";
import { scenes, byId, idFor, wrap } from "./scenes.js";
import { createPanorama } from "./panorama.js";
import { renderMap } from "./map.js";
const $ = (id) => document.getElementById(id);
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const icons = {
  menu: "M4 6h16M4 12h16M4 18h16",
  grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  map: "M3 5l6-3 6 3 6-3v17l-6 3-6-3-6 3z M9 2v17 M15 5v17",
  photo: "M2 7h5l2-3h6l2 3h5v13H2z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  info: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 11v6 M12 7v.5",
  close: "M5 5l14 14 M19 5L5 19",
  full: "M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6",
  eye: "M2 12Q12 -3 22 12Q12 27 2 12z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  hide: "M2 12Q12 -3 22 12Q12 27 2 12z M3 3l18 18",
  arrow: "M4 16l8-8 8 8",
};
function svg(key) {
  return (
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' +
    (key === "arrow" ? 3.6 : 1.75) +
    '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    icons[key] +
    '"/></svg>'
  );
}
for (const btn of document.querySelectorAll("[data-icon]")) {
  btn.setAttribute("aria-label", btn.title);
  btn.insertAdjacentHTML("afterbegin", svg(btn.dataset.icon));
}
const canvas = $("view"),
  panel = $("panel"),
  content = $("content"),
  options = $("options");
const pointers = new Map();
let scene,
  viewer,
  yaw,
  pitch,
  fov,
  loaded = false,
  actions = [],
  pending = 0,
  preloadTimer,
  noticeTimer;
function notice(message, ms = 2700) {
  clearTimeout(noticeTimer);
  $("status").textContent = message;
  $("status").hidden = !message;
  if (ms && message) noticeTimer = setTimeout(() => notice(""), ms);
}
function button(title, fn, cls = "") {
  const b = document.createElement("button");
  b.textContent = title;
  b.className = cls;
  b.onclick = fn;
  return b;
}
function refresh() {
  if (!pending) pending = requestAnimationFrame(frame);
}
function viewSize() {
  return Math.tan(fov / 2) * Math.min(1, (1.04 * innerWidth) / innerHeight);
}
function constrain() {
  const scale = viewSize(),
    vertical = Math.atan((scale * innerHeight) / innerWidth);
  const lower = +scene.id <= 15 ? 0.748 : 0.835;
  const maxDown = (lower - 0.5) * Math.PI;
  pitch = clamp(
    pitch,
    Math.min(0, vertical - maxDown + 0.016),
    1.52 - vertical,
  );
  // The centre of SW030 is a missing sector. Never pan across the black mask.
  if (scene.id === "030") {
    const half = Math.atan(scale);
    yaw = clamp(yaw, -1.92 + half, 1.91 - half);
    pitch = clamp(pitch, -0.22, 0.25);
  } else yaw = wrap(yaw);
}
function frame() {
  pending = 0;
  if (!scene || !viewer || !loaded) return;
  constrain();
  viewer.draw({ yaw, pitch, scale: viewSize() });
  if (!document.body.classList.contains("clean")) positionArrows();
}
function order() {
  return actions
    .map((a) => ({ ...a, diff: wrap(a.bearing - yaw) }))
    .sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff));
}
function visibleAngle() {
  return Math.atan(viewSize());
}
function arrowTip(outside, gap, to) {
  if (outside) return "Vrid vyn";
  const parts = [];
  if (gap) parts.push("Bildhopp");
  if (scene.year !== to.year) parts.push("Till " + to.year);
  return parts.join(" · ");
}
function arrowStep(width, height) {
  if (height < 520) return 40;
  return width < 600 ? 94 : 83;
}
function positionArrows() {
  const used = [],
    width = innerWidth,
    height = innerHeight;
  const half = visibleAngle();
  const step = arrowStep(width, height);
  const footer = document.querySelector("footer").getBoundingClientRect().top;
  const base = clamp(
    height * 0.704 + (Math.tan(pitch) * width) / (2 * viewSize()),
    height * 0.33,
    footer - (height < 520 ? 27 : 94),
  );
  for (const [i, { btn, diff, to, gap }] of order().entries()) {
    const outside = Math.abs(diff) > half;
    btn.hidden = i > 0 && outside;
    if (btn.hidden) continue;
    // Project in the same perspective as the panorama. When all exits
    // are off screen, the edge control turns the camera in place.
    const at = outside ? Math.sign(diff) : Math.tan(diff) / viewSize();
    let x = width * (0.5 + clamp(0.5 * at, -0.38, 0.38)),
      y = base - 18 * (1 - Math.abs(at));
    while (
      used.some(
        (p) =>
          Math.abs(p.x - x) < Math.min(218, width * 0.33) &&
          Math.abs(p.y - y) < step - 1,
      )
    )
      y -= step;
    if (y < 90) {
      btn.hidden = true;
      continue;
    }
    used.push({ x, y });
    btn.style.left = x + "px";
    btn.style.top = y + "px";
    btn.classList.toggle("best", i === 0);
    btn.classList.toggle("turn", outside);
    const tip = arrowTip(outside, gap, to);
    const note = btn.querySelector("em");
    if (note.textContent !== tip) note.textContent = tip;
    note.hidden = !tip;
    btn.querySelector("svg").style.transform =
      "rotate(" + (outside ? (Math.sign(diff) * Math.PI) / 2 : diff) + "rad)";
  }
}
function arrival(from, target) {
  if (from.p && target.p) return { yaw, pitch, fov };
  // Look away from the passage we just came through. At a bend
  // keep the next opening in frame instead of facing a wall.
  const back = target.links.find((l) => l.to === from);
  let direction = wrap(back.bearing + Math.PI);
  const ahead = target.links
    .filter((l) => l !== back)
    .sort(
      (a, b) =>
        Math.abs(wrap(a.bearing - direction)) -
        Math.abs(wrap(b.bearing - direction)),
    )[0];
  if (ahead && Math.abs(wrap(ahead.bearing - direction)) > 0.32)
    direction = ahead.bearing;
  if (!ahead) direction = target.yaw;
  return { yaw: direction, pitch: clamp(pitch, -0.25, 0.25), fov };
}
function advance(link) {
  const delta = wrap(link.bearing - yaw);
  if (Math.abs(delta) > visibleAngle()) {
    yaw = link.bearing;
    pitch = -0.038;
    if (scene.id === "030") fov = Math.min(fov, 1.54);
    refresh();
    return;
  }
  select(link.to, arrival(scene, link.to));
}
function preloadExit() {
  const [exit] = order();
  if (!exit.btn.hidden && !panel.open && !document.hidden)
    viewer.preload(exit.to);
}
const siteTitle = document.title;
function select(target, orientation = null, showPlace = true) {
  clearTimeout(preloadTimer);
  if (panel.open) panel.close();
  scene = target;
  $("name").textContent = scene.title;
  $("year").textContent = scene.year;
  document.title = showPlace ? scene.title + " - " + siteTitle : siteTitle;
  canvas.setAttribute(
    "aria-label",
    scene.title + ". Dra för att se dig omkring.",
  );
  yaw = orientation?.yaw ?? scene.yaw;
  pitch = orientation?.pitch ?? (scene.id === "011" ? -0.075 : -0.038);
  fov = orientation?.fov ?? 1.54;
  if (location.hash.slice(1).split(",")[0] !== scene.id) {
    try {
      history.replaceState(null, "", "#" + scene.id);
    } catch {}
  }
  $("ways").replaceChildren();
  actions = scene.links.map((link) => {
    const { to } = link;
    const btn = button("", () => advance(link), "way");
    btn.innerHTML =
      "<i>" +
      svg("arrow") +
      "</i><span><em hidden></em>" +
      to.title +
      "</span>";
    btn.title = to.title + " · " + to.year + " · SW" + to.id;
    btn.hidden = true;
    $("ways").append(btn);
    return { ...link, btn };
  });
  loaded = false;
  notice("");
  noticeTimer = setTimeout(
    () => notice("Läser in " + scene.title + "…", 0),
    450,
  );
  viewer.load(
    scene,
    () => {
      if (!loaded) {
        notice("");
        try {
          window.localStorage.setItem(positionKey, target.id);
        } catch {
          // Browsing still works when storage is blocked or full.
        }
        preloadTimer = setTimeout(preloadExit, 350);
      }
      loaded = true;
      refresh();
    },
    (message, preview) => {
      notice(
        preview ? "Visar en mindre bild. " + message : message,
        preview ? 4500 : 0,
      );
    },
  );
}
function change(step) {
  select(
    scenes[(scenes.indexOf(scene) + step + scenes.length) % scenes.length],
  );
}
const positionKey = "oldslussen3d.lastScene";
const startScenes = scenes.filter(
  (s) => !["026", "028", "029", "030"].includes(s.id),
);
function savedScene() {
  try {
    return byId.get(window.localStorage.getItem(positionKey));
  } catch {
    return undefined;
  }
}
function readHash() {
  const [n, ...values] = location.hash.slice(1).split(",");
  const linkedScene = byId.get(n);
  const dest =
    linkedScene ||
    savedScene() ||
    startScenes[Math.floor(Math.random() * startScenes.length)];
  const [a, b, c] = values.map(Number);
  select(
    dest,
    values.length === 3 && [a, b, c].every(Number.isFinite)
      ? { yaw: wrap(a), pitch: clamp(b, -1.5, 1.5), fov: clamp(c, 0.37, 1.85) }
      : null,
    Boolean(linkedScene),
  );
}
function tile(s) {
  const b = button(
    "",
    () => select(s),
    "tile" + (scene === s ? " active" : ""),
  );
  b.innerHTML =
    '<img loading="lazy" src="' +
    panoramaPath(s.id, "thumbnails") +
    '" alt=""><small>SW' +
    s.id +
    " · " +
    s.year +
    "</small>" +
    s.title;
  return b;
}
function openPanel(title) {
  pointers.clear();
  $("dialogTitle").textContent = title;
  content.replaceChildren();
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
}
function places() {
  openPanel("Alla platser");
  content.innerHTML =
    '<div class="filters"><input type="search" aria-label="Sök plats" placeholder="Sök plats eller bildnummer"><select aria-label="Stråk"><option value="">Alla stråk</option></select><select aria-label="Filår"><option value="">Alla år</option><option>2014</option><option>2015</option><option>2016</option></select><output></output></div><div class="tiles"></div>';
  const input = content.querySelector("input"),
    [route, year] = content.querySelectorAll("select");
  for (const [g] of groups) route.add(new Option(g, g));
  function filter() {
    const q = input.value.trim().toLowerCase();
    const results = scenes.filter(
      (s) =>
        (!route.value || route.value === s.group) &&
        (!year.value || +year.value === s.year) &&
        (s.title + " " + s.group + " SW" + s.id).toLowerCase().includes(q),
    );
    content.querySelector("output").textContent =
      results.length + " av " + scenes.length;
    content.querySelector(".tiles").replaceChildren(...results.map(tile));
    if (!results.length)
      content.querySelector(".tiles").textContent =
        "Inga träffar. Prova ett annat sökord eller år.";
  }
  input.oninput = route.onchange = year.onchange = filter;
  filter();
  if (innerWidth > 700) input.focus();
}
function showMap() {
  renderMap({ scene, scenes, yaw, button, select, content, openPanel });
}
function archiveViewer(local = false) {
  openPanel("Fotoarkiv 2014");
  const sceneNumber = Number.parseInt(scene.id, 10);
  const related = archive.filter((a) => a.related.includes(sceneNumber));
  const records = local && related.length ? related : archive;
  content.innerHTML =
    '<div class="actions"></div><p>Fotografier av Holger Ellgaard från oktober till december 2014. Relaterade bilder visar samma område eller motiv från andra vinklar.</p><div class="tiles"></div>';
  if (related.length) {
    const showAll = button(
      "Alla 16 bilder",
      () => archiveViewer(),
      local ? "" : "active",
    );
    const near = button(
      "Nära denna vy · " + related.length,
      () => archiveViewer(true),
      local ? "active" : "",
    );
    content.firstChild.append(showAll, near);
  }
  for (const [index, item] of records.entries()) {
    const b = button("", () => record(index), "tile");
    b.innerHTML =
      '<img loading="lazy" src="' +
      archivePath(item.id, "thumbnails") +
      '" alt=""><small>' +
      item.date +
      "</small>" +
      item.title;
    content.lastChild.append(b);
  }
  function record(index) {
    const item = records[index];
    openPanel(item.title);
    content.innerHTML =
      '<div class="actions"></div><img class="record" src="' +
      archivePath(item.id, "photos") +
      '" alt="' +
      item.title +
      '"><div class="credit">' +
      item.date +
      ' · Foto <a href="' +
      item.url +
      '" target="_blank" rel="noopener">Holger Ellgaard, Wikimedia Commons</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a><br>Webbversion och miniatyr i mindre format. Klicka på bilden för att förstora.</div>';
    content.firstChild.append(
      button("Alla bilder", () => archiveViewer(local)),
      button("←", () => record((index + records.length - 1) % records.length)),
      index + 1 + " / " + records.length,
      button("→", () => record((index + 1) % records.length)),
    );
    const img = content.querySelector(".record");
    img.onclick = () => img.classList.toggle("zoom");
    const targets = item.related.map((n) => byId.get(idFor(n))).filter(Boolean);
    if (targets.length) {
      const links = document.createElement("div");
      links.className = "tiles";
      links.append(...targets.map(tile));
      content.append(links);
    }
  }
}
function info() {
  openPanel("Om Gamla Slussen 3D");
  content.innerHTML = `<h3>Så hittar du runt</h3>
 <p>Dra för att se dig omkring. Tryck på en pil i bilden för att gå vidare. En streckad pil vrider först vyn. Zooma med mushjulet eller två fingrar.</p>
 <h3>Om bilderna</h3>
 <p>Årtalen bygger på filernas ändringsdatum. Vissa bilder visar pågående rivning. För 24 vyer har kamerornas placering och riktning uppskattats utifrån laserskanningar. Övriga länkar bygger på bildtolkning. Pilarna följer passager mellan fotoplatser och kan byta nivå. När filåret ändras visas det vid pilen. Bildhopp markerar längre byten där bilder av vägen däremellan saknas. Välj en ny vy under Platser eller Karta för att byta sida av slussen eller besöka utgrävningen. <i>SW030 är ett delpanorama med begränsad sikt.</i></p>
 <h3>Kartan och gångvägarna</h3>
 <p>Kartan är en förenklad nyritning. I <a target="_blank" rel="noopener" href="https://stockholmskallan.stockholm.se/postfiles/SMF/BI_Slussen_del_2.pdf#page=47">Stadsmuseets inventering, del 2</a> finns situationsplanen på s. 197, Blå Bodarna på s. 360, Gula gången på s. 388 och Saltsjöbanan på s. 412. Översikterna på s. 428–429 visar anläggningens olika plan. Se även <a href="https://stockholmskallan.stockholm.se/postfiles/SMF/BI_Slussen_del_1.pdf#page=75" target="_blank" rel="noopener">gatukartan i del 1, s. 75</a> från Stockholms stadsbyggnadskontor. Delar av Slussen hade ändrats när bilderna togs.</p>
 <p>Riktningar och avstånd på kartan är ungefärliga. För de fyra bilderna från utgrävningen saknas en säker placering. Du kan öppna dem via kartans egen bildlista.</p>
 <h3>Källor och upphov</h3>
 <p>Panoraman och mätningar från Stockholms stad, <a target="_blank" rel="noopener" href="https://digitalastadsmuseet.stockholm.se/fotoweb/archives/5031-F%C3%B6r-utvecklare-Slussen-i-3D/">Digitala Stadsmuseet, Slussen i 3D</a>. Läs mer om platsen i <a href="https://stockholmskallan.stockholm.se/post/6567" target="_blank" rel="noopener">Slussen – 1935 års anläggning</a> av Mari Lorentzi och Per Olgarsson, Stockholms stadsmuseum 2005.</p>
 <p>Stillbilder av Holger Ellgaard via Wikimedia Commons, CC BY-SA 4.0. Varje bild har en egen källänk i fotoarkivet.</p>
 <p>Gamla Slussen 3D är ett fristående projekt som är skapat av Mattias Mälman.</p>`;
}
function full() {
  const unavailable = () =>
    notice("Helskärm är inte tillgängligt i webbläsaren.");
  if (!document.fullscreenEnabled) {
    unavailable();
    return;
  }
  const action = document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen();
  action.catch(unavailable);
}
function hide() {
  document.body.classList.toggle("clean");
  refresh();
}
function zoom(change) {
  fov = clamp(fov + change, 0.37, 1.85);
  refresh();
}
function inputs() {
  options.addEventListener(
    "click",
    (e) => {
      if (e.target.closest("button")) options.hidePopover();
    },
    true,
  );
  $("hide").onclick = $("show").onclick = hide;
  $("info").onclick = info;
  $("full").onclick = full;
  $("map").onclick = showMap;
  $("all").onclick = places;
  $("archive").onclick = () => archiveViewer(true);
  $("close").onclick = () => panel.close();
  panel.onclick = (e) => {
    const r = panel.getBoundingClientRect();
    if (
      e.target === panel &&
      (e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom)
    )
      panel.close();
  };
  window.addEventListener("keydown", (e) => {
    if (
      panel.open ||
      options.matches(":popover-open") ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey
    )
      return;
    if (e.repeat) return;
    switch (e.code) {
      case "KeyH":
        hide();
        break;
      case "KeyF":
        full();
        break;
      case "KeyI":
        info();
        break;
      case "KeyB":
        places();
        break;
      case "KeyM":
        showMap();
        break;
      case "PageDown":
        change(1);
        break;
      case "PageUp":
        change(-1);
        break;
      case "Escape":
        document.body.classList.remove("clean");
        refresh();
        break;
    }
  });
  window.addEventListener("blur", () => pointers.clear());
  window.addEventListener("resize", refresh);
  window.addEventListener("hashchange", readHash);
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
  };
  canvas.onpointermove = (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const q = [e.clientX, e.clientY];
    if (pointers.size === 1) {
      const sensitivity = (2 * Math.atan(viewSize())) / innerWidth;
      yaw -= (q[0] - p[0]) * sensitivity;
      pitch += (q[1] - p[1]) * sensitivity;
      constrain();
      refresh();
    } else if (pointers.size === 2) {
      const other = [...pointers.values()].find((a) => a !== p);
      const distance = (a) => Math.hypot(a[0] - other[0], a[1] - other[1]);
      zoom((distance(p) - distance(q)) * 0.004);
    }
    pointers.set(e.pointerId, q);
  };
  canvas.onpointerup =
    canvas.onlostpointercapture =
    canvas.onpointercancel =
      (e) => pointers.delete(e.pointerId);
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      zoom(clamp(e.deltaY * 0.0012, -0.25, 0.25));
    },
    { passive: false },
  );
  canvas.ondblclick = () => zoom(fov > 1 ? -0.7 : 0.7);
  canvas.oncontextmenu = (e) => e.preventDefault();
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    loaded = false;
    notice("Återställer panoramat…", 0);
  });
  canvas.addEventListener("webglcontextrestored", () => {
    viewer = createPanorama(canvas, refresh);
    select(scene, { yaw, pitch, fov });
  });
}
try {
  viewer = createPanorama(canvas, refresh);
  inputs();
  readHash();
} catch (e) {
  notice(e.message, 0);
  console.error(e);
}
