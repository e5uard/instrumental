import { clamp, type Fabric } from "./model";
import { nearest, rgb, type RGB } from "./palette";
const { cos, sin, abs, floor, min, max, sqrt, PI } = Math;
const tau = 2 * PI;
export const fract = (v: number) => v - floor(v);
export function noise(x: number, y: number) {
  let n = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801);
  n = Math.imul(n ^ (n >>> 16), 2246822519);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}

// Find slim ink runs suitable for a single satin stitch. Sample neighbouring
// rows to orient each thread across the stroke, including slanted letter stems.
function satinRuns(ids: Uint8Array, w: number, h: number, f: Fabric) {
  const runs = new Uint32Array(ids.length);
  const limit = (h * 6) / f.height;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w;) {
      const start = x,
        id = ids[row + x];
      while (x < w && ids[row + x] === id) x++;
      if (id && f.embroidered[id] && x - start < limit && x - start > 2) {
        runs.fill((start << 16) | x, row + start, row + x);
      }
    }
  }
  return runs;
}
const midpoint = (run: number) => ((run >>> 16) + (run & 65535)) * 0.5;

export function weave(
  image: ImageData,
  settings: Fabric,
  inks: RGB[],
  map: boolean,
) {
  const { width: w, height: h, data } = image;
  const result = new ImageData(w, h),
    out = result.data;
  const f = settings,
    pad = f.margin / 100,
    scale = 1 - 2 * pad;
  const colors = inks.map((ink, i) => (f.colors[i] ? rgb(f.colors[i]) : ink));
  const warp = f.warp ? rgb(f.warp) : colors[0],
    back = rgb(f.back);
  const indices = new Uint8Array(w * h);
  for (let i = 0; i < indices.length; i++)
    indices[i] = nearest(data[4 * i], data[4 * i + 1], data[4 * i + 2], inks);
  const runs = f.embroidered.some(Boolean) ? satinRuns(indices, w, h, f) : null;
  const step = max(1, Math.round((h / f.height) * 0.85));
  const sample = (x: number, y: number) =>
    indices[clamp(floor(y * h), 0, h - 1) * w + clamp(floor(x * w), 0, w - 1)];
  const rows = f.picks,
    cols = (rows * w) / h,
    sheen = f.sheen / 100,
    rough = f.roughness / 100;
  const repeat = [5, 8, 2][f.weave],
    theta = (f.angle * PI) / 180,
    cs = cos(theta),
    sn = sin(theta);
  const phase = f.crumple * 2.7;
  for (let y = 0; y < h; y++) {
    const v = (y / h - pad) / scale;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4,
        u = (x / w - pad) / scale;
      const grain = noise(x, y) - 0.5;
      let s = u,
        t = v,
        light = 1;
      if (f.crumple) {
        const a = 24 * u + 3 * sin(v * 5 + phase) + phase,
          b = 16 * v + 4 * sin(6 * u + phase);
        const c = 48 * (u * 0.67 + v * 0.45) + sin(14 * v) + phase,
          d = 10 * v + u * 5;
        const ridge = sin(a) * cos(d);
        s += 0.014 * ridge + 0.006 * sin(b) + 0.003 * cos(c);
        t += 0.014 * cos(b) * cos(a * 0.3) + 0.005 * sin(c);
        light +=
          0.17 * cos(a) * cos(d) -
          0.13 * sin(b) * cos(a * 0.3) -
          0.14 * ridge ** 6 +
          0.055 * sin(c);
      }
      const edge = min((min(s, 1 - s) * w) / h, t, 1 - t);
      const fuzz =
        (noise(floor(t * h), 17) - 0.48) * 0.006 * rough +
        (noise(floor(s * w), 4) - 0.48) * 0.006 * rough;
      let color: RGB,
        shade: number,
        glint = 0;
      if (!map && edge + fuzz < 0) {
        const dist = max(
          0,
          -min((min(s - 0.004, 1.004 - s) * w) / h, t - 0.016, 1.016 - t),
        );
        color = back;
        shade = 1 - (f.shadow / 100) * Math.exp(-dist * 54);
        glint = grain * 2;
      } else {
        const dx = map ? x / w : s,
          dy = map ? y / h : t;
        const row = floor(dy * rows);
        const offset =
          (((row * (f.weave === 1 ? 3 : 1)) % repeat) + repeat) % repeat;
        const tx = dx * cols + (noise(row, 731) - 0.5) * rough * 0.7;
        const col = floor(tx);
        const source = sample(dx, dy);
        let index = sample((col + 0.5) / cols, (row + 0.5) / rows);

        if (map) {
          color = colors[source];
          shade = 1;
        } else if (source && f.embroidered[source] && runs) {
          const at =
            clamp(floor(dy * h), 0, h - 1) * w + clamp(floor(dx * w), 0, w - 1);
          const run = runs[at];
          if (run) {
            const center = midpoint(run),
              width = (run & 65535) - (run >>> 16);
            const prev = runs[at - step * w] || run,
              next = runs[at + step * w] || run;
            const slope = clamp(
              (midpoint(next) - midpoint(prev)) / (2 * step),
              -0.65,
              0.65,
            );
            const across = (dx * w - center) / width;
            const row =
              ((dy * h + (dx * w - center) * slope) * f.height) /
              (h * f.density);
            const jitter = noise(floor(row), 88) - 0.5;
            const strand = fract(row + 0.15 * jitter);
            const crown = sin(PI * strand);
            color = colors[source];
            shade =
              (0.45 + 0.44 * crown) * (0.85 - 0.18 * across) + jitter * 0.21;
            glint =
              cos(across * PI + 0.2) ** 6 * crown * (60 + 80 * sheen) +
              grain * 18;
          } else {
            // Thread coordinates are measured in mm. Each row staggers the needle holes.
            const sx = ((dx * w) / h) * f.height,
              sy = dy * f.height;
            const across = (sy * cs + sx * sn) / f.density;
            const stitch = floor(across),
              jitter = noise(stitch, 8) - 0.5;
            const along =
              (sx * cs - sy * sn) / f.length + jitter * 0.38 + stitch * 0.3333;
            const strand = fract(across + jitter * f.wobble * 0.006);
            const curve = sqrt(max(0, 1 - (strand * 2 - 1) ** 2));
            const span = sin(PI * fract(along));
            const highlight = sin(strand * PI + 0.26);
            const hole = 1 - Math.exp(-span * 8);
            color = colors[source];
            shade =
              (0.53 + 0.47 * curve) * (0.62 + 0.38 * hole) + jitter * 0.11;
            glint =
              (highlight ** 8 * (0.5 + sheen) * 74 + 12) * hole + grain * 21;
            if (
              sample(
                dx + jitter * f.wobble * 0.00011,
                dy + jitter * f.wobble * 0.00008,
              ) !== source
            )
              shade *= 0.67;
          }
        } else {
          if (index && f.embroidered[index]) index = 0;
          // Long weft floats cross a short exposed warp on each repeat.
          const p = fract((tx + offset) / repeat) * repeat;
          const thread = fract(
            dy * rows + (noise(col, 212) - 0.5) * rough * 0.22,
          );
          const over = p < 1;
          const cross = over ? fract(tx) : thread;
          const length = over ? thread : (p - 1) / (repeat - 1);
          const crown = sqrt(max(0, 1 - (2 * cross - 1) ** 2));
          const end = sin(PI * length);
          const gleam = sin(cross * PI + 0.4) ** 8;
          color = over ? warp : colors[index];
          const dye =
            (noise(col, row) - 0.5) * rough * 0.28 +
            (noise(row, 77) - 0.5) * rough * 0.19;
          shade = (0.29 + 0.53 * crown) * (0.58 + 0.42 * sqrt(end)) + dye;
          glint =
            (over ? 1 : 0.7) * gleam * end * sheen * 85 + grain * rough * 25;
          if (index === 0) shade *= f.weave === 2 ? 0.76 : 0.93;
          if (f.style === 6) glint += noise(col, row) * 18;
        }
        if (!map) {
          if (edge < 0.013) shade *= 0.78 + 0.22 * clamp(edge / 0.013);
          shade *= light;
          glint *= light;
        }
      }
      for (let k = 0; k < 3; k++) out[i + k] = color[k] * shade + glint;
      out[i + 3] = 255;
    }
  }
  return result;
}
