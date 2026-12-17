import { panoramaPath } from "./imagePaths.js";
// Ritad översikt efter Stadsmuseets inventering, del 2 s. 197, 360,
// 388, 412, 428–429. Bildkoordinater i oversikt.svg, inte GPS.
// Skanningssystemets lokala axlar passas ungefärligt mot Kolingsborg,
// Blå Bodarnas tak och Slussenterrassens kant vid slusskanalen.
const levels = ["Gatuplan", "Gångar och terrass", "Kajer och station"];
const upper = new Set([11, 12, 13, 14, 15, 16, 17, 18, 19, 35, 43, 44, 45, 46]);
const middle = new Set([
  1, 2, 3, 4, 5, 6, 20, 21, 22, 23, 24, 25, 31, 32, 33, 34, 36, 37, 38, 39, 47,
  48, 49,
]);
const sketch = {
  31: [809, 834],
  32: [895, 875],
  33: [826, 961],
  34: [754, 988],
  35: [931, 1075],
  36: [901, 951],
  37: [897, 1031],
  38: [922, 1103],
  39: [954, 1186],
  40: [930, 1236],
  41: [694, 1162],
  42: [840, 1214],
  43: [1066, 1218],
  44: [861, 925],
  45: [480, 1294],
  46: [682, 1300],
  47: [729, 1237],
  48: [691, 1150],
  49: [650, 1005],
  50: [631, 1091],
  51: [716, 1070],
  52: [360, 544],
  53: [279, 486],
  54: [444, 595],
  55: [1208, 499],
  56: [971, 400],
  57: [726, 306],
  58: [807, 342],
  59: [1196, 1251],
  60: [1143, 816],
  61: [1013, 772],
  62: [909, 727],
  63: [749, 666],
  "064a": [823, 695],
  "064b": [1238, 870],
  65: [1209, 788],
  66: [1193, 595],
  67: [1199, 695],
};
export function mapPosition(s) {
  if (!s.p) return sketch[s.id] || sketch[Number(s.id)];
  const [x, y] = s.p;
  return [680 - 4.85 * x - 2.85 * y, 655 - 2.85 * x + 4.85 * y];
}
export function mapLevel(s) {
  if (!mapPosition(s)) return -1;
  const id = Number(s.id);
  if (upper.has(id)) return 0;
  if (middle.has(id)) return 1;
  return 2;
}
export function renderMap({
  scene,
  scenes,
  yaw,
  button,
  select,
  content,
  openPanel,
}) {
  openPanel("Karta över gamla Slussen");
  content.innerHTML =
    '<div class="mapLayout"><div class="mapScroll"><div class="mapBase"><img src="img/graphics/oversikt.svg" alt="Schematisk karta över Slussen, med norr uppåt"></div></div><div class="mapInfo"><div class="mapTabs"></div><div class="mapCard"></div><p>Välj en nivå och tryck på ett bildnummer. Gult visar din plats. Ringar visar ungefärliga lägen från foton, fyllda cirklar utgår från laserskanningen.</p><div class="unknown"><strong>Utgrävningen</strong><p>Exakt läge saknas för fyra bilder.</p><div class="stops"></div></div><p class="attribution">Förenklad karta efter <a href="https://stockholmskallan.stockholm.se/post/6567" target="_blank" rel="noopener">Stadsmuseets inventering 2005</a>, del 1 och 2. Nivåerna är ungefärliga. <a href="https://stockholmskallan.stockholm.se/postfiles/SMF/BI_Slussen_del_1.pdf#page=75" target="_blank" rel="noopener">Se gatukartan från 2005 (PDF)</a>.</p></div></div>';
  const base = content.querySelector(".mapBase"),
    scroll = content.querySelector(".mapScroll");
  const tabs = content.querySelector(".mapTabs"),
    card = content.querySelector(".mapCard");
  const here = mapLevel(scene);
  function describe(s) {
    card.innerHTML =
      '<img src="' +
      panoramaPath(s.id, "thumbnails") +
      '" alt=""><div><small>SW' +
      s.id +
      " · " +
      s.year +
      "</small><strong>" +
      s.title +
      "</strong></div>";
  }
  function placeButton(s) {
    const b = button(s.short, () => select(s), s === scene ? "active" : "");
    b.title = s.title + " · " + s.year;
    b.setAttribute("aria-label", "SW" + s.id + " " + s.title);
    if (s === scene) b.setAttribute("aria-current", "location");
    b.onfocus = b.onmouseenter = () => describe(s);
    return b;
  }
  function level(index) {
    for (const [i, t] of [...tabs.children].entries())
      t.setAttribute("aria-pressed", String(i === index));
    base.querySelectorAll("button").forEach((b) => b.remove());
    const items = scenes.filter((s) => mapLevel(s) === index);
    const focus = index === here ? scene : items[0];
    for (const s of items) {
      const b = placeButton(s);
      const [x, y] = mapPosition(s);
      b.classList.add("pin", s.p ? "scan" : "estimate");
      b.style.left = (x - 90) / 14.3 + "%";
      b.style.top = (y - 115) / 13.5 + "%";
      if (s === scene && s.p) {
        const cone = document.createElement("i");
        cone.style.transform =
          "rotate(" + (yaw + Math.atan2(-2.85, -4.85)) + "rad)";
        b.append(cone);
      }
      base.append(b);
    }
    describe(here < 0 ? scene : focus);
    const [x, y] = mapPosition(focus);
    scroll.scrollLeft =
      ((x - 90) / 1430) * base.offsetWidth - scroll.clientWidth / 2;
    scroll.scrollTop =
      ((y - 115) / 1350) * base.offsetHeight - scroll.clientHeight / 2;
  }
  for (const s of scenes.filter((s) => mapLevel(s) === -1))
    content.querySelector(".unknown .stops").append(placeButton(s));
  levels.forEach((name, i) => tabs.append(button(name, () => level(i))));
  level(Math.max(0, here));
}
