import {
  type Box,
  type Quad,
  type TypeState,
  dimensions,
  aspectOf,
} from "./model";
export const surface = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c.getContext("2d", { willReadFrequently: true })!;
};
export function paintImage(g: CanvasRenderingContext2D, img: HTMLImageElement) {
  const { width: w, height: h } = g.canvas,
    scale = Math.max(w / img.width, h / img.height);
  const sw = w / scale,
    sh = h / scale;
  g.drawImage(
    img,
    (img.width - sw) / 2,
    (img.height - sh) / 2,
    sw,
    sh,
    0,
    0,
    w,
    h,
  );
}
export async function decode(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}
const masks = new Map<string, ImageData>();
// Measure the ink rather than the line box, so cap heights fill the face.
function mask(b: Box) {
  const key = JSON.stringify({ ...b, q: null, color: null, end: null });
  if (masks.has(key)) return masks.get(key)!;
  const lines = b.text
    .split("\n")
    .flatMap((s) =>
      b.wrap ? (s.match(/.{1,14}(?:\s+|$)|\S+\s*/gu) ?? [""]) : [s],
    )
    .slice(0, 40);
  const size = Math.max(
    8,
    Math.min(
      640,
      Math.floor(3100 / Math.max(4, ...lines.map((s) => s.length))),
      Math.floor(2300 / lines.length),
    ),
  );
  const g = surface(1, 1);
  function set() {
    g.font =
      (b.italic ? "italic " : "") +
      (b.bold ? 900 : 800) +
      " " +
      size +
      'px "' +
      b.font +
      '", sans-serif';
    g.letterSpacing = b.tracking * size + "px";
  }
  set();
  const metrics = lines.map((s) => g.measureText(s.trimEnd()));
  const widths = metrics.map(
    (m) => m.actualBoundingBoxLeft + m.actualBoundingBoxRight,
  );
  const width = Math.max(1, ...widths),
    lead = size * b.leading;
  const ascent = metrics[0].actualBoundingBoxAscent || 0.73 * size;
  const height = Math.max(
    1,
    ascent +
      lead * (lines.length - 1) +
      metrics.at(-1)!.actualBoundingBoxDescent,
  );
  const pad = Math.ceil(size * 0.035) + 1;
  g.canvas.width = Math.ceil(width) + 2 * pad;
  g.canvas.height = Math.ceil(height) + 2 * pad;
  set();
  g.lineWidth = size * (b.outline && b.bold ? 0.062 : 0.035);
  g.lineJoin = "round";
  lines.forEach((s, i) => {
    const x =
      pad +
      metrics[i].actualBoundingBoxLeft +
      (width - widths[i]) * [0, 0.5, 1][b.align];
    if (b.outline || b.bold)
      g.strokeText(s.trimEnd(), x, pad + ascent + i * lead);
    if (!b.outline) g.fillText(s.trimEnd(), x, pad + ascent + i * lead);
  });
  const margin = b.outline || b.bold ? 0 : pad;
  const data = g.getImageData(
    margin,
    margin,
    g.canvas.width - margin * 2,
    g.canvas.height - margin * 2,
  );
  if (masks.size >= 8) masks.delete(masks.keys().next().value!);
  masks.set(key, data);
  return data;
}
// Invert the unit-square to quadrilateral homography once per face.
// A single projective sample avoids seams from tessellated canvas triangles.
function inverse([[x, y], [x1, y1], [x2, y2], [x3, y3]]: Quad) {
  const u = x1 - x2,
    v = x3 - x2,
    s = y1 - y2,
    t = y3 - y2;
  const dx = x - x1 + x2 - x3,
    dy = y - y1 + y2 - y3;
  const det = u * t - v * s;
  const g = (dx * t - dy * v) / det,
    h = (u * dy - s * dx) / det;
  const a = x1 - x + g * x1,
    b = x3 - x + h * x3,
    d = y1 - y + g * y1,
    e = y3 - y + h * y3;
  return [
    e - y * h,
    x * h - b,
    b * y - x * e,
    y * g - d,
    a - x * g,
    x * d - a * y,
    d * h - e * g,
    b * g - a * h,
    a * e - d * b,
  ];
}
function face(out: ImageData, box: Box) {
  if (!box.text.trim()) return;
  const { width: w, height: h, data } = out;
  const m = mask(box),
    stride = m.width * 4,
    alpha = m.data;
  const q = box.q.map(([x, y]) => [x * w, y * h]) as Quad;
  const [a, b, c, d, e, f, g, j, k] = inverse(q);
  const xs = q.map((p) => p[0]),
    ys = q.map((p) => p[1]);
  const left = Math.max(0, Math.floor(Math.min(...xs))),
    right = Math.min(w, Math.ceil(Math.max(...xs)));
  const top = Math.max(0, Math.floor(Math.min(...ys))),
    bottom = Math.min(h, Math.ceil(Math.max(...ys)));
  const rgb = parseInt(box.color.slice(1), 16),
    end = parseInt(box.end.slice(1), 16);
  const r = rgb >> 16,
    green = (rgb >> 8) & 255,
    blue = rgb & 255;
  for (let y = top; y < bottom; y++)
    for (let x = left; x < right; x++) {
      const z = 1 / (g * x + j * y + k),
        u = (a * x + b * y + c) * z,
        v = (d * x + e * y + f) * z;
      if (!(u >= 0 && u <= 1 && v >= 0 && v <= 1)) continue;
      const mx = u * (m.width - 1.001),
        my = v * (m.height - 1.001);

      const ix = Math.floor(mx),
        iy = Math.floor(my),
        tx = mx - ix,
        ty = my - iy;
      const pos = iy * stride + ix * 4 + 3;
      const coverage =
        ((alpha[pos] * (1 - tx) + alpha[pos + 4] * tx) * (1 - ty) +
          (alpha[pos + stride] * (1 - tx) + alpha[pos + stride + 4] * tx) *
            ty) /
        255;
      if (!coverage) continue;
      const p = 4 * (y * w + x),
        blend = box.gradient ? v : 0;
      data[p] += (r + ((end >> 16) - r) * blend - data[p]) * coverage;
      data[p + 1] +=
        (green + (((end >> 8) & 255) - green) * blend - data[p + 1]) * coverage;
      data[p + 2] +=
        (blue + ((end & 255) - blue) * blend - data[p + 2]) * coverage;
    }
}
export function drawType(t: TypeState, img?: HTMLImageElement, max = 1800) {
  const [w, h] = dimensions(aspectOf(t), max);
  const g = surface(w, h);
  const grad = g.createLinearGradient(0, 0, w * 0.45, h);
  grad.addColorStop(0, t.bg);
  grad.addColorStop(1, t.end);
  g.fillStyle = t.fill === 1 ? grad : t.bg;
  g.fillRect(0, 0, w, h);
  if (t.fill === 2 && img) paintImage(g, img);
  const out = g.getImageData(0, 0, w, h);
  t.layers.forEach((l) =>
    l.boxes.forEach((b, i) => {
      if (l.detached || l.boxes.length === 1) {
        face(out, b);
        return;
      }
      // Leave a narrow strip at the crease so adjacent inks never touch.
      const q = b.q.map((v, k) => {
        const start = l.side ? k === 0 || k === 3 : k < 2;
        if (start ? i === 0 : i === l.boxes.length - 1) return v;
        const far = b.q[k ^ (l.side ? 1 : 3)];
        const distance = Math.hypot(far[0] - v[0], far[1] - v[1]);
        const inset = Math.min(0.05, 0.0046 / distance);
        return [v[0] + (far[0] - v[0]) * inset, v[1] + (far[1] - v[1]) * inset];
      }) as Quad;
      face(out, { ...b, q });
    }),
  );
  if (t.copy) {
    let seed = 5;
    for (let i = 0; i < out.data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const delta = (seed / 4294967296 - 0.5) * 68;
      for (let k = 0; k < 3; k++)
        out.data[i + k] = Math.round((out.data[i + k] + delta) / 32) * 32;
    }
  }
  g.putImageData(out, 0, 0);
  return g.canvas;
}
