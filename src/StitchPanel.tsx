import { Columns2, Plus } from "lucide-react";
import {
  makeFlat,
  clamp,
  styles,
  weaves,
  clothPresets,
  type Fabric,
} from "./model";
import { Section, Choice, Slide, Color, Swatch } from "./controls";

type FabricProps = {
  f: Fabric;
  palette: string[];
  edit: (fn: (f: Fabric) => void, key?: string) => void;
};
function Draft({ f, edit }: FabricProps) {
  const n = Math.round(10 + f.picks / 92),
    pitch = 268 / n,
    float = [4, 7, 1, 3, 2, 2][f.weave];
  const y = (i: number) => 113 + (i % (float + 1) === 0 ? 10 : -10);
  let path = "M14 " + y(0);
  for (let i = 1; i <= n; i++) {
    const x = 14 + pitch * i;
    path +=
      " H" +
      (x - pitch * 0.85) +
      " C" +
      (x - pitch * 0.48) +
      " " +
      y(i - 1) +
      " " +
      (x - pitch * 0.52) +
      " " +
      y(i) +
      " " +
      (x - pitch * 0.15) +
      " " +
      y(i);
  }
  return (
    <div className="card draft">
      <h3>
        Weave section{" "}
        <span>
          {weaves[f.weave].toLowerCase()} · {f.picks} picks · float {float}
        </span>
      </h3>
      <svg
        viewBox="0 0 300 190"
        aria-label="Weave cross section"
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const r = e.currentTarget.getBoundingClientRect();
          edit((a) => {
            a.picks = clamp(
              Math.round(100 + (1200 * (e.clientX - r.left)) / r.width),
              100,
              1300,
            );
            a.sheen = clamp(
              Math.round(100 * (1 - (e.clientY - r.top) / r.height)),
              0,
              100,
            );
          }, "weave");
        }}
      >
        {Array.from({ length: 48 }, (_, i) => (
          <path
            key={i}
            d={"M9 " + (12 + i * 3.5) + "h" + (i % 5 === 0 ? 8 : 4)}
            stroke="#737379"
            strokeWidth=".65"
          />
        ))}
        <text x="21" y="13">
          DRAFT
        </text>
        <text x="21" y="80">
          FACE
        </text>
        <text x="21" y="156">
          BACK
        </text>
        {Array.from({ length: 64 }, (_, i) => (
          <rect
            key={i}
            x={226 + (i % 8) * 7}
            y={9 + Math.floor(i / 8) * 7}
            width="6"
            height="6"
            fill={
              ((i % 8) + Math.floor(i / 8) * (f.weave === 1 ? 3 : 1)) %
                (float + 1) ===
              0
                ? "#f4f4f5"
                : "#3e3e44"
            }
          />
        ))}
        {Array.from({ length: n }, (_, i) => (
          <circle
            key={i}
            cx={14 + i * pitch}
            cy="113"
            r={pitch * 0.26}
            fill="#646467"
          />
        ))}
        <path
          d={path}
          fill="none"
          stroke="#f3f3f5"
          strokeLinecap="round"
          strokeWidth={Math.min(9, pitch * 0.45)}
        />
        <circle cx="92" cy="79" r="4" stroke="#ddd" fill="none" />
        <circle cx="92" cy="79" r="1" fill="#ddd" />
        <text x="101" y="81">
          SHEEN {f.sheen}%
        </text>
        <text x="101" y="139">
          PICKS {f.picks}
        </text>
        <path d="M75 137H96m-21 -2v4m21 -4v4" stroke="#999" />
      </svg>
      <Choice
        options={weaves.slice(0, 3)}
        value={f.weave}
        onChange={(i) =>
          edit((a) => {
            a.weave = i;
            a.style = [0, 2, 4, 7, 8, 9][i];
            a.motif = 0;
          })
        }
      />
      <Slide
        label="Picks"
        thin
        min={100}
        max={1300}
        value={f.picks}
        onChange={(v) => edit((a) => (a.picks = v), "picks")}
      />
      <Slide
        label="Sheen"
        thin
        min={0}
        max={100}
        value={f.sheen}
        unit="%"
        onChange={(v) => edit((a) => (a.sheen = v), "sheen")}
      />
      <p>Drag across for picks, up or down for sheen.</p>
    </div>
  );
}
export function StitchPanel(
  props: FabricProps & {
    map: boolean;
    toggle: () => void;
    compare: () => void;
  },
) {
  const { f, edit, palette, map, toggle, compare } = props;
  const color = (i: number) => f.colors[i] || palette[i] || "#111111";
  const slider = (
    key: keyof Fabric,
    label: string,
    min: number,
    max: number,
    unit = "%",
    step = 1,
  ) => (
    <Slide
      label={label}
      value={f[key] as number}
      min={min}
      max={max}
      unit={unit}
      step={step}
      onChange={(v) => edit((a) => Object.assign(a, { [key]: v }), key)}
    />
  );
  return (
    <>
      <Draft {...props} />
      <div className="card">
        <h3>
          Controls{" "}
          <button title="Compare artwork" onClick={compare}>
            <Columns2 />
          </button>
        </h3>
        <p>
          Drag fabric to shape it. Shift-drag to pan. Set a yarn to Embroidered
          to add stitches.
        </p>
        <Section title="Yarns" number="01">
          {slider("count", "Yarns", 2, 8, "")}
          <button className="dark" aria-pressed={map} onClick={toggle}>
            Weave map
          </button>
          <div className="row yarns">
            Yarns{" "}
            {palette.map((_, i) => (
              <Color
                key={i}
                small
                label={"Yarn " + (i + 1)}
                value={color(i)}
                onChange={(v) => edit((a) => (a.colors[i] = v), "yarn" + i)}
              />
            ))}{" "}
            Warp{" "}
            <Color
              small
              label="Warp"
              value={f.warp || color(0)}
              onChange={(v) => edit((a) => (a.warp = v), "warp")}
            />
          </div>
        </Section>
        <Section title="Embroidery" number="02">
          {palette.map((_, i) => (
            <div className="row yarn" key={i}>
              <i style={{ background: color(i) }} />
              {i === 0 ? (
                <>
                  Ground<span>Woven base</span>
                </>
              ) : (
                <>
                  Layer {i}
                  <Choice
                    label={"Layer " + i}
                    options={["Woven", "Embroidered"]}
                    value={Number(!!f.embroidered[i])}
                    onChange={(n) => edit((a) => (a.embroidered[i] = !!n))}
                  />
                </>
              )}
            </div>
          ))}
          {f.embroidered.slice(1, f.count).some(Boolean) ? (
            <>
              {slider("height", "Label height", 30, 290, " mm")}
              {slider("density", "Density", 0.15, 1.1, " mm", 0.01)}
              {slider("length", "Stitch length", 1, 7, " mm", 0.1)}
              {slider("angle", "Fill angle", 0, 180, "°")}
              {slider("wobble", "Edge wobble", 0, 100)}
            </>
          ) : (
            <p>Set a layer to Embroidered to edit stitches.</p>
          )}
        </Section>
        <Section title="Fabric" number="03" open={false}>
          {slider("roughness", "Roughness", 0, 100)}
          <button
            onClick={() =>
              edit((a) => {
                if (a.crumple || a.pulls.length) makeFlat(a);
                else a.crumple = 1;
              })
            }
          >
            {f.crumple || f.pulls.length ? "Lay flat" : "Crumple"}
          </button>
        </Section>
        <Section title="Scene" number="04" open={false}>
          <Color
            label="Backdrop"
            value={f.back}
            onChange={(v) => edit((a) => (a.back = v), "back")}
          />
          {slider("margin", "Margin", 0, 25)}
          {slider("shadow", "Shadow", 0, 100)}
        </Section>
      </div>
    </>
  );
}
export const backdrops = [
  "#29292c",
  "#ebebe8",
  "#121214",
  "#827564",
  "#1d503f",
];
export function StitchRail({
  f,
  edit,
  palette,
  create,
}: FabricProps & { create: () => void }) {
  return (
    <>
      <h3>
        Styles
        <button className="add" title="New material" onClick={create}>
          <Plus />
        </button>
      </h3>
      {styles.map((name, i) => (
        <Swatch
          key={name}
          label={name}
          active={f.style === i}
          onClick={() =>
            edit((a) => {
              a.style = i;
              a.motif = 0;
              a.roughness = [35, 25, 15, 12, 35, 48, 68, 35, 52, 61, 83][i];
              [a.weave, a.picks, a.sheen] = clothPresets[i];
            })
          }
        >
          <b
            className={"pattern weave" + i}
            style={{
              color: f.colors[1] || palette[1],
              backgroundColor: f.colors[0] || palette[0],
            }}
          />
        </Swatch>
      ))}
      <h3>Backdrop</h3>
      {backdrops.map((c, i) => (
        <Swatch
          key={c}
          label={["Slate", "Paper", "Ink", "Sand", "Forest"][i]}
          active={f.back === c}
          onClick={() => edit((a) => (a.back = c))}
        >
          <b style={{ background: c }} />
        </Swatch>
      ))}
    </>
  );
}
