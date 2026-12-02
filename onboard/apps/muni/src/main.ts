import manifest from "./appmeta/manifest.json";
import settings from "./appmeta/settings.json";

type Arrival = { route: string; at: number; destination: string };
type Group = { route: { id: string }; values: { timestamp: number; direction: { destinationName: string } }[] };
declare function listen(kind: "input", handler: (event: { key: string; action: string }) => void): () => void;

const api = "http://localhost/api";
const feed = "https://webservices.umoiq.com/api/pub/v1/agencies/sfmta-cis";
// Public browser key used by SFMTA stop pages and the host-driven Muni app.
const key = "0be8ebd0284ce712a63f29dcaf7798c4";
let stop = settings.fields.stop.default;
let closed = false;
let refreshing = false;
let ready = false;
let timer: number | undefined;

async function draw(front: string, back: string) {
  if (closed) return;
  const response = await fetch(api + "/display/draw", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      application_name: manifest.id, priority: 50,
      elements: [
        { id: "eta", type: "text", x: 36, y: 8, align: "center", font: "small", text: front },
        { id: "stop", display: "back", type: "text", x: 2, y: 16, font: "small", text: "Stop " + stop },
        { id: "detail", display: "back", type: "text", x: 2, y: 34, font: "small", text: back }
      ]
    })
  });
  if (!response.ok) console.error("Display HTTP " + response.status);
}

async function refresh() {
  if (closed || refreshing || !ready) return;
  refreshing = true;
  const cacheKey = "stop-" + stop;
  try {
    let arrival: Arrival | undefined;
    let offline = false;
    try {
      const response = await fetch(feed + "/stopcodes/" + stop + "/predictions?key=" + key);
      if (!response.ok) throw new Error("Feed HTTP " + response.status);
      const groups: Group[] = await response.json();
      const now = Date.now();
      for (const group of groups) {
        for (const prediction of group.values) {
          if (prediction.timestamp >= now && (!arrival || prediction.timestamp < arrival.at)) {
            arrival = { route: group.route.id, at: prediction.timestamp, destination: prediction.direction.destinationName };
          }
        }
      }
      const saved = localStorage.getItem(cacheKey);
      if (arrival) {
        const next = JSON.stringify(arrival);
        if (next !== saved) localStorage.setItem(cacheKey, next);
      } else if (saved) localStorage.removeItem(cacheKey);
    } catch (error) {
      console.warn(String(error));
      offline = true;
      const saved = localStorage.getItem(cacheKey);
      arrival = saved ? JSON.parse(saved) : undefined;
    }
    if (arrival && arrival.at >= Date.now()) {
      const minutes = Math.ceil((arrival.at - Date.now()) / 60000);
      await draw((offline ? "~" : "") + arrival.route + " " + minutes + "m", (offline ? "Cached: " : "") + arrival.destination);
    } else {
      await draw(offline ? "Offline" : "No arrivals", offline ? "No current prediction" : "Checking every 30s");
    }
  } catch (error) {
    console.error(String(error));
  } finally {
    refreshing = false;
  }
}

const unbind = listen("input", event => {
  if (event.action !== "short") return;
  if (event.key === "ok") void refresh();
  if (event.key === "back") {
    closed = true;
    if (timer !== undefined) clearInterval(timer);
    unbind();
  }
});

async function start() {
  const response = await fetch(api + "/apps/settings?app_id=" + manifest.id);
  if (!response.ok) throw new Error("Settings HTTP " + response.status);
  stop = (await response.json()).values.stop;
  if (closed) return;
  if (!/^\d{5}$/.test(stop)) {
    await draw("Set stop", "Enter a 5-digit stop code");
    return;
  }
  await draw("Loading", "Muni arrivals");
  if (closed) return;
  ready = true;
  timer = setInterval(refresh, 30000);
  await refresh();
}
void start().catch(async error => {
  console.error(String(error));
  await draw("Setup error", "Check app settings");
});
