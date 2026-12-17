export const tools = [
  "Typefold",
  "Extrusion Lab",
  "Print Lab",
  "Stitch Lab",
  "DotGrid",
  "Engrave",
  "Spray",
  "Heat",
] as const;
export type Tool = (typeof tools)[number];
export const ratios = ["Fit", "1:1", "9:16", "16:9"];
export const fonts = [
  "Open Sans",
  "Inter",
  "Anton",
  "Bodoni Moda",
  "Space Mono",
  "Georgia",
  "Arial",
];
export const folds = ["Pinch", "Ridge", "Slant"];
export const palettes = [
  ["Lilac", "#bd93ef", "#251733", "#fff4da"],
  ["Ivory", "#f2ebdf", "#101010", "#e94224"],
  ["Cobalt", "#3521e6", "#efdef4", "#fae6ed"],
  ["Acid", "#ccfa3e", "#1c2419", "#5655fe"],
  ["Ink", "#161519", "#eeeeea", "#ff682d"],
  ["Cherry", "#ed0000", "#000000", "#ffffff"],
  ["Peach", "#ffa18a", "#3e2f95", "#fff5e0"],
  ["Saffron", "#ffb614", "#24211d", "#743040"],
  ["Porcelain", "#f6f7ee", "#1232bb", "#ef391e"],
  ["Moss", "#334937", "#e5ef89", "#ff9da7"],
  ["Glacier", "#a7d6fb", "#061e43", "#f7faf1"],
  ["Plum", "#4b1738", "#ffa9c8", "#f4cc62"],
  ["Graphite", "#343537", "#babcc3", "#ffffff"],
  ["Pool", "#42cfc2", "#012935", "#fffeea"],
];
export const styles = [
  "Damask",
  "Fine damask",
  "Satin gloss",
  "Silk",
  "Taffeta",
  "Chunky",
  "Vintage",
  "Herringbone",
  "Basket",
  "Denim",
  "Linen",
];
export const weaves = [
  "Damask",
  "Satin",
  "Taffeta",
  "Herringbone",
  "Basket",
  "Twill",
];
export const clothPresets = [
  [0, 640, 35],
  [0, 1050, 43],
  [1, 290, 88],
  [1, 930, 64],
  [2, 480, 28],
  [2, 120, 23],
  [0, 215, 12],
  [3, 290, 38],
  [4, 180, 28],
  [5, 390, 21],
  [2, 230, 9],
];
export type Point = [number, number];
export type Quad = [Point, Point, Point, Point];
export const clamp = (n: number, min = 0, max = 1) =>
  Math.max(min, Math.min(n, max));
