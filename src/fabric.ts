import { drape } from "./drape";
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
  detail = 1,
) {
  const { width: w, height: h, data } = image;
  const W = Math.round(w * detail),
    H = Math.round(h * detail);
  const result = new ImageData(W, H),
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
  const repeat = [5, 8, 2, 4, 4, 3][f.weave],
    theta = (f.angle * PI) / 180,
    cs = cos(theta),
    sn = sin(theta);
  const field =
    !map && (f.crumple || f.pulls.length)
      ? drape(f.pulls, f.crumple, w / h, pad)
      : null;
  const clarity = clamp(((H * scale) / rows - 0.75) / 2.75, 0.12, 1);
  for (let y = 0; y < H; y++) {
    const v = ((y + 0.5) / H - pad) / scale;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4,
        u = ((x + 0.5) / W - pad) / scale;
      const grain = noise(x, y) - 0.5;
      const fold = field?.((x + 0.5) / W, (y + 0.5) / H);
      const s = u + (fold?.[0] ?? 0),
        t = v + (fold?.[1] ?? 0),
        light = 1 + (fold?.[2] ?? 0);
      const edge = min((min(s, 1 - s) * w) / h, t, 1 - t);
      const fuzz =
        (noise(floor(t * 1250), 17) - 0.48) * 0.011 * rough +
        (noise(floor(s * 1250), 4) - 0.48) * 0.011 * rough;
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
        const dx = map ? x / W : s,
          dy = map ? y / H : t;
        const ty = dy * rows + rough * 0.07 * sin(dx * 43 + dy * 61);
        const row = floor(ty);
        const tx =
          dx * cols +
          (noise(row, 731) - 0.5) * rough * 0.5 +
          0.08 * rough * sin(34 * dy);
        const col = floor(tx);
        const offset =
          f.weave === 4
            ? floor(row / 2) * 2
            : row * [2, 3, 1, 1, 1, 1][f.weave];
        const wobble =
          (noise(
            floor((dx * f.height) / f.density),
            floor((dy * f.height) / f.density),
          ) -
            0.5) *
          f.wobble *
          0.000057;
        const source =
          runs && !map
            ? sample(dx + wobble, dy + wobble * 0.4)
            : sample(dx, dy);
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
            const strand = fract(row + (0.1 + f.wobble * 0.004) * jitter);
            const crown = sin(PI * strand);
            color = colors[source];
            shade =
              (0.49 + 0.46 * crown) * (0.88 - 0.21 * across) + jitter * 0.21;
            glint =
              cos(across * PI + 0.2) ** 6 * crown * (60 + 80 * sheen) +
              grain * 18 +
              sin(strand * 27 + across * 11) * 6;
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
            shade = (0.45 + 0.55 * curve) * (0.4 + 0.6 * hole) + jitter * 0.11;
            glint =
              (highlight ** 8 * (0.5 + sheen) * 74 + 12) * hole +
              grain * 21 +
              sin(strand * 28 + along * 6) * 7;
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
          // A weft bends down around the warp. The shadow beneath it,
          // individual fibres and the moving specular line share that bend.
          const flipped = f.weave === 3 && Math.abs(floor(tx / 12) % 2) === 1;
          const p =
            fract((tx + (flipped ? -offset : offset)) / repeat) * repeat;
          const gap =
            f.weave === 4 ? 2 : f.weave === 0 ? 0.28 : f.weave === 1 ? 0.4 : 1;
          const over = p < gap;
          const cross = over
            ? fract(p / Math.min(1, gap))
            : fract(ty + (noise(col, 212) - 0.5) * rough * 0.1);
          const length = over ? fract(ty / gap) : (p - gap) / (repeat - gap);
          const crown = sqrt(max(0, 1 - (2 * cross - 1) ** 2));
          const end = sin(PI * length);
          const taper = clamp(end * 3);
          const fibre = sin(cross * 36 + length * 7 + grain * 0.7);
          const gleam = sin(cross * PI + 0.49) ** 10;
          color = over ? warp : colors[index];
          const dye =
            (noise(col, row) - 0.5) * rough * 0.18 +
            (noise(row, 77) - 0.5) * rough * 0.16;
          const binding = f.weave <= 1 && !over;
          const thread =
            (binding ? 0.14 + 0.7 * crown * crown : 0.18 + 0.65 * crown) *
              (0.48 + 0.52 * sqrt(taper)) +
            dye;
          shade = 0.65 + (thread - 0.65) * clarity;
          glint =
            ((over ? 1 : 0.8) * gleam * sqrt(end) * sheen * 113 +
              fibre * rough * 14) *
              clarity +
            grain * rough * 24;
          if (over && gap < 1) glint += 135 * gleam * sqrt(end) * clarity;
          if (binding && index) glint += 38 * gleam * sqrt(taper) * clarity;
          if (index === 0) {
            shade *= f.weave === 2 ? 0.73 : 0.91;
            if (f.weave === 2) {
              shade = 0.46 + (shade - 0.46) * 0.45;
              glint *= 0.55;
            }
          }
          if (f.motif) {
            const a = (dx * f.repeat * w) / h,
              b = dy * f.repeat;
            const stripe =
              f.motif === 1
                ? cos((a + b) * tau)
                : f.motif === 2
                  ? cos(a * tau) * cos(b * tau)
                  : sin(a * tau + sin(b * 5) * 2);
            shade *= 0.84 + 0.16 * stripe;
            if (stripe > 0.77) glint += 21 * sheen;
          }
          // At subpixel pitches integrate the warp coverage to avoid moiré.
          if (index !== 0 && !f.warp && clarity < 1) {
            const blend =
              (1 - clarity) * (over ? 1 - gap / repeat : gap / repeat);
            const second = over ? colors[index] : warp;
            for (let k = 0; k < 3; k++)
              out[i + k] =
                ((1 - blend) * color[k] + blend * second[k]) * shade * light +
                glint * light;
            out[i + 3] = 255;
            continue;
          }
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
