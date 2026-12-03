import manifest from "./appmeta/manifest.json";

declare function listen(type: "input", fn: (e: { key: string; action?: string }) => void): () => void;

const handle = "matteing";
const api = "https://api.fxtwitter.com/" + handle;
const cacheKey = "followers-" + handle;
const saved = localStorage.getItem(cacheKey);
let count: number | undefined = saved && /^\d+$/.test(saved) && Number.isSafeInteger(Number(saved))
  ? Number(saved) : undefined;
let status = count === undefined ? "Loading" : "Last known";
let detail = "";
let delta: number | undefined;
let closed = false;
let fetching = false;
let timer: number | undefined;
let backgroundDrawn = false;
let drawing = false;
let dirty = false;

function abbreviated(n: number) {
  for (const [unit, suffix] of [[1e9, "B"], [1e6, "M"], [1e3, "K"]] as const) {
    if (n >= unit) return String(Math.round(n / unit * 10) / 10) + suffix;
  }
  return String(n);
}

type Element = Record<string, unknown>;
function label(id: string, text: string, x: number, y: number, color: string, rear = false): Element {
  return { id, type: "text", text, font: "small", align: "mid_left", x, y, color,
    display: rear ? "back" : "front", z_index: 3 };
}

async function draw() {
  dirty = true;
  if (drawing || closed) return;
  drawing = true;
  try {
    while (dirty && !closed) {
      dirty = false;
      const elements: Element[] = [];
      if (!backgroundDrawn) elements.push(
        { id: "sky", type: "image", path: "images/sky.png", x: 0, y: 0, z_index: 0 },
        { id: "stars", type: "animation", path: "animations/favorites.anim",
          x: 59, y: 0, section: "default", loop: true, z_index: 1 },
      );
      const front = count === undefined ? status : abbreviated(count);
      const trend = status !== "Live" || delta === undefined ? "unknown"
        : delta > 0 ? "up" : delta < 0 ? "down" : "steady";
      const change = delta === undefined ? "First reading" : delta === 0 ? "No change"
        : (delta > 0 ? "+" : "") + delta + " since last check";
      elements.push(
        { id: "trend", type: "image", path: "images/" + trend + ".png", x: 20, y: 10, z_index: 3 },
        label("handle", "@" + handle, 20, 4, "#C2EAFFFF"),
        label("followers", front, trend === "unknown" ? 20 : 27, 12, status === "Live" ? "#FFFFFFFF" : "#A0B6CAFF"),
        label("profile", "Twitter / @" + handle, 5, 12, "#FFFFFFFF", true),
        label("exact", count === undefined ? "Followers unavailable" : count + " followers", 5, 29, "#FFFFFFFF", true),
        label("change", status === "Live" ? change : "", 5, 42, "#FFFFFFFF", true),
        label("status", status + "   OK: refresh", 5, 56, "#FFFFFFFF", true),
        label("detail", detail, 5, 70, "#FFFFFFFF", true),
      );
      const r = await fetch("http://localhost/api/display/draw", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ application_name: manifest.id, priority: 100, elements }),
      });
      if (!r.ok) throw Error("Display HTTP " + r.status);
      backgroundDrawn = true;
    }
  } catch (e) {
    console.error(String(e));
  } finally {
    drawing = false;
  }
}

async function refresh() {
  if (closed || fetching) return;
  clearTimeout(timer);
  fetching = true;
  try {
    const r = await fetch(api);
    if (!r.ok) throw Error("Profile HTTP " + r.status);
    const { user } = await r.json();
    if (user?.screen_name?.toLowerCase() !== handle || !Number.isSafeInteger(user.followers) || user.followers < 0)
      throw Error("Invalid profile");
    if (closed) return;
    delta = count === undefined ? undefined : user.followers - count;
    count = user.followers as number;
    status = "Live";
    detail = "";
    localStorage.setItem(cacheKey, String(count));
  } catch (e) {
    detail = String(e).replace(/^Error: /, "").slice(0, 32);
    status = count === undefined ? "Offline" : "Last known";
  } finally {
    fetching = false;
    if (!closed) {
      void draw();
      timer = setTimeout(refresh, status === "Live" ? 300_000 : 30_000);
    }
  }
}

const unbind = listen("input", e => {
  if (e.action !== "short") return;
  if (e.key === "ok") void refresh();
  if (e.key === "back") {
    closed = true;
    clearTimeout(timer);
    unbind();
  }
});
void draw();
void refresh();
