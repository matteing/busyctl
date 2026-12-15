import manifest from "./appmeta/manifest.json";
import fallback from "./fallback.json";
import {
  covers,
  visualizer,
  visualIds,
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
  current: { sync_status?: string; playback?: { track: Track } | null };
  recent: { unavailable?: boolean; tracks: Track[] };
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
let phase = 0,
  deadline = 0,
  status = "Connecting to Jam";
let issue = false;
let full = true,
  busy = false,
  revision = 0,
  previousVisual: boolean | undefined;
const blankCover = {
  ...fallback,
  cover: "0".repeat(1176),
  gray_cover: "0".repeat(1176),
};
let artworkStatus = "";
let hasNativePlayer = false;
let heldFrame = 0,
  animationSince: number | undefined;
function frameAt(now: number) {
  return animationSince === undefined
    ? heldFrame
    : (heldFrame + Math.floor(((now - animationSince) * 15) / 1000)) % 90;
}
let pollTimer: number | undefined, drawTimer: number | undefined;

function invalidate() {
  revision++;
  full = true;
  schedule(10);
}
function message(value: string, error = false) {
  if (status !== value || issue !== error) {
    issue = error;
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
  const failed = issue || artworkStatus.startsWith("Art ");
  const animate = playing && !failed;
  const token = revision,
    mode = !!track && visual,
    now = Date.now();
  const frame = frameAt(now);
  let delay = 10000;
  try {
    if (previousVisual !== undefined && mode !== previousVisual) {
      const ids = previousVisual
        ? visualIds.filter((id) => id !== "spectrum" || hasNativePlayer)
        : ["title", "artist"];
      await display("DELETE", { element_ids: ids });
      hasNativePlayer = false;
      previousVisual = undefined;
      if (closed || token !== revision) return;
    }
    // Firmware pauses its native timer at the end of a held section. A new
    // player starts the resumed section without waking the bar while paused.
    if (hasNativePlayer && mode && animate && animationSince === undefined) {
      await display("DELETE", { element_ids: ["spectrum"] });
      hasNativePlayer = false;
    }
    const elements: Element[] = [];
    if (!visual && failed) {
      if (full)
        elements.push(
          ...covers(
            track && artReady ? scene : track ? blankCover : fallback,
            true,
          ),
          text("title", track?.name || "Jam Music", 0, "#777777FF", false),
          {
            ...text(
              "artist",
              issue ? status : artworkStatus,
              7,
              "#999999FF",
              true,
            ),
            scroll_rate: 500,
            scroll_repeat_delay: 700,
          },
        );
    } else if (track) {
      if (!mode && playing && now >= deadline && !full) phase = (phase + 1) % 4;
      if (full)
        elements.push(...covers(artReady ? scene : blankCover, !animate));
      if (mode) {
        elements.push(...visualizer(scene, animate, frame));
      } else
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
      // The CLI has no front composition until there is a track or an error.
      elements.push(
        ...covers(blankCover, true),
        text("title", " ", 0, "#777777FF", false),
        text("artist", " ", 7, "#505050FF", false),
      );
    }
    if (full)
      elements.push(
        {
          id: "status",
          type: "text",
          display: "back",
          text:
            visual && failed
              ? track
                ? "Paused"
                : "Idle"
              : !visual && !issue && track && artworkStatus
                ? status + " / " + artworkStatus
                : status,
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
    hasNativePlayer = mode;
    heldFrame = frame;
    animationSince = mode && animate ? Date.now() : undefined;
    previousVisual = mode;
    if (token === revision) {
      if (!mode && playing && track && !issue) {
        const interval = phase % 2 === 0 ? 6000 : 3000;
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
    if (token !== revision || full || (!mode && playing && track && !issue))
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
  let failure = "Cannot reach Jam - check Wi-Fi";
  try {
    const r = await get("playback?view=compact");
    if (!r.ok) {
      message(
        r.status === 401 || r.status === 403
          ? "Check Jam reader key"
          : "Jam returned HTTP " + r.status,
        true,
      );
      return;
    }
    failure = "Invalid Jam music response";
    const snap: Snapshot = await r.json();
    if (closed) return;
    if (!snap.current || !snap.recent) throw Error("Snapshot");
    if (!Array.isArray(snap.recent.tracks)) throw Error("Snapshot");
    const sync = snap.current.sync_status;
    if (sync === "needs_reauthorization") {
      message("Reconnect Apple Music in Jam", true);
      return;
    }
    if (
      sync === "signing_key_error" ||
      sync === "configuration_error" ||
      sync === "disconnected"
    ) {
      message("Check Jam music configuration", true);
      return;
    }
    const active = snap.current.playback?.track;
    const candidate = active || track || snap.recent.tracks[0];
    const delayed = snap.recent.unavailable || (sync === "degraded" && !active);
    if (!candidate && delayed) {
      message("Jam music feed unavailable - retrying", true);
      return;
    }
    if (!candidate) {
      message("Idle");
      return;
    }
    const name = clean(candidate.name),
      artist = clean(candidate.artist);
    if (!name && !artist) {
      message("Idle");
      return;
    }
    const identity = JSON.stringify([
      candidate.id,
      name,
      artist,
      candidate.artwork_url || "",
    ]);
    const changed = identity !== fingerprint;
    const activeNow = !!active;
    let newScene = changed ? fallback : scene;
    let ready = !changed && artReady;
    let note = ready ? "" : "No artwork";
    // Keep the existing complete scene on the display while preparing the next.
    if (!ready && candidate.artwork_url) {
      note = "Art unavailable";
      try {
        const asset = await get(
          "tracks/" + encodeURIComponent(candidate.id) + "/scene",
        );
        if (asset.ok) {
          const data = await asset.json();
          if (validScene(data)) {
            newScene = data;
            ready = true;
            note = "";
          }
        } else note = "Art HTTP " + asset.status;
      } catch {
        /* Retry at the metadata cadence. */
      }
    }
    if (closed) return;
    if (visual && track && changed && (delayed || note.startsWith("Art "))) {
      message(delayed ? "Jam music sync delayed - retrying" : note, true);
      return;
    }
    const redraw =
      changed ||
      activeNow !== playing ||
      scene !== newScene ||
      note !== artworkStatus;
    if (changed) {
      track = { ...candidate, name, artist };
      fingerprint = identity;
      phase = 0;
      heldFrame = 0;
      animationSince = undefined;
    }
    scene = newScene;
    artReady = ready;
    artworkStatus = note;
    playing = activeNow;
    if (redraw) {
      deadline = 0;
      invalidate();
    }
    message(
      delayed
        ? "Jam music sync delayed - retrying"
        : playing
          ? "Now playing"
          : "Paused",
      delayed,
    );
  } catch (error) {
    const detail = String(error);
    if (/dns/i.test(detail)) failure = "Jam DNS failed - check Wi-Fi DNS";
    else if (/tls|certificate/i.test(detail))
      failure = "Jam TLS connection failed";
    else if (/timeout/i.test(detail)) failure = "Jam connection timed out";
    message(failure, true);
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
    message("Add Jam reader key in web console", true);
    return;
  }
  invalidate();
  pollTimer = setInterval(poll, 10000);
  await poll();
}
invalidate();
void start().catch(() => message("Cannot load Jam Music settings", true));
