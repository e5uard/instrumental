import { weave } from "./fabric";
import { effects } from "./effects";
import { rgb } from "./palette";

self.onmessage = ({ data: { id, tool, source, lab, palette, map } }) => {
  const colors = palette.map(rgb);
  const result =
    tool === "Stitch Lab"
      ? weave(source, lab.cloth, colors, map)
      : effects(source, tool, lab, colors, map);
  self.postMessage({ id, result }, { transfer: [result.data.buffer] });
};
