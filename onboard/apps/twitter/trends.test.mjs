import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import vm from "node:vm";

const bundle = execFileSync("tar", ["-xOzf", "dist/app.busyctl.twitter.tgz",
  "app.busyctl.twitter/scripts/main.js"], { encoding: "utf8" });
let followers = 1000;
let saved = null;
let input;
let nextDelay;
const display = new Map();
const context = vm.createContext({
  localStorage: { getItem: () => saved, setItem: (_, value) => { saved = value; } },
  listen: (_, fn) => { input = fn; return () => {}; },
  setTimeout: (_, delay) => { nextDelay = delay; return 1; },
  clearTimeout() {},
  fetch: async (url, req) => {
    if (url.startsWith("http://localhost/")) {
      for (const el of JSON.parse(req.body).elements) display.set(el.id, el);
      return { ok: true };
    }
    assert.equal(url, "https://api.fxtwitter.com/matteing");
    return { ok: followers !== null, status: 503,
      json: async () => ({ user: { screen_name: "matteing", followers } }) };
  },
});
const app = new vm.SourceTextModule(bundle, { context });
await app.link(() => { throw Error("Unexpected import"); });
await app.evaluate();
await new Promise(setImmediate);
assert.equal(display.get("change").text, "First reading");
for (const [reading, icon, caption] of [
  [1001, "up", "+1 since last check"],
  [998, "down", "-3 since last check"],
  [998, "steady", "No change"],
  [null, "unknown", ""],
  [1000, "up", "+2 since last check"],
]) {
  followers = reading;
  input({ key: "ok", action: "short" });
  await new Promise(setImmediate);
  assert.equal(display.get("trend").path, "images/" + icon + ".png");
  assert.equal(display.get("change").text, caption);
  assert.equal(nextDelay, reading === null ? 30_000 : 300_000);
  if (reading === null) assert.equal(saved, "998");
}
console.log("Verified first reading, gain, loss, steady, outage and recovery.");
