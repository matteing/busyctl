import manifest from "./appmeta/manifest.json";
import fallback from "./fallback.json";
import {
  covers,
  spectrum,
  spectrumHeaders,
  validScene,
  type Element,
  type Scene,
} from "./graphics";
import { clean } from "./text";
declare function listen(
  type: "input",
  handler: (e: { key: string; action: string }) => void,
): () => void;
type Track = { id: string; name: string; artist: string; artwork_url?: string };
type Snapshot = {
  current: { playback?: { track: Track } | null };
  recent: { tracks: Track[] };
};
const id = manifest.id;
const device = "http://localhost/api";
const jam = "https://jam.matteing.com/v1/music/";
let key = "",
  visual = false,
  playing = false,
  closed = false,
  polling = false;
let track: Track | undefined,
  fingerprint = "",
  scene: Scene = fallback,
  artReady = false;
let frame = 0,
  phase = 0,
  deadline = 0,
  status = "Connecting to Jam";
let full = true,
  busy = false,
  revision = 0,
  previousVisual: boolean | undefined;
let headers = spectrumHeaders(scene, false);
let pollTimer: number | undefined, drawTimer: number | undefined;

function invalidate() {
  revision++;
  full = true;
  schedule(10);
}
function message(value: string) {
  if (status !== value) {
    status = value;
    invalidate();
  }
}
function schedule(ms: number) {
  if (drawTimer !== undefined) clearTimeout(drawTimer);
  if (!closed) drawTimer = setTimeout(draw, Math.max(10, ms));
}
function text(
  id: string,
  value: string,
  y: number,
  color: string,
  scroll: boolean,
): Element {
  return {
    id,
    type: "text",
    text: value || " ",
    x: 16,
    y,
    width: 55,
    font: "small",
    color,
    scroll_rate: scroll && value.length * 6 > 55 ? 1500 : 0,
    scroll_repeat_delay: 60000,
  };
}
async function display(method: string, body: object) {
  const r = await fetch(device + "/display/draw", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ application_name: id, ...body }),
  });
  if (!r.ok) throw new Error("Display HTTP " + r.status);
}
async function draw() {
  if (closed || busy) return;
  busy = true;
  const token = revision,
    mode = !!track && visual,
    now = Date.now();
  let delay = 10000;
  try {
    if (previousVisual !== undefined && mode !== previousVisual) {
      const ids = previousVisual
        ? Array.from({ length: 7 }, (_, i) => "band" + i)
        : ["title", "artist"];
      await display("DELETE", { element_ids: ids });
      previousVisual = undefined;
      if (closed || token !== revision) return;
    }
    const elements: Element[] = [];
    if (track) {
      if (playing && now >= deadline && !full) {
        if (mode) {
          const elapsed = 1 + Math.floor((now - deadline) / (1000 / 15));
          frame = (frame + elapsed) % 90;
          deadline += elapsed * (1000 / 15);
        } else phase = (phase + 1) % 4;
      }
      if (full) elements.push(...covers(scene, !playing));
      if (mode) elements.push(...spectrum(scene, headers, frame));
      else
        elements.push(
          text(
            "title",
            track.name,
            0,
            playing ? "#FFFFFFFF" : "#777777FF",
            playing && phase === 0,
          ),
          text(
            "artist",
            track.artist,
            7,
            playing ? "#A8A8A8FF" : "#505050FF",
            playing && phase === 2,
          ),
        );
    } else if (full) {
      elements.push(
        ...covers(fallback, false),
        text("title", "Jam Music", 0, "#FFFFFFFF", false),
        text("artist", key ? "See rear" : "Add key", 7, "#A8A8A8FF", false),
      );
    }
    if (full)
      elements.push(
        {
          id: "status",
          type: "text",
          display: "back",
          text: status,
          x: 2,
          y: 24,
          font: "small",
          width: 156,
        },
        {
          id: "help",
          type: "text",
          display: "back",
          text: key ? "OK: view   Back: exit" : "Apps > Jam Music > Setup",
          x: 2,
          y: 42,
          font: "small",
        },
      );
    if (elements.length) await display("POST", { priority: 100, elements });
    previousVisual = mode;
    if (token === revision) {
      if (playing && track) {
        const interval = mode ? 1000 / 15 : phase % 2 === 0 ? 6000 : 3000;
        if (now >= deadline || !deadline) deadline = now + interval;
        delay = deadline - Date.now();
      }
      full = false;
    }
  } catch {
    full = true;
    delay = 10000;
  } finally {
    busy = false;
    if (token !== revision || full || (playing && track))
      schedule(token === revision ? delay : 10);
  }
}

async function get(path: string) {
  // Paths are constructed here. The reader key is sent only to the Jam API.
  return fetch(jam + path, { headers: { Authorization: "Bearer " + key } });
}
async function poll() {
  if (closed || polling || !key) return;
  polling = true;
  try {
    const r = await get("snapshot");
    if (!r.ok) {
      message(
        r.status === 401 || r.status === 403
          ? "Check Jam reader key"
          : "Reconnecting to Jam",
      );
      return;
    }
    const snap: Snapshot = await r.json();
    if (closed) return;
    if (!snap.current || !snap.recent) throw Error("Snapshot");
    const active = snap.current.playback?.track;
    const candidate = active || track || snap.recent.tracks[0];
    if (!candidate) {
      message("Waiting for music");
      return;
    }
    const name = clean(candidate.name),
      artist = clean(candidate.artist);
    if (!name && !artist) {
      message("Waiting for music");
      return;
    }
    const identity = JSON.stringify([
      candidate.id,
      name,
      artist,
      candidate.artwork_url || "",
    ]);
    const changed = identity !== fingerprint;
    let nextScene = changed ? fallback : scene,
      ready = artReady && !changed;
    if (!ready && candidate.artwork_url) {
      try {
        const asset = await get(
          "bar-scene?track_id=" + encodeURIComponent(candidate.id),
        );
        if (asset.ok) {
          const data = await asset.json();
          if (validScene(data)) {
            nextScene = data;
            ready = true;
          }
        }
      } catch {
        /* Keep metadata visible and retry artwork on the next poll. */
      }
    }
    if (closed) return;
    const activeNow = !!active;
    const redraw = changed || nextScene !== scene || playing !== activeNow;
    if (changed) {
      frame = 0;
      phase = 0;
    }
    fingerprint = identity;
    track = { ...candidate, name, artist };
    scene = nextScene;
    artReady = ready;
    playing = activeNow;
    if (redraw) {
      headers = spectrumHeaders(scene, !playing);
      deadline = 0;
      invalidate();
    }
    message(playing ? "Now playing" : "Paused");
  } catch {
    message("Reconnecting to Jam");
  } finally {
    polling = false;
  }
}
const unbind = listen("input", (e) => {
  if (e.action !== "short") return;
  if (e.key === "back") {
    closed = true;
    key = "";
    if (pollTimer !== undefined) clearInterval(pollTimer);
    if (drawTimer !== undefined) clearTimeout(drawTimer);
    unbind();
  } else if (e.key === "ok" && track) {
    visual = !visual;
    deadline = 0;
    invalidate();
  }
});
async function start() {
  const r = await fetch(device + "/apps/settings?app_id=" + id);
  if (!r.ok) throw Error("Settings");
  const values = (await r.json()).values;
  if (closed) return;
  key = String(values.jam_reader_key || "").trim();
  visual = values.view === "visualizer";
  if (!key) {
    message("Add Jam key in web console");
    return;
  }
  invalidate();
  pollTimer = setInterval(poll, 10000);
  await poll();
}
void start().catch(() => message("Check app settings"));
