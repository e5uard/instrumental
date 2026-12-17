import { useState } from "react";
import { type Tool, type Lab, looks, finishes, patterns } from "./model";
import {
  Section,
  Choice,
  Color,
  Slide,
  Toggle,
  Swatch,
  Select,
} from "./controls";
type Props = {
  tool: Tool;
  l: Lab;
  edit: (fn: (a: Lab) => void, key?: string) => void;
};
function Print({ l, edit, palette }: { palette: string[] } & Props) {
  const [tab, set] = useState(1);
  const p = l.print[l.selected];
  const setLayer = (part: Partial<typeof p>, key?: string) =>
    edit((a) => Object.assign(a.print[l.selected], part), key);
  return (
    <div className="card print">
      <Choice
        options={["Print", "Layers", "Scene"]}
        value={tab}
        onChange={set}
      />
      {tab === 0 ? (
        <>
          <h3>Paper stock</h3>
          <p>Set the texture across all colour layers.</p>
          <Choice
            options={["Stock", "Smooth", "Grain"]}
            value={l.print[0].texture}
            onChange={(i) =>
              edit((a) => a.print.forEach((p) => (p.texture = i)))
            }
          />
        </>
      ) : tab === 2 ? (
        <>
          <h3>Studio lighting</h3>
          <p>Drag on the print to move the light across reflective finishes.</p>
          <Slide
            label="Light position"
            min={0}
            max={100}
            unit="%"
            value={l.light}
            onChange={(v) => edit((a) => (a.light = v), "light")}
          />
        </>
      ) : (
        <>
          <div className="inks">
            {palette.map((color, i) => (
              <button
                key={i}
                aria-pressed={l.selected === i}
                onClick={() => edit((a) => (a.selected = i))}
              >
                <i style={{ background: color }} />
                <div>
                  Colour {i + 1}
                  <p>
                    {l.print[i].enabled
                      ? finishes[l.print[i].finish]
                      : "Hidden"}
                  </p>
                </div>
              </button>
            ))}
          </div>
          <Toggle
            right
            label={"Colour " + (l.selected + 1)}
            value={p.enabled}
            onChange={() => setLayer({ enabled: !p.enabled })}
          />
          <div className="row">
            Finish
            <Select
              label="Finish"
              options={finishes}
              value={p.finish}
              onChange={(i) => setLayer({ finish: i })}
            />
          </div>
          <div className="row">
            Press
            <Choice
              options={["Flat", "Deboss", "Emboss"]}
              value={p.press}
              onChange={(i) => setLayer({ press: i })}
            />
          </div>
          <div className="row">
            Texture
            <Select
              label="Texture"
              options={["Stock", "Smooth", "Grain"]}
              value={p.texture}
              onChange={(i) => setLayer({ texture: i })}
            />
          </div>
          {(p.finish === 5 || p.finish === 6) && (
            <Color
              label="Material"
              value={p.tint}
              onChange={(v) => setLayer({ tint: v }, "tint")}
            />
          )}
          {p.finish === 6 && (
            <>
              <h3>Patterns</h3>
              <div className="patterns">
                {patterns.map((name, i) => (
                  <button
                    key={i}
                    aria-pressed={p.pattern === i}
                    onClick={() => setLayer({ pattern: i })}
                  >
                    <i className={"holo h" + i} />
                    {name}
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
export function LabPanel(props: Props & { palette: string[] }) {
  const { tool, l, edit } = props;
  const [tab, set] = useState(1);
  if (tool === "Print Lab") return <Print {...props} />;
  const lines = tool === "Engrave";
  const tabs = ["Artwork", lines ? "Lines" : "Style", "Ink"];
  return (
    <div className="card lab">
      <Choice options={tabs} value={tab} onChange={set} />
      {tab === 0 ? (
        <Section title="Artwork" number="01">
          <Slide
            label="Contrast"
            min={10}
            max={240}
            value={l.contrast}
            unit="%"
            onChange={(v) => edit((a) => (a.contrast = v), "contrast")}
          />
          <Toggle
            label="Invert"
            value={l.invert}
            onChange={() => edit((a) => (a.invert = !a.invert))}
          />
        </Section>
      ) : tab === 1 ? (
        <>
          <Section title="Style" number="01">
            <div className="choices">
              {looks[tool].map((s, i) => (
                <button
                  key={s}
                  aria-pressed={i === l.style}
                  onClick={() => edit((a) => (a.style = i))}
                >
                  <i
                    className={"icon " + (lines ? "lines" : "") + " icon" + i}
                  />
                  {s}
                </button>
              ))}
            </div>
            {lines && (
              <p>
                {
                  [
                    "Etching curves the lines with changes in tone.",
                    "Straight lines vary in width with the artwork.",
                    "Star-shaped marks grow in darker areas.",
                  ][l.style]
                }
              </p>
            )}
          </Section>
          <Section title={lines ? "Lines" : "Controls"} number="02">
            <Slide
              label={tool === "Extrusion Lab" ? "Depth" : "Scale"}
              min={3}
              max={tool === "Extrusion Lab" ? 180 : 70}
              value={l.size}
              onChange={(v) => edit((a) => (a.size = v), "size")}
            />
            {tool !== "Spray" && (
              <Slide
                label="Angle"
                min={-180}
                max={180}
                value={l.angle}
                unit="°"
                onChange={(v) => edit((a) => (a.angle = v), "angle")}
              />
            )}
            <Slide
              label="Intensity"
              min={0}
              max={100}
              value={l.intensity}
              unit="%"
              onChange={(v) => edit((a) => (a.intensity = v), "intensity")}
            />
          </Section>
        </>
      ) : tool === "Heat" ? (
        <Section title="Spectrum" number="03">
          <Choice
            options={looks[tool]}
            value={l.style}
            onChange={(i) => edit((a) => (a.style = i))}
          />
        </Section>
      ) : (
        <Section title="Ink" number="03">
          <Color
            label="Ink"
            value={l.ink}
            onChange={(v) => edit((a) => (a.ink = v), "ink")}
          />
          <Color
            label="Paper"
            value={l.paper}
            onChange={(v) => edit((a) => (a.paper = v), "paper")}
          />
          <button
            onClick={() =>
              edit((a) => {
                [a.ink, a.paper] = [a.paper, a.ink];
              })
            }
          >
            Swap colours
          </button>
        </Section>
      )}
    </div>
  );
}
export function LabRail({ tool, l, edit }: Props) {
  const print = tool === "Print Lab";
  return (
    <>
      <h3>{print ? "Finish" : "Styles"}</h3>
      {looks[tool].map((name, i) => (
        <Swatch
          label={name}
          key={name}
          active={(print ? l.print[l.selected].finish : l.style) === i}
          onClick={() =>
            edit((a) => {
              if (print) a.print[a.selected].finish = i;
              else a.style = i;
            })
          }
        >
          <b
            className={
              print
                ? "holo h" + i
                : "icon " + (tool === "Engrave" ? "lines" : "") + " icon" + i
            }
          />
        </Swatch>
      ))}
      {!print && tool !== "Heat" && (
        <>
          <h3>Ink</h3>
          {["#191822", "#10251b", "#2626d2", "#df3217", "#6a2149"].map(
            (color, i) => (
              <Swatch
                key={color}
                label={["Carbon", "Forest", "Blue", "Vermilion", "Wine"][i]}
                active={l.ink === color}
                onClick={() => edit((a) => (a.ink = color))}
              >
                <b style={{ background: color }} />
              </Swatch>
            ),
          )}
        </>
      )}
    </>
  );
}
