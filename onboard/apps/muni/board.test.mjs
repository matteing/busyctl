import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
const archive = fileURLToPath(
  new URL("dist/app.busyctl.muni.tgz", import.meta.url),
);
let now = Date.UTC(2026, 11, 1),
  result = 200,
  directoryCalls = 0,
  input,
  refresh,
  render;
const start = now,
  elements = new Map();
const leg = (route, stop, direction, seconds) => ({
  route,
  stop,
  direction,
  status: "live",
  last_success_at: new Date(start).toISOString(),
  arrivals: [{ predicted_at: new Date(start + seconds * 1000).toISOString() }],
});
let legs = [
  leg("N", "The Embarcadero & Folsom St", "Caltrain", 30),
  leg("T", "4th St & King St", "Sunnydale", 185),
];
const ctx = vm.createContext({
  Date: class extends Date {
    static now() {
      return now;
    }
  },
  listen: (_, fn) => {
    input = fn;
    return () => {
      input = null;
    };
  },
  setInterval: (fn) => {
    refresh = fn;
    return 1;
  },
  clearInterval: () => {
    refresh = null;
  },
  setTimeout: (fn) => {
    render = fn;
    return 2;
  },
  clearTimeout: () => {
    render = null;
  },
  fetch: async (url, req) => {
    if (url.includes("/apps/settings"))
      return {
        ok: true,
        json: async () => ({
          values: { jam_reader_key: "fixture", direction: "work" },
        }),
      };
    if (url.includes("/display/draw")) {
      const data = JSON.parse(req.body);
      for (const id of data.element_ids || []) assert.ok(elements.delete(id));
      for (const e of data.elements || []) elements.set(e.id, e);
      return { ok: true };
    }
    assert.equal(req.headers.Authorization, "Bearer fixture");
    if (url === "https://jam.matteing.com/v1/muni/commutes") {
      directoryCalls++;
      return {
        ok: true,
        json: async () => ({
          commutes: [
            { id: "id", label: "To work" },
            { id: "home-id", label: "To home" },
          ],
        }),
      };
    }
    const home = url.endsWith("/home-id/arrivals");
    if (!home)
      assert.equal(
        url,
        "https://jam.matteing.com/v1/muni/commutes/id/arrivals",
      );
    return {
      ok: result === 200,
      status: result,
      json: async () => ({
        id: home ? "home-id" : "id",
        label: home ? "To home" : "To work",
        legs: home ? legs.slice().reverse() : legs,
      }),
    };
  },
});
const modules = new Map();
function load(path) {
  const name = path.replace(/^\.\//, "");
  if (!modules.has(name))
    modules.set(
      name,
      new vm.SourceTextModule(
        execFileSync(
          "tar",
          ["-xOzf", archive, "app.busyctl.muni/scripts/" + name],
          { encoding: "utf8" },
        ),
        { context: ctx },
      ),
    );
  return modules.get(name);
}
const main = load("main.js");
await main.link(load);
await main.evaluate();
await new Promise(setImmediate);
await render();
const eta = (i) => elements.get("eta-" + i);
assert.equal(directoryCalls, 1);
assert.equal(eta(0).text, "Now");
assert.equal(eta(1).text, "3m");
assert.equal(eta(1).x, 71);
const initial = eta(0).color;
now += 800;
await render();
assert.notEqual(eta(0).color, initial);
input({ key: "encoder", delta: 1 });
await new Promise(setImmediate);
await render();
assert.equal(elements.get("commute").text, "To Home");
assert.equal(elements.get("route-0").path, "images/t-badge.png");
assert.equal(elements.get("destination-0").text, "Sunnydale");
now += 1100;
await render();
assert.ok(!elements.has("trip-home"));
input({ key: "encoder", delta: -1 });
await new Promise(setImmediate);
await render();
assert.equal(elements.get("route-0").path, "images/n-badge.png");
assert.equal(elements.get("destination-0").text, "Caltrain");
assert.equal(elements.get("route-0").x, 1);
assert.equal(elements.get("destination-0").x, 10);
result = 503;
now = start + 45000;
await refresh();
await render();
assert.equal(eta(0).text, "old");
assert.equal(elements.get("destination-0").text, "Folsom");
result = 200;
legs = [{ ...legs[0], status: "waiting", arrivals: [] }];
await refresh();
await render();
assert.equal(eta(0).text, "…");
assert.equal(eta(0).y, 8);
assert.ok(!eta(1));
legs = [
  { ...legs[0], status: "live", last_success_at: new Date(now).toISOString() },
];
await refresh();
await render();
assert.equal(eta(0).text, "Zzz");
result = 403;
await refresh();
await render();
assert.ok(!eta(0));
assert.equal(elements.get("notice").text, "No access");
input({ key: "back", action: "short" });
assert.equal(input, null);
assert.equal(refresh, null);
assert.equal(render, null);
console.log(
  "Packaged Jam requests, two-leg layout, due pulse, stale cutoff, single-leg layout, empty feed, access removal and exit passed.",
);
