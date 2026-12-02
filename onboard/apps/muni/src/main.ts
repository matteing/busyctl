import manifest from "./appmeta/manifest.json";
import { boardRows, type Board, type Element } from "./board";
declare function listen(
  kind: "input",
  handler: (event: { key: string; action?: string; delta?: number }) => void,
): () => void;
type Commute = { id: string; label: string };
const device = "http://localhost/api",
  jam = "https://jam.matteing.com/v1/muni/commutes";
let key = "",
  direction: "work" | "home" = "work",
  commuteId = "",
  status = "Loading",
  hint = "Connecting to Jam";
let board: Board | undefined,
  closed = false,
  fetching = false,
  drawing = false;
let refreshTimer: number | undefined, renderTimer: number | undefined;
const displayed = new Map<string, string>();
let dirty = false;
const started = Date.now();
let directoryCache: Commute[] | undefined;
let selection = 0,
  transitionUntil = 0;
const destination = () => (direction === "work" ? "Work" : "Home");
function notice(title: string, detail: string) {
  status = title;
  hint = detail;
  wake();
}
async function display(method: string, body: object) {
  const r = await fetch(device + "/display/draw", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ application_name: manifest.id, ...body }),
  });
  if (!r.ok) throw Error("Display HTTP " + r.status);
}
function wake(delay = 10) {
  if (closed) return;
  if (drawing) {
    dirty = true;
    return;
  }
  if (renderTimer !== undefined) clearTimeout(renderTimer);
  renderTimer = setTimeout(render, delay);
}
async function render() {
  if (closed || drawing) return;
  drawing = true;
  dirty = false;
  let delay = 1000;
  try {
    const now = Date.now();
    const { elements, pulsing } = board
      ? boardRows(board, now, now - started, direction === "home")
      : { elements: [] as Element[], pulsing: false };
    if (!elements.length)
      elements.push({
        id: "notice",
        type: "text",
        font: "small",
        x: 36,
        y: 8,
        align: "center",
        text: board ? "No metro legs" : status,
      });
    for (const element of elements) element.z_index = 10;
    elements.push({
      id: "background",
      type: "image",
      path:
        "images/" +
        direction +
        (elements.some((e) => e.id === "route-1")
          ? "-board.png"
          : "-single.png"),
      x: 0,
      y: 0,
      z_index: 0,
    });
    if (now < transitionUntil)
      elements.push({
        id: "trip-" + direction,
        type: "animation",
        path: "animations/" + direction + ".anim",
        x: 0,
        y: 0,
        z_index: 100,
        loop: false,
      });
    elements.push(
      {
        id: "commute",
        type: "text",
        display: "back",
        x: 2,
        y: 16,
        width: 148,
        font: "small",
        text: "To " + destination(),
      },
      {
        id: "detail",
        type: "text",
        display: "back",
        x: 2,
        y: 34,
        width: 148,
        font: "small",
        text: hint,
        scroll_rate: 300,
      },
    );
    const removed = Array.from(displayed.keys()).filter(
      (id) => !elements.some((e) => e.id === id),
    );
    if (removed.length) {
      await display("DELETE", { element_ids: removed });
      for (const id of removed) displayed.delete(id);
    }
    const changed = elements.filter(
      (e) => displayed.get(e.id) !== JSON.stringify(e),
    );
    if (!closed && changed.length) {
      await display("POST", { priority: 100, elements: changed });
      for (const e of changed) displayed.set(e.id, JSON.stringify(e));
    }
    delay = pulsing ? 100 : 1000;
    if (now < transitionUntil)
      delay = Math.min(delay, Math.max(20, transitionUntil - now));
  } catch {
    delay = 1000;
  } finally {
    drawing = false;
    wake(dirty ? 10 : delay);
  }
}
async function request(path: string, version: number) {
  const r = await fetch(jam + path, {
    headers: { Authorization: "Bearer " + key },
  });
  if (closed || version !== selection) return;
  if (!r.ok) {
    if ([401, 403, 404].includes(r.status)) {
      board = undefined;
      directoryCache = undefined;
      commuteId = "";
      notice(
        r.status === 401 ? "Check key" : "No access",
        "Check the Muni key and commute grant",
      );
    } else notice("Offline", "Jam HTTP " + r.status + " - retrying");
    return;
  }
  return r.json();
}
async function refresh() {
  if (closed || fetching || !key) return;
  fetching = true;
  const version = selection;
  try {
    if (!commuteId) {
      if (!directoryCache) {
        const directory = await request("", version);
        if (!directory || closed || version !== selection) return;
        if (!Array.isArray(directory.commutes))
          throw Error("Invalid directory");
        directoryCache = directory.commutes as Commute[];
      }
      const list = directoryCache;
      const matches = list.filter((c) =>
        [direction, "to " + direction].includes(c.label.trim().toLowerCase()),
      );
      if (matches.length !== 1) {
        directoryCache = undefined;
        notice(
          matches.length ? "Ambiguous" : "No commute",
          matches.length
            ? "Check Jam for duplicate labels"
            : "Grant access to To " + direction + " in Jam",
        );
        return;
      }
      commuteId = matches[0].id;
    }
    const next: Board = await request(
      "/" + encodeURIComponent(commuteId) + "/arrivals",
      version,
    );
    if (!next || closed || version !== selection) return;
    if (
      next.id !== commuteId ||
      !Array.isArray(next.legs) ||
      !next.legs.every(
        (l) =>
          typeof l.route === "string" &&
          typeof l.stop === "string" &&
          typeof l.direction === "string" &&
          Array.isArray(l.arrivals),
      )
    )
      throw Error("Invalid board");
    board = next;
    notice("", "Wheel: trip   OK: refresh");
  } catch {
    if (version === selection) notice("Offline", "Cannot read Jam - retrying");
  } finally {
    fetching = false;
    if (!closed && version !== selection) void refresh();
  }
}
const unbind = listen("input", (e) => {
  if (e.key === "encoder" && e.delta) {
    const next = e.delta > 0 ? "home" : "work";
    if (next !== direction) {
      direction = next;
      selection++;
      board = undefined;
      commuteId = "";
      transitionUntil = Date.now() + 1000;
      notice(
        key ? "To " + destination() : "Set Jam key",
        key ? "Loading arrivals" : "Add a Muni reader key in app settings",
      );
      void refresh();
    }
    return;
  }
  if (e.action !== "short") return;
  if (e.key === "ok") void refresh();
  if (e.key === "back") {
    closed = true;
    key = "";
    clearInterval(refreshTimer);
    clearTimeout(renderTimer);
    unbind();
  }
});
async function start() {
  const r = await fetch(device + "/apps/settings?app_id=" + manifest.id);
  if (!r.ok) throw Error("Settings");
  const values = (await r.json()).values;
  if (closed) return;
  key = String(values.jam_reader_key || "").trim();
  direction = values.direction === "home" ? "home" : "work";
  if (!key) {
    notice("Set Jam key", "Add a Muni reader key in app settings");
    return;
  }
  wake();
  refreshTimer = setInterval(refresh, 15000);
  await refresh();
}
void start().catch(() => notice("Setup error", "Check app settings"));
