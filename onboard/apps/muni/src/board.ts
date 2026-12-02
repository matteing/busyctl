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
export function tripLabel(home: boolean): Element {
  return {
    id: "trip-name",
    type: "text",
    font: "small",
    display: "front",
    x: 2,
    y: 8,
    align: "mid_left",
    text: home ? "Home" : "Work",
    color: home ? "#C5B6D3FF" : "#ADD3C7FF",
  };
}
export function boardRows(
  board: Board,
  now: number,
  elapsed: number,
  home = false,
) {
  const legs = board.legs.filter((l) => /^[JKLMNT]$/.test(l.route)).slice(0, 2);
  const elements: Element[] = [];
  if (legs.length) elements.push(tripLabel(home));
  let pulsing = false;
  legs.forEach((leg, i) => {
    const y = legs.length === 1 ? 8 : 4 + i * 8;
    const age = now - Date.parse(leg.last_success_at || "");
    let eta = "-",
      state = "No upcoming arrivals",
      alpha = 255;
    if (leg.status === "waiting") state = "Waiting for feed";
    else if (leg.status !== "live" || !Number.isFinite(age) || age >= 45000)
      state = "Feed delayed";
    else {
      const next = leg.arrivals
        .map((a) => Date.parse(a.predicted_at))
        .find((t) => t > now);
      if (next !== undefined) {
        const mins = Math.floor((next - now) / 60000);
        state = "";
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
        x: 36,
        y,
        align: "mid_left",
        path: "images/" + leg.route.toLowerCase() + "-badge.png",
        display: "front",
      },
      {
        id: "leg-detail-" + i,
        type: "text",
        display: "back",
        font: "small",
        x: 2,
        y: 25 + i * 14,
        width: 150,
        text:
          leg.route +
          "  " +
          leg.stop +
          " / " +
          leg.direction +
          (state ? " / " + state : ""),
        scroll_rate: 240,
        scroll_repeat_delay: 1200,
      },
      {
        id: "eta-" + i,
        type: "text",
        x: 71,
        y,
        align: "mid_right",
        font: "small",
        color:
          (eta === "-" ? "#737B80" : "#F0EEE8") +
          ("0" + alpha.toString(16)).slice(-2),
        text: eta,
        display: "front",
      },
    );
  });
  return { elements, pulsing };
}
