import views from "../database/views.json" with { type: "json" };
import { routes, jumps, gaps } from "../database/routes.js";

const tau = Math.PI * 2;
export const idFor = (n) => String(n).padStart(3, "0");
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const scenes = routes.flatMap(([group, items]) =>
  items.map(([number, title, initial]) => {
    const id = idFor(number);
    const { year, p, uv = [0, 0, 0, 0] } = views[id];
    return {
      id,
      title,
      group,
      year,
      p,
      uv,
      yaw: wrap((initial - uv[0]) * tau),
      links: [],
      short: id.slice(1),
    };
  }),
);
export const byId = new Map(scenes.map((s) => [s.id, s]));
for (const [a, b, ab, ba] of jumps) {
  const first = byId.get(idFor(a)),
    second = byId.get(idFor(b));
  const link = (from, to, u) => {
    const bearing =
      u === undefined
        ? Math.atan2(to.p[0] - from.p[0], to.p[1] - from.p[1])
        : wrap(tau * (u - from.uv[0]));
    const gap = gaps.some(
      (pair) =>
        pair.map(idFor).includes(from.id) && pair.map(idFor).includes(to.id),
    );
    from.links.push({ to, bearing, gap });
  };
  link(first, second, ab);
  link(second, first, ba);
}
