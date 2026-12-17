import { useState } from "react";
import {
  ArrowUp,
  ArrowDown,
  X,
  Plus,
  Bold,
  Italic,
  CaseUpper,
  AlignLeft,
  AlignRight,
  AlignCenter,
  SquareDashed,
  ALargeSmall,
  ListStart,
  Sparkle,
} from "lucide-react";
import {
  Section,
  Choice,
  Select,
  Slide,
  Toggle,
  Color,
  Swatch,
} from "./controls";
import {
  type TypeState,
  type Layer,
  box,
  layer,
  layout,
  adjust,
  readFold,
  folds,
  fonts,
  palettes,
} from "./model";
export type TypeProps = {
  t: TypeState;
  edit: (
    fn: (a: TypeState, l: Layer, b: Layer["boxes"][number]) => void,
    key?: string,
  ) => void;
};
export function TypePanel({
  t,
  edit,
  open,
  magic,
}: { open: () => void; magic: () => void } & TypeProps) {
  const [show, setShow] = useState(0),
    [copied, copy] = useState("");
  const l = t.layers[t.li],
    b = l.boxes[t.bi];
  const addBox = (duplicate = false) =>
    edit((a, l, b) => {
      l.boxes.splice(
        ++a.bi,
        0,
        duplicate ? structuredClone(b) : box("TEXT", b.color),
      );
      layout(l);
    });
  const order = (by: number) =>
    edit((a) => {
      const [current] = a.layers.splice(a.li, 1);
      a.li += by;
      a.layers.splice(a.li, 0, current);
    });
  const Align = [AlignLeft, AlignCenter, AlignRight][b.align];
  return (
    <div className="card type">
      <Section number="01" title="Layers">
        <div className="row layers">
          <Select
            label="Layer"
            options={t.layers.map(
              (l, i) =>
                "Layer " +
                (i + 1) +
                " · " +
                l.boxes.length +
                (l.boxes.length === 1 ? " box" : " boxes"),
            )}
            value={t.li}
            onChange={(i) =>
              edit((a) => {
                a.li = i;
                a.bi = 0;
              })
            }
          />
          <button
            title="Bring layer forward"
            disabled={t.li === t.layers.length - 1}
            onClick={() => order(1)}
          >
            <ArrowUp />
          </button>
          <button
            title="Send layer back"
            disabled={!t.li}
            onClick={() => order(-1)}
          >
            <ArrowDown />
          </button>
          <button
            title="Remove layer"
            disabled={t.layers.length === 1}
            onClick={() =>
              edit((a) => {
                a.layers.splice(a.li, 1);
                a.li = 0;
                a.bi = 0;
              })
            }
          >
            <X />
          </button>
          <button
            title="Add layer"
            onClick={() =>
              edit((a) => {
                const fresh = layer();
                fresh.boxes = [box("TEXT", "#ffffff")];
                fresh.boxes[0].q = [
                  [0.23, 0.38],
                  [0.77, 0.38],
                  [0.77, 0.62],
                  [0.23, 0.62],
                ];
                a.li = a.layers.push(fresh) - 1;
                a.bi = 0;
              })
            }
          >
            <Plus />
          </button>
        </div>
        <div className="row tabs">
          {l.boxes.map((_, i) => (
            <button
              key={i}
              aria-pressed={i === t.bi}
              onClick={() => edit((a) => (a.bi = i))}
            >
              Box {i + 1}
            </button>
          ))}
          <button disabled={l.boxes.length >= 8} onClick={() => addBox()}>
            + Box
          </button>
        </div>
        <textarea
          aria-label="Box text"
          value={b.text}
          maxLength={400}
          onChange={(e) =>
            edit((_, __, b) => (b.text = e.target.value), "text" + t.li + t.bi)
          }
        />
        <div className="row">
          <Toggle
            value={b.wrap}
            label="Auto wrap"
            onChange={() => edit((_, __, b) => (b.wrap = !b.wrap))}
          />
          <button onClick={() => addBox(true)} disabled={l.boxes.length >= 8}>
            Duplicate
          </button>
          <button
            disabled={l.boxes.length === 1}
            onClick={() =>
              edit((a, l) => {
                l.boxes.splice(a.bi, 1);
                a.bi = Math.max(0, a.bi - 1);
                layout(l);
              })
            }
          >
            Remove
          </button>
        </div>
      </Section>
      <Section number="02" title="Text settings" sub={"Box " + (t.bi + 1)}>
        <div className="row typeface">
          Typeface
          <Select
            label="Typeface"
            options={fonts}
            value={fonts.indexOf(b.font)}
            onChange={(i) => edit((_, __, b) => (b.font = fonts[i]))}
          />
        </div>
        <div className="row format">
          <button
            title="Bold"
            aria-pressed={b.bold}
            onClick={() => edit((_, __, b) => (b.bold = !b.bold))}
          >
            <Bold />
          </button>
          <button
            title="Italic"
            aria-pressed={b.italic}
            onClick={() => edit((_, __, b) => (b.italic = !b.italic))}
          >
            <Italic />
          </button>
          <button
            title="Change case"
            onClick={() =>
              edit(
                (_, __, b) =>
                  (b.text =
                    b.text === b.text.toUpperCase()
                      ? b.text.toLowerCase()
                      : b.text.toUpperCase()),
              )
            }
          >
            <CaseUpper />
          </button>
          <button
            title="Cycle alignment"
            onClick={() => edit((_, __, b) => (b.align = (b.align + 1) % 3))}
          >
            <Align />
          </button>
          <button
            title="Outline"
            aria-pressed={b.outline}
            onClick={() => edit((_, __, b) => (b.outline = !b.outline))}
          >
            <SquareDashed />
          </button>
          <button
            title="Letter spacing"
            aria-pressed={show === 1}
            onClick={() => setShow(show === 1 ? 0 : 1)}
          >
            <ALargeSmall />
          </button>
          <button
            title="Line height"
            aria-pressed={show === 2}
            onClick={() => setShow(show === 2 ? 0 : 2)}
          >
            <ListStart />
          </button>
        </div>
        {show === 1 && (
          <Slide
            label="Letter spacing"
            min={-0.1}
            max={0.3}
            step={0.01}
            unit="em"
            value={b.tracking}
            onChange={(v) => edit((_, __, b) => (b.tracking = v), "tracking")}
          />
        )}
        {show === 2 && (
          <Slide
            label="Line height"
            min={0.7}
            max={2}
            step={0.01}
            unit="em"
            value={b.leading}
            onChange={(v) => edit((_, __, b) => (b.leading = v), "leading")}
          />
        )}
      </Section>
      <Section number="03" title="Fold">
        <Toggle
          label="Detach text boxes"
          value={l.detached}
          onChange={() =>
            edit((_, l) => {
              l.detached = !l.detached;
              if (!l.detached)
                l.boxes.slice(1).forEach((b, i) => {
                  for (const k of l.side ? [0, 3] : [0, 1])
                    b.q[k] = [...l.boxes[i].q[k ^ (l.side ? 1 : 3)]];
                });
            })
          }
        />
        {l.boxes.length > 1 && (
          <>
            <Choice
              options={["Stacked", "Side by side"]}
              value={+l.side}
              onChange={(i) =>
                edit((_, l) => {
                  l.side = !!i;
                  layout(l);
                })
              }
            />
            <div className="row">
              Edit fold
              <Select
                label="Edit fold"
                value={l.fold}
                options={l.boxes
                  .slice(1)
                  .map((_, i) => "Box " + (i + 1) + " / " + (i + 2))}
                onChange={(i) =>
                  edit((a, l) => {
                    l.fold = i;
                    readFold(l);
                    a.bi = i;
                  })
                }
              />
            </div>
            {(["depth", "x", "y"] as const).map((key, i) => (
              <Slide
                key={key}
                label={["Fold depth", "Horizontal shift", "Vertical shift"][i]}
                min={i ? -50 : -90}
                max={i ? 50 : 90}
                unit="%"
                signed
                value={l[key]}
                onChange={(v) => edit((_, l) => adjust(l, key, v), key)}
              />
            ))}
          </>
        )}
        <Toggle
          label="Guides"
          right
          value={t.guides}
          onChange={() => edit((a) => (a.guides = !a.guides))}
        />
      </Section>
      <Section number="04" title="Colour">
        <button className="magic" onClick={magic}>
          <Sparkle fill="currentColor" /> Magic colour
        </button>
        <span>
          Text <small>Box {t.bi + 1}</small>
        </span>
        <Choice
          options={["Colour", "Gradient"]}
          value={+b.gradient}
          onChange={(i) => edit((_, __, b) => (b.gradient = !!i))}
        />
        <Color
          label="Text colour"
          value={b.color}
          onChange={(v) => edit((_, __, b) => (b.color = v), "textcolor")}
        />
        {b.gradient && (
          <Color
            label="End colour"
            value={b.end}
            onChange={(v) => edit((_, __, b) => (b.end = v), "end")}
          />
        )}
        <div className="row">
          <button
            onClick={() => {
              copy(b.color);
              navigator.clipboard?.writeText(b.color).catch(() => {});
            }}
          >
            {copied === b.color ? "Copied" : "Copy colour"}
          </button>
          <button
            disabled={!copied}
            onClick={() => edit((_, __, b) => (b.color = copied))}
          >
            Apply copied fill
          </button>
        </div>
        <span>Background</span>
        <Choice
          options={["Colour", "Gradient", "Image"]}
          value={t.fill}
          onChange={(i) =>
            i === 2 && !t.image ? open() : edit((a) => (a.fill = i))
          }
        />
        {t.fill === 2 ? (
          <button onClick={open}>Replace image</button>
        ) : (
          <Color
            label="Background colour"
            value={t.bg}
            onChange={(v) => edit((a) => (a.bg = v), "bg")}
          />
        )}
        {t.fill === 1 && (
          <Color
            label="Gradient end"
            value={t.end}
            onChange={(v) => edit((a) => (a.end = v), "endbg")}
          />
        )}
      </Section>
      <Section number="05" title="Effects" sub="All layers">
        <Toggle
          value={t.copy}
          label="Print & copy"
          onChange={() => edit((a) => (a.copy = !a.copy))}
        />
      </Section>
    </div>
  );
}
export function TypeRail({
  t,
  edit,
  magic,
  palette,
  create,
}: TypeProps & {
  create: (kind: string) => void;
  magic: () => void;
  palette: (i: number) => void;
}) {
  return (
    <>
      <h3>
        Folds
        <button
          className="add"
          title="Save fold preset"
          onClick={() => create("fold")}
        >
          <Plus />
        </button>
      </h3>
      {folds.map((name, i) => (
        <Swatch
          key={name}
          label={name}
          active={t.layers[t.li].preset === i}
          onClick={() =>
            edit((_, l) => {
              l.preset = i;
              layout(l);
            })
          }
        >
          <svg viewBox="0 0 32 22" className="fold">
            <path
              fill="white"
              d={
                ["M1 2H31L23 10H9Z", "M9 2H23L31 10H1Z", "M1 2H22L31 10H10Z"][i]
              }
            />
            <path
              fill="#88888a"
              d={
                [
                  "M9 12H23L31 20H1Z",
                  "M1 12H31L23 20H9Z",
                  "M10 12H31L22 20H1Z",
                ][i]
              }
            />
          </svg>
        </Swatch>
      ))}
      <h3>
        Colour
        <button
          className="add"
          title="New palette"
          onClick={() => create("palette")}
        >
          <Plus />
        </button>
      </h3>
      <Swatch label="Magic" active={false} onClick={magic}>
        <b className="rainbow" />
      </Swatch>
      {palettes.map(([name, color], i) => (
        <Swatch
          key={name}
          label={name}
          active={!t.fill && t.bg === color}
          onClick={() => palette(i)}
        >
          <b style={{ background: color }} />
        </Swatch>
      ))}
    </>
  );
}
