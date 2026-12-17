export type RGB = [number, number, number];
export const rgb = (hex: string): RGB =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
export const hex = (c: number[]) =>
  "#" + c.map((n) => Math.round(n).toString(16).padStart(2, "0")).join("");
function distance(r: number, g: number, b: number, c: RGB) {
  return (r - c[0]) ** 2 + (g - c[1]) ** 2 + (b - c[2]) ** 2;
}
export function nearest(r: number, g: number, b: number, p: RGB[]) {
  let best = Infinity,
    index = 0;
  for (let i = 0; i < p.length; i++) {
    const d = distance(r, g, b, p[i]);
    if (d < best) {
      best = d;
      index = i;
    }
  }
  return index;
}
// Frequency-weighted farthest point sampling preserves small areas of ink.
export function palette(image: ImageData, count: number) {
  const hist = new Map<number, { n: number; c: RGB }>();
  const d = image.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i],
      g = d[i + 1],
      b = d[i + 2],
      key = (r >> 3) * 1024 + (g >> 3) * 32 + (b >> 3);
    const hit = hist.get(key);
    if (hit) hit.n++;
    else hist.set(key, { n: 1, c: [r, g, b] });
  }
  const buckets = [...hist.values()].sort((a, b) => b.n - a.n);
  const result = [buckets[0].c];
  while (result.length < count) {
    let score = -1,
      winner = buckets[0].c;
    for (const { n, c } of buckets) {
      const diff = distance(...c, result[nearest(...c, result)]);
      const s = diff > 625 ? diff * n : 0;
      if (s > score) {
        score = s;
        winner = c;
      }
    }
    if (score === 0)
      winner = result[0].map((v, i) => (v + result.at(-1)![i]) / 2) as RGB;
    result.push(winner);
  }
  return result.map(hex);
}
