import manifest from "./appmeta/manifest.json";
import { boardRows, type Board, type Element } from "./board";
declare function listen(
  kind: "input",
  handler: (event: { key: string; action: string }) => void,
): () => void;
type Commute = { id: string; label: string };
const device = "http://localhost/api",
  jam = "https://jam.matteing.com/v1/muni/commutes";
let key = "",
  selector = "",
  commuteId = "",
  status = "Loading",
  hint = "Connecting to Jam";
let board: Board | undefined,
  closed = false,
  fetching = false,
  drawing = false;
let refreshTimer: number | undefined, renderTimer: number | undefined;
const displayed = new Map<string, string>();
const started = Date.now();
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
  if (closed || drawing) return;
  if (renderTimer !== undefined) clearTimeout(renderTimer);
  renderTimer = setTimeout(render, delay);
}
async function render() {
  if (closed || drawing) return;
  drawing = true;
  let delay = 1000;
  try {
    const now = Date.now();
    const { elements, pulsing } = board
      ? boardRows(board, now, now - started)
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
    elements.push(
      {
        id: "commute",
        type: "text",
        display: "back",
        x: 2,
        y: 16,
        width: 148,
        font: "small",
        text: board?.label || "Muni Arrivals",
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
  } catch {
    delay = 1000;
  } finally {
    drawing = false;
    wake(delay);
  }
}
async function request(path: string) {
  const r = await fetch(jam + path, {
    headers: { Authorization: "Bearer " + key },
  });
  if (!r.ok) {
    if ([401, 403, 404].includes(r.status)) {
      board = undefined;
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
  try {
    if (!commuteId) {
      const directory = await request("");
      if (!directory || closed) return;
      const list: Commute[] = directory.commutes;
      const exact = list.find((c) => c.id === selector);
      const matches = exact
        ? [exact]
        : selector
          ? list.filter((c) => c.label === selector)
          : list;
      if (matches.length !== 1) {
        notice(
          matches.length ? "Set commute" : "No commute",
          matches.length
            ? "Enter a commute ID in app settings"
            : "Check commute name and key grants",
        );
        return;
      }
      commuteId = matches[0].id;
    }
    const next: Board = await request(
      "/" + encodeURIComponent(commuteId) + "/arrivals",
    );
    if (!next || closed) return;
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
    notice("", "OK refresh   Back exit");
  } catch {
    notice("Offline", "Cannot read Jam - retrying");
  } finally {
    fetching = false;
  }
}
const unbind = listen("input", (e) => {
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
  selector = String(values.commute || "").trim();
  if (!key) {
    notice("Set Jam key", "Add a Muni reader key in app settings");
    return;
  }
  wake();
  refreshTimer = setInterval(refresh, 15000);
  await refresh();
}
void start().catch(() => notice("Setup error", "Check app settings"));
