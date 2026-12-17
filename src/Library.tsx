import { useState } from "react";
import { Dices, ImagePlus, X, Plus } from "lucide-react";
import { Choice, Color, Select, Slide, Swatch } from "./controls";
import { material, weaves, type Project, type Fabric } from "./model";
import { decode, surface } from "./typefold";
import { palette, hex } from "./palette";

const names: Record<string, string> = {
  black: "#111114",
  white: "#faf9ef",
  cream: "#fff0cd",
  ivory: "#f6efdb",
  silver: "#cecdd4",
  grey: "#797981",
  gray: "#797981",
  blue: "#194bea",
  cobalt: "#3925e6",
  navy: "#11204b",
  indigo: "#262280",
  denim: "#354d81",
  teal: "#088581",
  turquoise: "#15dbcc",
  mint: "#a1ecc4",
  green: "#218351",
  forest: "#164936",
  sage: "#91a283",
  olive: "#726c35",
  gold: "#eca92c",
  yellow: "#ffd421",
  orange: "#ff6608",
  rose: "#ea879e",
  red: "#f31620",
  cherry: "#dc011a",
  burgundy: "#6d1626",
  pink: "#ffbcd2",
  lilac: "#c89fe8",
  purple: "#732fa4",
  brown: "#744c3c",
  sand: "#ceb48a",
  rust: "#b7532f",
  copper: "#bd7045",
};
const patterns = ["Plain", "Stripes", "Checks", "Waves"];
const fresh = () => hex(Array.from({ length: 3 }, () => Math.random() * 255));
export function applyPalette(p: Project, colors: string[]) {
  const a = p.type;
  a.bg = colors[0];
  a.fill = 0;
  a.layers.forEach((l) =>
    l.boxes.forEach((b, j) => {
      b.gradient = false;
      b.color = colors[1 + (j % 2)];
    }),
  );
}
export function Creator({
  p,
  kind,
  close,
  change,
  inks,
}: {
  p: Project;
  kind: string;
  close: () => void;
  change: (fn: (a: Project) => void) => void;
  inks: string[];
}) {
  const fabric = kind === "material",
    fold = kind === "fold";
  const [name, setName] = useState(""),
    [description, describe] = useState(""),
    [err, error] = useState("");
  const source = p.labs["Stitch Lab"]?.cloth ?? material();
  const [settings, set] = useState({
    ...source,
    colors: [0, 1, 2].map((i) =>
      fabric
        ? source.colors[i] || inks[i] || "#eeeeee"
        : [
            p.type.bg,
            ...p.type.layers[p.type.li].boxes.map((b) => b.color),
            "#ffffff",
          ][i],
    ),
  });
  const patch = (part: Partial<Fabric>) =>
    set((prev) => ({ ...prev, ...part }));
  function generate() {
    const words = description.toLowerCase().match(/#[a-f0-9]{6}|[a-z]+/g) || [];
    const colors = words
      .map((w) => (w.startsWith("#") ? w : names[w]))
      .filter(Boolean);
    const tone = colors[0] || fresh();
    const dark =
      parseInt(tone.slice(1, 3), 16) * 0.3 +
        parseInt(tone.slice(3, 5), 16) * 0.6 +
        parseInt(tone.slice(5), 16) * 0.1 <
      135;
    const opts: Partial<Fabric> = {
      colors: [
        tone,
        colors[1] || (dark ? "#ffefd8" : "#17151c"),
        colors[2] || fresh(),
      ],
    };
    if (fabric) {
      const has = (re: RegExp) => re.test(description.toLowerCase());
      opts.weave = has(/herring|chevron/)
        ? 3
        : has(/basket/)
          ? 4
          : has(/twill|denim/)
            ? 5
            : has(/satin|silk/)
              ? 1
              : has(/linen|taffeta|cotton/)
                ? 2
                : has(/damask/)
                  ? 0
                  : Math.floor(Math.random() * 6);
      opts.picks = has(/thick|chunky|coarse|wool/)
        ? 135
        : has(/fine|silk|thin/)
          ? 920
          : Math.round(230 + Math.random() * 370);
      opts.sheen = has(/gloss|shine|silk|satin|metal/)
        ? 84
        : has(/matte|linen|cotton/)
          ? 9
          : 32;
      opts.roughness = has(/rough|vintage|wool|linen/)
        ? 87
        : has(/smooth|silk/)
          ? 9
          : 38;
      opts.motif = has(/stripe/)
        ? 1
        : has(/check|plaid/)
          ? 2
          : has(/wave/)
            ? 3
            : description
              ? 0
              : Math.floor(Math.random() * 4);
    }
    patch(opts);
  }
  async function sample(file: File) {
    const url = URL.createObjectURL(file);
    try {
      const img = await decode(url),
        g = surface(180, 180);
      g.drawImage(img, 0, 0, 180, 180);
      const image = g.getImageData(0, 0, 180, 180);
      let texture = 0,
        horizontal = 0,
        vertical = 0;
      for (let i = 720; i < image.data.length; i += 4) {
        const d = image.data;
        horizontal += Math.abs(d[i] - d[i - 4]);
        vertical += Math.abs(d[i] - d[i - 720]);
        texture++;
      }
      const freq = Math.min(1, (horizontal + vertical) / (texture * 65));
      patch({
        colors: palette(image, 3),
        roughness: Math.round(100 * freq),
        picks: Math.round(800 - 650 * freq),
        weave:
          horizontal > vertical * 1.3 ? 5 : vertical > horizontal * 1.3 ? 1 : 2,
      });
      error("");
    } catch {
      error("Try a different image.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  function save() {
    change((a) => {
      const title = name.trim() || description.trim().slice(0, 16) || "Custom";
      if (fold) {
        a.shapes.unshift({
          name: title,
          layer: structuredClone(a.type.layers[a.type.li]),
        });
        return;
      }
      if (fabric) {
        const { colors, weave, motif, picks, sheen, roughness, repeat } =
          settings;
        const cloth = {
          ...material(),
          colors,
          weave,
          motif,
          picks,
          sheen,
          roughness,
          repeat,
          style: -1,
        };
        a.samples.unshift({ name: title, cloth });
        applyMaterial(a.labs["Stitch Lab"]!.cloth, cloth);
      } else {
        a.swatches.unshift([title, ...settings.colors]);
        applyPalette(a, settings.colors);
      }
    });
    close();
  }
  return (
    <div className="shade">
      <div
        className="modal card creator"
        role="dialog"
        aria-label="Create preset"
      >
        <h3>
          {fold ? "Save this fold" : fabric ? "New material" : "New palette"}
          <button title="Close" onClick={close}>
            <X />
          </button>
        </h3>
        {fold ? (
          <p>
            Reuse the current shape with the same number of boxes. Your text and
            colours stay editable.
          </p>
        ) : (
          <>
            <p>
              {fabric
                ? "Describe colours, fabric and pattern, or sample an image for colours and texture."
                : "Choose three colours, describe a palette or sample a reference image."}{" "}
              Generated on this device.
            </p>
            <input
              aria-label="Description"
              value={description}
              onChange={(e) => describe(e.target.value)}
              placeholder={
                fabric
                  ? "Navy and ivory, chunky striped silk"
                  : "Cobalt, cream and gold"
              }
              onKeyDown={(e) => {
                if (e.key === "Enter") generate();
              }}
            />
            <div className="row">
              <button onClick={generate}>
                <Dices />
                Generate
              </button>
              <label className="upload">
                <ImagePlus />
                Reference image
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    if (e.target.files?.[0]) void sample(e.target.files[0]);
                  }}
                />
              </label>
            </div>
            {err && <p>{err}</p>}
            <div className="samples">
              {settings.colors.map((c, i) => (
                <Color
                  small
                  key={i}
                  label={(fabric ? "Thread " : "Colour ") + (i + 1)}
                  value={c}
                  onChange={(v) =>
                    patch({
                      colors: settings.colors.map((color, j) =>
                        i === j ? v : color,
                      ),
                    })
                  }
                />
              ))}
            </div>
            {fabric && (
              <>
                <div className="row">
                  Weave
                  <Select
                    label="New weave"
                    options={weaves}
                    value={settings.weave}
                    onChange={(weave) => patch({ weave })}
                  />
                </div>
                <Choice
                  options={patterns}
                  value={settings.motif}
                  onChange={(motif) => patch({ motif })}
                />
                {!!settings.motif && (
                  <Slide
                    label="Repeat"
                    min={2}
                    max={60}
                    value={settings.repeat}
                    onChange={(repeat) => patch({ repeat })}
                  />
                )}
                <Slide
                  label="New picks"
                  min={100}
                  max={1300}
                  value={settings.picks}
                  onChange={(picks) => patch({ picks })}
                />
                <Slide
                  label="New sheen"
                  min={0}
                  max={100}
                  value={settings.sheen}
                  unit="%"
                  onChange={(sheen) => patch({ sheen })}
                />
              </>
            )}
          </>
        )}
        <input
          aria-label="Preset name"
          placeholder="Preset name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={20}
        />
        <button className="primary" onClick={save}>
          <Plus />
          {fold ? "Save fold" : "Save and apply"}
        </button>
      </div>
    </div>
  );
}
function applyMaterial(f: Fabric, s: Fabric) {
  const { colors, weave, motif, picks, sheen, roughness, repeat } = s;
  Object.assign(f, {
    colors: [...colors],
    warp: "",
    weave,
    motif,
    picks,
    sheen,
    roughness,
    repeat,
    style: -1,
  });
}
export function Library({
  p,
  change,
}: {
  p: Project;
  change: (fn: (p: Project) => void) => void;
}) {
  const stitch = p.tool === "Stitch Lab";
  const l = p.type.layers[p.type.li];
  if (stitch && p.samples.length)
    return (
      <>
        <h3>My materials</h3>
        {p.samples.map(({ name, cloth }, i) => (
          <Swatch
            label={name}
            key={i}
            active={false}
            onClick={() =>
              change((a) => applyMaterial(a.labs["Stitch Lab"]!.cloth, cloth))
            }
          >
            <b
              className={"pattern weave" + cloth.weave}
              style={{
                backgroundColor: cloth.colors[0],
                color: cloth.colors[1],
              }}
            />
          </Swatch>
        ))}
      </>
    );
  if (p.tool !== "Typefold") return null;
  return (
    <>
      {!!p.shapes.length && <h3>My folds</h3>}
      {p.shapes.map(({ name, layer }, i) => (
        <button
          className="saved-fold"
          key={i}
          disabled={l.boxes.length !== layer.boxes.length}
          onClick={() =>
            change((a) => {
              const old = a.type.layers[a.type.li],
                saved = structuredClone(layer);
              saved.boxes = old.boxes.map((b, j) => ({
                ...b,
                q: saved.boxes[j].q,
              }));
              a.type.layers[a.type.li] = saved;
            })
          }
        >
          <svg viewBox="0 0 100 100">
            {layer.boxes.map((b, i) => (
              <polygon
                key={i}
                fill={i % 2 ? "#888" : "white"}
                stroke="#333"
                points={b.q.map(([x, y]) => x * 100 + "," + y * 100).join(" ")}
              />
            ))}
          </svg>
          {name} · {layer.boxes.length}
        </button>
      ))}
      {!!p.swatches.length && <h3>My colours</h3>}
      {p.swatches.map(([name, ...colors], i) => (
        <Swatch
          label={name}
          key={i}
          active={p.type.bg === colors[0]}
          onClick={() => change((a) => applyPalette(a, colors))}
        >
          <b
            style={{
              background:
                "linear-gradient(115deg," +
                colors[0] +
                " 50%," +
                colors[1] +
                " 50% 75%," +
                colors[2] +
                " 75%)",
            }}
          />
        </Swatch>
      ))}
    </>
  );
}
