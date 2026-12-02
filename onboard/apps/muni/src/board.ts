export type Leg = {
  route: string;
  stop: string;
  direction: string;
  status: string;
  last_success_at: string | null;
  arrivals: { predicted_at: string }[];
};
export type Board = { id: string; label: string; legs: Leg[] };
export type Element = Record<string, unknown> & { id: string };
const stations = {
  folsom: "Folsom",
  ucsf: "UCSF",
  "4th st & king": "4th/King",
  "king st & 4th": "4th/King",
};
const directions = {
  "ocean beach": "Ocean Beach",
  caltrain: "Caltrain",
  chinatown: "Chinatown",
  sunnydale: "Sunnydale",
};
function short(value: string, station: boolean) {
  const lower = value.toLowerCase();
  for (const [name, label] of Object.entries(
    station ? { ...stations, ...directions } : directions,
  ))
    if (lower.includes(name)) return label;
  return Array.from(value.trim()).slice(0, 10).join("");
}
export function boardRows(
  board: Board,
  now: number,
  elapsed: number,
  home = false,
) {
  const legs = board.legs.filter((l) => /^[JKLMNT]$/.test(l.route)).slice(0, 2);
  const elements: Element[] = [];
  let pulsing = false;
  legs.forEach((leg, i) => {
    const y = legs.length === 1 ? 8 : 4 + i * 8;
    const age = now - Date.parse(leg.last_success_at || "");
    let eta = "Zzz",
      label = short(leg.stop, true),
      alpha = 255;
    if (leg.status === "waiting") eta = "…";
    else if (leg.status !== "live" || !Number.isFinite(age) || age >= 45000)
      eta = "old";
    else {
      const next = leg.arrivals
        .map((a) => Date.parse(a.predicted_at))
        .find((t) => t > now);
      if (next !== undefined) {
        const mins = Math.floor((next - now) / 60000);
        label = short(leg.direction, false);
        eta = mins === 0 ? "Now" : mins > 99 ? "99+" : mins + "m";
        if (mins === 0) {
          pulsing = true;
          const opacity = Math.round(
            55 +
              45 *
                (0.5 + 0.5 * Math.cos((2 * Math.PI * (elapsed % 1600)) / 1600)),
          );
          alpha = Math.floor((opacity * 255) / 100);
        }
      }
    }
    elements.push(
      {
        id: "route-" + i,
        type: "image",
        x: 1,
        y,
        align: "mid_left",
        path: "images/" + leg.route.toLowerCase() + "-badge.png",
        display: "front",
      },
      {
        id: "destination-" + i,
        type: "text",
        x: 10,
        y,
        width: 43,
        align: "mid_left",
        font: "small",
        color: home ? "#F0CBEEFF" : "#AEF1DDFF",
        text: label,
        display: "front",
      },
      {
        id: "eta-" + i,
        type: "text",
        x: 71,
        y,
        align: "mid_right",
        font: "small",
        color:
          (home ? "#FFD8BA" : "#FFF4C8") + ("0" + alpha.toString(16)).slice(-2),
        text: eta,
        display: "front",
      },
    );
  });
  return { elements, pulsing };
}
