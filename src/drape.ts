import { clamp, type Pull, type Point, type Fabric, type Quad } from "./model";
const { cos, sin, exp, hypot } = Math;
// Solve the broad displacement field on a small grid, separately from
// submillimetre thread coordinates. Each pull has a compressed leading
// edge and two receding pleats in its wake.
export function drape(
  pulls: Pull[],
  seed: number,
  aspect: number,
  pad: number,
) {
  const n = 160,
    stride = n + 1,
    scale = 1 - 2 * pad;
  const grid = new Float32Array(stride * stride * 3);
  const strokes = pulls.map(({ x, y, dx, dy, r }) => {
    const d = hypot(dx * aspect, dy) || 1e-8;
    const length = Math.min(d, r * 0.47);
    return { x, y, r, ux: (dx * aspect) / d, uy: dy / d, length };
  });
  const phase = 2.7 * seed;
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const u = (i / n - pad) / scale,
        v = (j / n - pad) / scale;
      let a = 0,
        b = 0,
        h = 0;
      if (seed) {
        const t = 22 * u + 3 * sin(v * 5 + phase) + phase;
        const k = 18 * v + 4 * sin(6 * u + phase);
        const ridge = sin(t) * cos(10 * v + u * 5);
        a += 0.013 * ridge + 0.007 * sin(k);
        b +=
          0.013 * cos(k) * cos(t * 0.3) + 0.005 * sin(21 * v + 32 * u + phase);
        h =
          0.012 * ridge - 0.009 * sin(k) + 0.002 * cos(52 * u + 13 * v + phase);
      }
      for (const s of strokes) {
        const x = (u - s.x) * aspect,
          y = v - s.y;
        const along = (x * s.ux + y * s.uy - s.length) / s.r;
        const across = (y * s.ux - x * s.uy) / s.r;
        const falloff = along * along + across * across;
        if (falloff > 3.5) continue;
        const energy = s.length * exp(-2.2 * falloff);
        const ripple = across * (12 + 4 * along) + 0.5 * sin(6 * along);
        const pleat = 0.11 * sin(ripple);
        a -= (energy * (s.ux - s.uy * pleat)) / aspect;
        b -= energy * (s.uy + s.ux * pleat);
        h += energy * (0.21 * cos(ripple) + 0.14 * sin(7 * along) + 0.24);
      }
      const idx = (j * stride + i) * 3;
      grid[idx] = a;
      grid[idx + 1] = b;
      grid[idx + 2] = h;
    }
  // Directional lighting from the local fabric height gradient.
  const lit = grid.slice();
  for (let j = 1; j < n; j++)
    for (let i = 1; i < n; i++) {
      const k = (j * stride + i) * 3 + 2;
      const dx = ((grid[k + 3] - grid[k - 3]) * n * scale) / (2 * aspect);
      const dy =
        (grid[k + stride * 3] - grid[k - stride * 3]) * n * scale * 0.5;
      lit[k] =
        clamp(
          (1 + 0.52 * dy + 0.36 * dx) / Math.sqrt(1 + dx * dx + dy * dy) -
            Math.max(0, -grid[k]) * 3,
          0.35,
          1.35,
        ) - 1;
    }
  const result = [0, 0, 0];
  return (x: number, y: number) => {
    const ix = Math.floor(x * n),
      iy = Math.floor(y * n),
      tx = x * n - ix,
      ty = y * n - iy;
    const at = (iy * stride + ix) * 3;
    for (let k = 0; k < 3; k++) {
      const a = at + k,
        b = a + stride * 3;
      result[k] =
        (lit[a] * (1 - tx) + lit[a + 3] * tx) * (1 - ty) +
        (lit[b] * (1 - tx) + lit[b + 3] * tx) * ty;
    }
    return result;
  };
}

// Ink is sampled from the flat document. Solve the reverse mapping for
// Typefold handles so that an existing crease follows the pulled fabric.
export function clothProjection(f: Fabric | null, aspect: number) {
  if (!f || (!f.pulls.length && !f.crumple)) return null;
  const pad = f.margin / 100,
    scale = 1 - 2 * pad;
  const field = drape(f.pulls, f.crumple, aspect, pad);
  const source = ([x, y]: Point): Point => {
    const [a, b] = field(
      clamp(x * scale + pad, 0, 0.999999),
      clamp(y * scale + pad, 0, 0.999999),
    );
    return [x + a, y + b];
  };
  function project([x, y]: Point): Point {
    let u = x,
      v = y,
      best: Point = [x, y],
      error = Infinity;
    for (let i = 0; i < 16; i++) {
      const [s, t] = source([u, v]);
      const e = (s - x) ** 2 + (t - y) ** 2;
      if (e < error) {
        best = [u, v];
        error = e;
      }
      if (e < 1e-10) break;
      u += (x - s) * 0.8;
      v += (y - t) * 0.8;
    }
    return best;
  }
  function outline(q: Quad) {
    return q.flatMap(([x, y], index) => {
      const [a, b] = q[(index + 1) % 4];
      return Array.from({ length: 32 }, (_, i) =>
        project([x + ((a - x) * i) / 32, y + ((b - y) * i) / 32]),
      );
    });
  }
  return { source, project, outline };
}
