import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, watch } from "node:fs";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";

const onboard = fileURLToPath(new URL("../", import.meta.url));
const cli = join(onboard, "node_modules/@busy-app/cli/dist/index.js");
const [task, name, ...args] = process.argv.slice(2);
const simulator = "127.0.0.1:8640";

function run(command, argv, cwd = onboard) {
  const result = spawnSync(command, argv, { cwd, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(command + " failed");
}

function main() {
  if (!existsSync(cli)) throw new Error("Run mise run onboard:setup first.");
  if (task === "deploy") {
    if (!name || args[0] !== "--addr" || !args[1]) {
      throw new Error("Expected <archive.tgz> --addr <host[:port]>");
    }
    run(process.execPath, [cli, "app", "install", resolve(name), ...args]);
    return;
  }
  if (!name || !/^[a-z][a-z0-9-]*$/.test(name)) throw new Error("Expected an app folder name such as counter.");
  const folder = join(onboard, "apps", name);
  if (task === "new") {
    if (existsSync(folder)) throw new Error("App folder already exists: " + folder);
    run(process.execPath, [cli, "create", name, "--package-manager", "npm", "--no-git", "--no-install", ...args], join(onboard, "apps"));
    run("npm", ["install"]);
    return;
  }
  const manifest = join(folder, "src/appmeta/manifest.json");
  function build() {
    run("npm", ["run", "typecheck"], folder);
    run(process.execPath, [cli, "build"], folder);
    const { id } = JSON.parse(readFileSync(manifest));
    return join(folder, "dist", id + ".tgz");
  }
  if (task === "pack") {
    const archive = build();
    run("tar", ["-tzf", archive]);
    console.log(archive);
    return;
  }
  function refresh() {
    try {
      const archive = build();
      run(process.execPath, [cli, "app", "install", archive, "--addr", simulator], folder);
      run(process.execPath, [cli, "app", "run", "--addr", simulator], folder);
    } catch (error) {
      console.error(error.message + ". Save a source file to retry.");
    }
  }
  if (task !== "dev") throw new Error("Unknown task: " + task);
  let timer;
  for (const dir of ["src", "shared", "types"]) {
    if (existsSync(join(folder, dir))) watch(join(folder, dir), { recursive: true }, () => {
      clearTimeout(timer);
      timer = setTimeout(refresh, 200);
    });
  }
  refresh();
}

try { main(); } catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