export function box(text = "TYPE", color = "#000000") {
  return {
    text,
    color,
    gradient: false,
    end: "#ffaf86",
    font: fonts[0],
    bold: false,
    italic: false,
    wrap: true,
    align: 0,
    outline: false,
    tracking: -0.01,
    leading: 1.12,
    q: [
      [0.045, 0.045],
      [0.955, 0.045],
      [0.955, 0.955],
      [0.045, 0.955],
    ] as Quad,
  };
}
export type Box = ReturnType<typeof box>;
export function layer() {
  const l = {
    boxes: [box(), box("GREAT", "#ffffff")],
    side: false,
    detached: false,
    preset: 0,
    fold: 0,
    depth: 57,
    x: 0,
    y: 0,
  };
  layout(l);
  return l;
}
export type Layer = ReturnType<typeof layer>;
export function layout(l: Layer) {
  const n = l.boxes.length,
    pad = 0.045;
  const pair = (i: number): Point[] => {
    const y = pad + ((1 - 2 * pad) * i) / n;
    const inside = i > 0 && i < n;
    let a = pad,
      b = 1 - pad,
      tilt = 0;
    if (l.preset === 0 && inside) {
      a = 0.27;
      b = 0.695;
      tilt = 0.026;
    }
    if (l.preset === 1 && !inside) {
      a = 0.23;
      b = 0.77;
    }
    if (l.preset === 2) {
      a = i % 2 ? 0.24 : 0.045;
      b = a + 0.715;
    }
    const mid = y - (inside && l.preset === 0 ? 0.025 : 0);
    return l.side
      ? [
          [mid - tilt, a],
          [mid + tilt, b],
        ]
      : [
          [a, mid - tilt],
          [b, mid + tilt],
        ];
  };
  l.boxes.forEach((b, i) => {
    const [a, c] = pair(i),
      [d, e] = pair(i + 1);
    b.q = l.side ? [a, d, e, c] : [a, c, e, d];
  });
  l.depth = [57, -40, 0][l.preset];
  l.x = l.y = 0;
  l.fold = 0;
}
export function seam(l: Layer, i = l.fold) {
  return l.side
    ? [1, 2].map((k) => l.boxes[i].q[k])
    : [3, 2].map((k) => l.boxes[i].q[k]);
}
export function move(l: Layer, i: number, k: number, p: Point) {
  l.boxes[i].q[k] = p;
  if (l.detached) return;
  const prev = l.side ? k === 0 || k === 3 : k < 2;
  const other = l.boxes[i + (prev ? -1 : 1)];
  if (other) other.q[k ^ (l.side ? 1 : 3)] = [...p];
}
export function adjust(l: Layer, property: "x" | "y" | "depth", value: number) {
  const prior = l.boxes.map((b) => structuredClone(b.q));
  const diff = value - l[property];
  const [a, b] = seam(l),
    axis = l.side ? 1 : 0;
  const scale = (1 - value / 100) / Math.max(0.05, 1 - l.depth / 100);
  const center = (a[axis] + b[axis]) / 2;
  [a, b].forEach((v, i) => {
    const p: Point = [...v];
    if (property === "depth") p[axis] = center + (p[axis] - center) * scale;
    else p[property === "x" ? 0 : 1] += diff / 100;
    move(l, l.fold, l.side ? 1 + i : 3 - i, p);
  });
  constrain(l, prior);
  readFold(l);
}
export function typeDefaults() {
  return {
    layers: [layer()],
    li: 0,
    bi: 1,
    guides: true,
    bg: "#ed0000",
    end: "#5227f4",
    fill: 0,
    image: "",
    aspect: 1,
    copy: false,
    ratio: 1,
  };
}
export type TypeState = ReturnType<typeof typeDefaults>;
export function material() {
  return {
    style: 0,
    weave: 0,
    picks: 640,
    sheen: 35,
    count: 3,
    colors: [] as string[],
    warp: "",
    embroidered: [] as boolean[],
    height: 140,
    density: 0.4,
    length: 3,
    angle: 45,
    wobble: 25,
    roughness: 35,
    crumple: 0,
    pulls: [] as Pull[],
    motif: 0,
    repeat: 12,
    margin: 10,
    back: "#29292c",
    shadow: 55,
  };
}
export type Pull = { x: number; y: number; dx: number; dy: number; r: number };
export type Fabric = ReturnType<typeof material>;
export const finishes = [
  "Base",
  "Paper",
  "Ink",
  "Pigment",
  "Gloss",
  "Foil",
  "Holo",
];
export const patterns = [
  "Liquid chrome",
  "Pearl",
  "Lime",
  "Rose",
  "Dots",
  "Reflex",
  "Confetti",
  "Jungle",
];
export const looks: Record<Tool, string[]> = {
  Typefold: folds,
  "Stitch Lab": styles,
  "Print Lab": finishes,
  "Extrusion Lab": ["Solid", "Steps", "Wire"],
  DotGrid: ["Circles", "Squares", "Rings"],
  Engrave: ["Etching", "Straight", "Stars"],
  Spray: ["Mist", "Speckle", "Dust"],
  Heat: ["Thermal", "Infrared", "Solar"],
};
export function labDefaults(tool: Tool) {
  return {
    cloth: material(),
    style: 0,
    ink: tool === "Engrave" ? "#10251b" : "#191822",
    paper: tool === "Engrave" ? "#e7e2c8" : "#f1ecdf",
    size: tool === "Extrusion Lab" ? 80 : 14,
    angle: tool === "Extrusion Lab" ? 45 : 24,
    contrast: 105,
    intensity: 60,
    invert: false,
    light: 35,
    print: Array.from({ length: 6 }, (_, i) => ({
      finish: [1, 5, 6, 2, 2, 2][i],
      press: 0,
      pattern: 6,
      tint: i === 1 ? "#e2af55" : "#cc5353",
      texture: 0,
      enabled: true,
    })),
    selected: 1,
  };
}
export type Lab = ReturnType<typeof labDefaults>;
export type Project = {
  tool: Tool;
  type: TypeState;
  labs: Partial<Record<Tool, Lab>>;
  order: Tool[];
  muted: Tool[];
  swatches: string[][];
  samples: { name: string; cloth: Fabric }[];
  shapes: { name: string; layer: Layer }[];
};
export const initial = (): Project => ({
  tool: "Typefold",
  type: typeDefaults(),
  labs: {},
  order: [],
  muted: [],
  swatches: [],
  samples: [],
  shapes: [],
});
export function aspectOf(o: { ratio: number; aspect: number }) {
  return [clamp(o.aspect, 0.15, 6), 1, 9 / 16, 16 / 9][o.ratio];
}
export function dimensions(aspect: number, max = 1800) {
  return [
    Math.round(max * Math.min(1, aspect)),
    Math.round(max / Math.max(1, aspect)),
  ] as const;
}

