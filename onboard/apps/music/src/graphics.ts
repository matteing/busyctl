// Hex RGB rows and column heights from jam-render. Reuse stable element IDs so
// each draw replaces its previous pixels, including black background pixels.
import fallback from "./fallback.json";
export type Scene = typeof fallback;
export type Element = Record<string, unknown> & { id: string };
const symbols = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export function validScene(s: Scene) {
  const hex = (v: string, size: number) =>
    typeof v === "string" && v.length === size && !/[^0-9a-f]/i.test(v);
  return (
    s &&
    s.version === 1 &&
    hex(s.cover, 1176) &&
    hex(s.gray_cover, 1176) &&
    Array.isArray(s.body) &&
    s.body.length === 4 &&
    s.body.every((row) => hex(row, 84))
  );
}
function bitmap(id: string, x: number, y: number, data: string): Element {
  return { id, type: "xpmbitmap", x, y, data };
}
export function covers(scene: Scene, paused: boolean) {
  const source = paused ? scene.gray_cover : scene.cover;
  const result: Element[] = [];
  // Two scan lines use at most 28 distinct colors, within the firmware's 32.
  for (let y = 0; y < 14; y += 2) {
    const colors: string[] = [];
    let rows = "";
    for (let i = 0; i < 28; i++) {
      const offset = (y * 14 + i) * 6;
      const rgb = source.slice(offset, offset + 6);
      let index = colors.indexOf(rgb);
      if (index < 0) {
        index = colors.length;
        colors.push(rgb);
      }
      rows += symbols[index];
      if (i === 13) rows += "\n";
    }
    const palette = colors
      .map((rgb, i) => symbols[i] + " c #" + rgb)
      .join("\n");
    result.push(
      bitmap(
        "cover" + y,
        1,
        1 + y,
        "! XPM2\n14 2 " + colors.length + " 1\n" + palette + "\n" + rows,
      ),
    );
  }
  return result;
}
// Each strip shares one of the host's four edge-shading tables.
const widths = [1, 1, 1, 49, 1, 1, 1];
export const visualIds = [...widths.map((_, i) => "gradient" + i), "spectrum"];

function grayscale(hex: string) {
  const rgb = parseInt(hex, 16);
  const gray =
    (54 * (rgb >> 16) + 183 * ((rgb >> 8) & 255) + 19 * (rgb & 255) + 128) >> 8;
  return ("0" + gray.toString(16)).slice(-2).repeat(3);
}

export function visualizer(
  scene: Scene,
  playing: boolean,
  frame: number,
): Element[] {
  let x = 16;
  const elements: Element[] = widths.map((width, i) => {
    const colors = [],
      rows = [];
    const table = scene.body[Math.min(i, 6 - i)];
    for (let y = 0; y < 14; y++) {
      const rgb = table.slice(y * 6, y * 6 + 6);
      colors.push(symbols[y] + " c #" + (playing ? rgb : grayscale(rgb)));
      rows.push(symbols[y].repeat(width));
    }
    const layer = {
      ...bitmap(
        "gradient" + i,
        x,
        1,
        ["! XPM2", width + " 14 14 1", ...colors, ...rows].join("\n"),
      ),
      z_index: 5,
    };
    x += width;
    return layer;
  });
  elements.push({
    id: "spectrum",
    type: "animation",
    path: "animations/spectrum.anim",
    x: 16,
    y: 1,
    section: (playing ? "play" : "hold") + frame,
    loop: playing,
    z_index: 10,
  });
  return elements;
}
