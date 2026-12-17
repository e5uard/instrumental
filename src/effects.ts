import { type Lab, type Tool, clamp } from "./model";
import { nearest, rgb, type RGB } from "./palette";
import { noise, fract } from "./fabric";
const { cos, sin, PI, floor, hypot, abs, min, max } = Math;
const wheel = (p: number): RGB =>
  [0, 2, 4].map((a) => 138 + 112 * cos(p - a)) as RGB;
function print(art: ImageData, lab: Lab, inks: RGB[], mask: boolean) {
  const { width: w, height: h, data } = art,
    out = new ImageData(w, h);
  const ids = new Uint8Array(w * h),
    tints = lab.print.map((p) => rgb(p.tint));
  for (let i = 0; i < ids.length; i++)
    ids[i] = nearest(data[i * 4], data[i * 4 + 1], data[i * 4 + 2], inks);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        n = ids[i],
        a = lab.print[n],
        tint = tints[n];
      const u = x / w,
        v = y / h;
      const pos = u * 0.86 + v * 0.48 - lab.light / 100;
      const light = cos(6 * pos) * 0.13 + 0.84,
        shine = cos(12 * pos) * 0.27 + sin(28 * pos) * 0.12;
      const grain = (noise(x, y) - 0.5) * [12, 3, 38][a.texture];
      const edge = Number(ids[i - w - 1] !== n) - Number(ids[i + w + 1] !== n);
      const raised = edge * [0, -68, 68][a.press];
      const cx = u * 58,
        cy = v * 58,
        dist = hypot(fract(cx) - 0.5, fract(cy) - 0.5);
      const p = a.pattern;
      const wave = wheel(
        pos * 12 +
          [
            0,
            0,
            2,
            1,
            dist * 9,
            Math.atan2(v - 0.5, u - 0.5),
            noise(floor(cx), floor(cy)) * 12,
            Math.atan2(u - 0.5, v - 0.5),
          ][p],
      );
      for (let k = 0; k < 3; k++) {
        const paper = inks[0][k],
          value = data[4 * i + k];
        let c = value;
        if (!a.enabled) c = paper;
        else if (a.finish === 1) c = value * light + grain;
        else if (a.finish === 2) c = value * (0.9 + light * 0.1);
        else if (a.finish === 3) c = value * light + grain * 3;
        else if (a.finish === 4) c = value + max(0, shine) * 156;
        else if (a.finish === 5)
          c = tint[k] * (light + shine) + max(0, shine - 0.19) * 350;
        else if (a.finish === 6) {
          const holo = p === 0 ? 195 + shine * 160 : wave[k];
          const mix = p === 1 ? 0.26 : p === 6 && dist > 0.35 ? 0.15 : 0.85;
          c = (holo * mix + tint[k] * (1 - mix)) * (light + shine) + 37;
        }
        out.data[i * 4 + k] = mask
          ? n === lab.selected
            ? 255
            : 0
          : c + (a.enabled ? raised + grain * 0.25 : 0);
      }
      out.data[i * 4 + 3] = 255;
    }
  return out;
}
export function effects(
  art: ImageData,
  tool: Tool,
  l: Lab,
  inks: RGB[],
  mask: boolean,
) {
  if (tool === "Print Lab") return print(art, l, inks, mask);
  const { width: w, height: h, data } = art,
    result = new ImageData(w, h),
    out = result.data;
  const ink = rgb(l.ink),
    paper = rgb(l.paper),
    angle = (l.angle * PI) / 180,
    cs = cos(angle),
    sn = sin(angle);
  const period = (l.size * Math.max(w, h)) / 1000,
    strength = l.intensity / 100;
  const lum = new Float32Array(w * h);
  for (let i = 0; i < lum.length; i++) {
    const c =
      (data[4 * i] * 0.3 + data[4 * i + 1] * 0.59 + data[4 * i + 2] * 0.11) /
      255;
    lum[i] = clamp((((l.invert ? c : 1 - c) - 0.5) * l.contrast) / 100 + 0.5);
  }
  const sample = (x: number, y: number) =>
    lum[clamp(Math.round(y), 0, h - 1) * w + clamp(Math.round(x), 0, w - 1)];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        val = lum[i],
        a = (x * cs - y * sn) / period,
        b = (x * sn + y * cs) / period;
      const u = fract(a) - 0.5,
        v = fract(b) - 0.5;
      const cell = sample(
        x - (u * cs + v * sn) * period,
        y - (-u * sn + v * cs) * period,
      );
      let amount = val,
        col = ink;
      if (tool === "Engrave") {
        const wave =
          l.style === 0 ? sin(a * 0.68 + val * 3) * strength * 0.38 : 0;
        const dist =
          l.style === 2 ? sqrtStar(u, v) : abs(fract(b + wave) - 0.5) * 2;
        amount = clamp((val * (0.6 + strength) - dist) * period + 0.5);
      } else if (tool === "DotGrid") {
        const d = l.style === 1 ? max(abs(u), abs(v)) : hypot(u, v);
        const radius = Math.sqrt(cell) * (0.28 + strength * 0.48);
        amount =
          clamp((radius - d) * period + 0.5) *
          (l.style === 2 ? clamp((d - radius * 0.55) * period + 0.5) : 1);
      } else if (tool === "Spray") {
        const scale = l.style === 0 ? 1 : l.style === 1 ? 3 : 2;
        const dx = noise(floor(x / scale), floor(y / scale)) - 0.5,
          dy = noise(floor(y / scale), floor(x / scale) + 8) - 0.5;
        const density = sample(x + dx * period * 4, y + dy * period * 4);
        amount =
          noise(x, y) < density * (0.4 + strength)
            ? 1
            : l.style === 2
              ? val * 0.38
              : 0;
      } else if (tool === "Heat") {
        const t = val + sin(b * 0.61 + val * 3) * strength * 0.18;
        col =
          l.style === 0
            ? wheel(4.5 - 4.8 * t)
            : l.style === 1
              ? [t * 360, t * t * 300, 110 + 120 * sin(t * 7)]
              : [255 * t, 210 * t, 65 + 170 * t];
        amount = 1;
      } else if (tool === "Extrusion Lab") {
        amount = val > 0.6 ? 1 : 0;
        if (!amount)
          for (let step = 1; step <= period; step += 2) {
            const px = x - cs * step,
              py = y - sn * step;
            if (px < 0 || py < 0 || px >= w || py >= h) break;
            if (sample(px, py) > 0.6) {
              amount =
                l.style === 2
                  ? Number(step % 10 === 1)
                  : l.style === 1
                    ? 0.22 + (floor(step / 10) % 2) * 0.45
                    : 1 - ((strength * step) / period) * 0.8 - strength * 0.4;
              break;
            }
          }
      }
      for (let k = 0; k < 3; k++)
        out[4 * i + k] = paper[k] + (col[k] - paper[k]) * amount;
      out[4 * i + 3] = 255;
    }
  return result;
}
function sqrtStar(u: number, v: number) {
  return (Math.sqrt(abs(u)) + Math.sqrt(abs(v))) ** 2;
}