export function applied(p: Project) {
  return p.order.filter((t) => !p.muted.includes(t));
}
export function selectTool(p: Project, tool: Tool) {
  if (tool !== "Typefold" && !p.order.includes(tool)) {
    p.order.push(tool);
    p.labs[tool] = labDefaults(tool);
  }
  p.muted = p.muted.filter((t) => t !== tool);
  p.tool = tool;
}
export function removeTool(p: Project, tool: Tool) {
  p.order = p.order.filter((t) => t !== tool);
  p.muted = p.muted.filter((t) => t !== tool);
  delete p.labs[tool];
  if (p.tool === tool) p.tool = applied(p).at(-1) ?? "Typefold";
}
export function makeFlat(f: Fabric) {
  f.crumple = 0;
  f.pulls = [];
}

// A projective face has a horizon at a collapsed or reversed edge. Limit
// the motion along the user's drag before that edge crosses another.
export function constrain(layer: Layer, prior: Quad[]) {
  const target = layer.boxes.map((b) => b.q);
  function valid(fraction: number) {
    const corners = target.map(
      (quad, i) =>
        quad.map(([x, y], j) => {
          const [ox, oy] = prior[i][j];
          return [ox + fraction * (x - ox), oy + fraction * (y - oy)];
        }) as Quad,
    );
    return corners.every((q) =>
      q.every(([x, y], k) => {
        const [bx, by] = q[(k + 1) % 4],
          [cx, cy] = q[(k + 2) % 4];
        return (bx - x) * (cy - y) - (by - y) * (cx - x) > 0.001;
      }),
    );
  }
  if (valid(1)) return;
  let low = 0,
    high = 1;
  for (let i = 0; i < 12; i++) {
    const mid = (high + low) / 2;
    if (valid(mid)) low = mid;
    else high = mid;
  }
  layer.boxes.forEach(
    (b, i) =>
      (b.q = prior[i].map(([x, y], j) => [
        x + (target[i][j][0] - x) * low,
        y + (target[i][j][1] - y) * low,
      ]) as Quad),
  );
}
export function readFold(l: Layer) {
  if (l.boxes.length < 2) return;
  const [a, b] = seam(l),
    ax = l.side ? 1 : 0,
    perp = 1 - ax;
  const center = (a[perp] + b[perp]) / 2;
  const baseline =
    0.045 +
    (0.91 * (l.fold + 1)) / l.boxes.length -
    (l.preset === 0 ? 0.025 : 0);
  const delta = Math.round((center - baseline) * 100);
  const shift = Math.round(
    ((a[ax] + b[ax]) * 0.5 - (l.preset === 0 ? 0.4825 : 0.5)) * 100,
  );
  l.x = clamp(l.side ? delta : shift, -50, 50);
  l.y = clamp(l.side ? shift : delta, -50, 50);
  l.depth = clamp(
    Math.round(
      100 *
        (1 -
          (b[ax] - a[ax]) /
            (l.preset === 1 ? 0.65 : l.preset === 2 ? 0.715 : 0.99)),
    ),
    -90,
    90,
  );
}
