// Hex RGB rows and column heights from jam-render. Reuse stable element IDs so
// each draw replaces its previous pixels, including black background pixels.
import fallback from "./fallback.json";
export type Scene = typeof fallback;
export type Element = Record<string, unknown> & { id: string };
const symbols = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const strips = [
  [0, 1],
  [1, 1],
  [2, 1],
  [3, 49],
  [52, 1],
  [53, 1],
  [54, 1],
];

export function validScene(s: Scene) {
  return (
    s &&
    s.version === 1 &&
    /^[0-9a-f]{1176}$/.test(s.cover) &&
    /^[0-9a-f]{1176}$/.test(s.gray_cover) &&
    /^[A-O]{4950}$/.test(s.heights) &&
    [s.body, s.cap].every(
      (a) =>
        Array.isArray(a) &&
        a.length === 4 &&
        a.every((v) => /^[0-9a-f]{84}$/.test(v)),
    )
  );
}
function gray(rgb: string) {
  const number = parseInt(rgb, 16);
  const luminance =
    (54 * (number >> 16) +
      183 * ((number >> 8) & 255) +
      19 * (number & 255) +
      128) >>
    8;
  const component = ("0" + luminance.toString(16)).slice(-2);
  return component + component + component;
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
export function spectrumHeaders(scene: Scene, paused: boolean) {
  return strips.map(([x, w]) => {
    const edge = Math.min(3, x, 54 - x);
    const lines = ["! XPM2", w + " 14 29 1", "0 c #000000"];
    for (const table of [scene.body, scene.cap]) {
      for (let y = 0; y < 14; y++) {
        const rgb = table[edge].slice(y * 6, y * 6 + 6);
        lines.push(
          symbols[lines.length - 2] + " c #" + (paused ? gray(rgb) : rgb),
        );
      }
    }
    return lines.join("\n") + "\n";
  });
}
export function spectrum(scene: Scene, headers: string[], frame: number) {
  const heights = scene.heights.slice(frame * 55, frame * 55 + 55);
  return strips.map(([x, w], i) => {
    const rows: string[] = [];
    for (let y = 0; y < 14; y++) {
      let row = "";
      for (let col = x; col < x + w; col++) {
        const top = 14 - (heights.charCodeAt(col) - 65);
        row += y < top ? "0" : symbols[(y === top ? 15 : 1) + y];
      }
      rows.push(row);
    }
    return bitmap("band" + i, 16 + x, 1, headers[i] + rows.join("\n"));
  });
}
