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
export function visualizer(scene: Scene): Element[] {
  const colors = [],
    rows = [];
  for (let y = 0; y < 7; y++) {
    colors.push(symbols[y] + " c #" + scene.body[3].slice(y * 12, y * 12 + 6));
    rows.push(symbols[y].repeat(55));
  }
  return [
    {
      ...bitmap(
        "gradient",
        16,
        9,
        ["! XPM2", "55 7 7 1", ...colors, ...rows].join("\n"),
      ),
      z_index: 5,
    },
    {
      id: "spectrum",
      type: "animation",
      path: "animations/spectrum.anim",
      x: 16,
      y: 9,
      z_index: 10,
      loop: true,
    },
  ];
}
