import vm from "node:vm";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
const root = fileURLToPath(new URL("./", import.meta.url));
const scene = JSON.parse(fs.readFileSync(root + "src/fallback.json"));
let input,
  poll,
  next,
  action = "waiting",
  now = 1000,
  sceneReads = 0,
  draws = 0;
const elements = new Map();
const track = {
  id: "id",
  name: "Café with a long title",
  artist: "Artist with a long name",
  artwork_url: "fixture",
};
const ctx = vm.createContext({
  Date: { now: () => now },
  listen: (_, f) => {
    input = f;
    return () => {
      input = null;
    };
  },
  setTimeout: (f) => {
    next = f;
    return 1;
  },
  clearTimeout: () => {
    next = null;
  },
  setInterval: (f) => {
    poll = f;
    return 2;
  },
  clearInterval: () => {
    poll = null;
  },
  fetch: async (url, req) => {
    if (url.includes("apps/settings"))
      return {
        ok: true,
        json: async () => ({ values: { jam_reader_key: "test" } }),
      };
    if (url.includes("display/draw")) {
      const body = JSON.parse(req.body);
      for (const id of body.element_ids || []) assert.ok(elements.delete(id));
      for (const e of body.elements || []) {
        if (e.id === "spectrum" && e.loop)
          assert.notEqual(
            elements.get(e.id)?.loop,
            false,
            "resuming a stopped firmware timer requires a new player",
          );
        elements.set(e.id, e);
      }
      draws++;
      return { ok: true };
    }
    assert.equal(req.headers.Authorization, "Bearer test");
    if (url.includes("/playback?view=compact")) {
      if (action === "dns") throw new TypeError("DNS timeout");
      if (action === "unauthorized") return { ok: false, status: 401 };
      return {
        ok: true,
        json: async () => ({
          current: { playback: action === "playing" ? { track } : null },
          recent: {
            unavailable: action === "delayed",
            tracks: action === "waiting" ? [] : [track],
          },
        }),
      };
    }
    assert.ok(url.endsWith("tracks/id/scene"));
    sceneReads++;
    return { ok: true, json: async () => scene };
  },
});
const modules = {};
function load(name) {
  name = name.replace(/^\.\//, "");
  return (modules[name] ??= new vm.SourceTextModule(
    execFileSync(
      "tar",
      [
        "-xOzf",
        root + "dist/app.busyctl.music.tgz",
        "app.busyctl.music/scripts/" + name,
      ],
      { encoding: "utf8" },
    ),
    { context: ctx },
  ));
}
const main = load("main.js");
await main.link((id) => load(id));
await main.evaluate();
await new Promise(setImmediate);
async function draw() {
  assert.ok(next);
  let f = next;
  next = null;
  await f();
}
await draw();
assert.equal(elements.get("artist").text, " ");
assert.equal(elements.get("status").text, "Idle");
action = "playing";
await poll();
await draw();
assert.equal(elements.get("title").text, "Cafe with a long title");
assert.equal(elements.get("status").text, "Now playing");
for (const [wait, titleRate, artistRate] of [
  [0, 1500, 0],
  [6000, 0, 0],
  [3000, 0, 1500],
  [6000, 0, 0],
  [3000, 1500, 0],
]) {
  if (wait) {
    now += wait;
    await draw();
  }
  assert.equal(elements.get("title").scroll_rate, titleRate);
  assert.equal(elements.get("artist").scroll_rate, artistRate);
  assert.equal(elements.get("title").y, 0);
  assert.equal(elements.get("artist").y, 7);
}
input({ key: "ok", action: "short" });
await draw();
assert.equal(elements.has("title"), false);
assert.equal(elements.has("artist"), false);
assert.equal(elements.get("spectrum").y, 1);
assert.equal(elements.get("spectrum").path, "animations/spectrum.anim");
assert.equal(elements.get("spectrum").loop, true);
assert.equal(elements.get("spectrum").section, "play0");
now += 1000;
assert.equal(next, null);
action = "delayed";
await poll();
await draw();
assert.equal(elements.get("status").text, "Paused");
assert.equal(elements.get("spectrum").section, "hold15");
assert.equal(elements.get("spectrum").loop, false);
assert.equal(next, null);
for (const e of elements.values()) {
  if (e.type !== "xpmbitmap") continue;
  const [sig, header, ...lines] = e.data.split("\n");
  const [w, h, count] = header.split(" ").map(Number);
  assert.equal(sig, "! XPM2");
  assert.equal(lines.length, count + h);
  for (const row of lines.slice(count)) assert.equal(row.length, w);
  for (const color of lines.slice(0, count)) {
    const rgb = color.slice(-6);
    assert.equal(rgb.slice(0, 2), rgb.slice(2, 4));
    assert.equal(rgb.slice(2, 4), rgb.slice(4));
  }
}
action = "playing";
await poll();
await draw();
assert.equal(elements.get("spectrum").section, "play15");
for (const failure of ["dns", "unauthorized", "paused"]) {
  action = failure;
  await poll();
  await draw();
  assert.equal(elements.get("spectrum").section, "hold15");
  assert.equal(elements.has("artist"), false);
  assert.equal(elements.get("status").text, "Paused");
  action = "playing";
  await poll();
  await draw();
  assert.equal(elements.get("spectrum").section, "play15");
}
assert.equal(sceneReads, 1);
input({ key: "ok", action: "short" });
await draw();
assert.ok(!elements.has("spectrum"));
assert.equal(elements.get("title").text, "Cafe with a long title");
action = "unauthorized";
await poll();
await draw();
assert.equal(elements.get("artist").text, "Check Jam reader key");
assert.equal(elements.get("artist").color, "#999999FF");
assert.ok(elements.get("artist").scroll_rate > 0);
action = "dns";
await poll();
await draw();
assert.match(elements.get("artist").text, /DNS/);
action = "playing";
await poll();
await draw();
assert.equal(elements.get("title").text, "Cafe with a long title");
input({ key: "back", action: "short" });
assert.equal(input, null);
assert.equal(poll, null);
assert.equal(next, null);
console.log(
  "Packaged playback, asset reuse, animation, paused pixels, view cleanup, unauthorized response and exit passed",
);
