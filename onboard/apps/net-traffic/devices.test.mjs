import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./devices.mjs", import.meta.url));
const generate = (...devices) => spawnSync(process.execPath, [script, ...devices], { encoding: "utf8" });

test("named machines keep their labels and relay addresses", () => {
  const result = generate("Studio=usb.local:8792", "Laptop=usb.local:8793");
  assert.equal(result.status, 0);
  const { fields } = JSON.parse(result.stdout);
  assert.equal(fields.device.default, "usb.local:8792");
  assert.deepEqual(fields.device.options, [
    { label: "Studio", value: "usb.local:8792" },
    { label: "Laptop", value: "usb.local:8793" },
    { label: "Custom relay", value: "custom" },
  ]);
  assert.ok(fields.host && fields.scale);
});
test("rejects ambiguous names, duplicate relays and credentials in URLs", () => {
  for (const args of [
    ["A=usb.local:12", "A=usb.local:13"], ["A=usb.local:12", "B=usb.local:12"],
    ["A=user:password@usb.local:12"], ["A=usb.local:0"],
  ]) assert.notEqual(generate(...args).status, 0);
});
