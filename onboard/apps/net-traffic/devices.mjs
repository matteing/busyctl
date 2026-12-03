// Emit a settings schema for a bar with a fixed list of named Jam relays.
import { readFileSync } from "node:fs";

const fieldsFile = new URL("./src/appmeta/settings.json", import.meta.url);
const settings = JSON.parse(readFileSync(fieldsFile, "utf8"));
const devices = process.argv.slice(2).map((arg) => {
  const [label, value, ...rest] = arg.split("=");
  const match = /^([a-z0-9.-]+):([0-9]{1,5})$/i.exec(value ?? "");
  if (!label.trim() || !match || rest.length || Number(match[2]) < 1 || Number(match[2]) > 65535) {
    throw new Error("Expected 'Device name=host:port'");
  }
  return { label: label.trim(), value };
});
if (!devices.length) throw new Error("Supply at least one named relay");
for (const key of ["label", "value"]) {
  if (new Set(devices.map((d) => d[key])).size !== devices.length) throw new Error("Duplicate device " + key);
}
settings.fields.device.default = devices[0].value;
settings.fields.device.options = [...devices, { label: "Custom relay", value: "custom" }];
console.log(JSON.stringify(settings, null, 2));
