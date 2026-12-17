import { weave } from "./fabric";
import { effects } from "./effects";
import { palette, rgb } from "./palette";
import type { Lab, Tool } from "./model";

// Sample the current stage at a fixed density. Preview and export share the
// same ink order and yarn overrides even if their raster resolutions differ.
function inksFor(input: ImageData, n: number) {
  const { width: w, height: h, data } = input;
  const step = Math.max(1, Math.floor(Math.max(w, h) / 320));
  if (step === 1) return palette(input, n);
  const sw = Math.floor(w / step),
    sh = Math.floor(h / step);
  const small = new ImageData(sw, sh);
  const pixels = new Uint32Array(data.buffer),
    dest = new Uint32Array(small.data.buffer);
  for (let y = 0; y < sh; y++)
    for (let x = 0; x < sw; x++) dest[y * sw + x] = pixels[(y * w + x) * step];
  return palette(small, n);
}
self.onmessage = ({ data: { source, order, labs, tool, map, detail, id } }) => {
  let result: ImageData = source;
  let colors: string[] = [];
  let before: ImageData | undefined;
  for (const name of order as Tool[]) {
    const lab: Lab = labs[name];
    const inks =
      name === "Print Lab" || name === "Stitch Lab"
        ? inksFor(result, name === "Print Lab" ? 6 : lab.cloth.count)
        : [];
    const mask = map && name === tool;
    if (name === tool) {
      colors = inks;
      before = result;
    }
    result =
      name === "Stitch Lab"
        ? weave(result, lab.cloth, inks.map(rgb), mask, detail)
        : effects(result, name, lab, inks.map(rgb), mask);
    if (mask) break;
  }
  const transfer = [result.data.buffer];
  if (before && before !== result) transfer.push(before.data.buffer);
  self.postMessage({ id, result, colors, before }, { transfer });
};
