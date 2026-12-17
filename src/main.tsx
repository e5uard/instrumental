import { createRoot } from "react-dom/client";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { get, set } from "idb-keyval";
import {
  Undo2,
  Redo2,
  ChevronDown,
  Download,
  Upload,
  ArrowRightToLine,
  RotateCcw,
  Columns2,
  Plus,
  Minus,
  Scan,
  Check,
  X,
  SlidersHorizontal,
  SwatchBook,
} from "lucide-react";
import {
  initial,
  type Project,
  type Tool,
  type Lab,
  type Fabric,
  tools,
  ratios,
  aspectOf,
  dimensions,
  typeDefaults,
  labDefaults,
  palettes,
  clamp,
} from "./model";
import { decode, surface } from "./typefold";
import { useArtwork, fullSize } from "./useArtwork";
import { TypePanel, TypeRail, type TypeProps } from "./TypePanel";
import { Guides } from "./Guides";
import { StitchPanel, StitchRail } from "./StitchPanel";
import { LabPanel, LabRail } from "./LabPanel";
import "./style.css";

const storageKey = "instrumental-v1";
const fit = { zoom: 1, x: 0, y: 0 };
function App({ start }: { start: Project }) {
  const [p, show] = useState(start),
    current = useRef(p);
  const past = useRef<Project[]>([]),
    future = useRef<Project[]>([]),
    group = useRef({ key: "", time: 0 });
  const [menu, setMenu] = useState(""),
    [note, notify] = useState(""),
    [busy, wait] = useState(false);
  const [map, setMap] = useState(false),
    [compare, setCompare] = useState(false),
    [split, setSplit] = useState(50);
  const [view, setView] = useState(fit),
    [rail, setRail] = useState(false);
  const input = useRef<HTMLInputElement>(null),
    left = useRef<HTMLElement>(null),
    board = useRef<HTMLDivElement>(null);
  const pan = useRef({ x: 0, y: 0 });
  const { tool, type: t } = p,
    lab = p.labs[tool],
    stitch = tool === "Stitch Lab",
    print = tool === "Print Lab";
  const aspect = aspectOf(lab || t);
  const { ref, colors, error } = useArtwork(p, map, view.zoom);
  function change(fn: (p: Project) => void, key = "") {
    const old = current.current,
      next = { ...old, labs: { ...old.labs } };
    // Share immutable image strings and inactive tools between undo entries.
    const active = old.labs[old.tool];
    if (active)
      next.labs[old.tool] = {
        ...structuredClone({ ...active, src: "" }),
        src: active.src,
      };
    next.type = {
      ...structuredClone({ ...old.type, image: "" }),
      image: old.type.image,
    };
    fn(next);
    if (
      !key ||
      group.current.key !== key ||
      performance.now() - group.current.time > 650
    ) {
      past.current.push(old);
      if (past.current.length > 45) past.current.shift();
    }
    group.current = { key, time: performance.now() };
    future.current = [];
    current.current = next;
    show(next);
  }
  const edit: TypeProps["edit"] = (fn, key) =>
    change((a) => {
      const t = a.type,
        l = t.layers[t.li];
      fn(t, l, l.boxes[t.bi]);
    }, key);
  const changeLab = (fn: (l: Lab) => void, key?: string) =>
    change((a) => fn(a.labs[tool]!), key);
  const fabric = (fn: (f: Fabric) => void, key?: string) =>
    changeLab((a) => fn(a.cloth), key);
  function history(redo = false) {
    const next = (redo ? future : past).current.pop();
    if (!next) return;
    (redo ? past : future).current.push(current.current);
    current.current = next;
    group.current.key = "";
    show(next);
  }
  useEffect(() => {
    const id = setTimeout(
      () =>
        set(storageKey, p).catch(() =>
          notify("Storage unavailable. Export before closing."),
        ),
      350,
    );
    return () => clearTimeout(id);
  }, [p]);
  useEffect(() => {
    setView(fit);
    setCompare(false);
    setMap(false);
    setRail(false);
    setSplit(50);
    left.current?.scrollTo(0, 0);
    document.title = "Instrumental — " + tool;
  }, [tool, lab?.src]);
  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => notify(""), 3000);
    return () => clearTimeout(id);
  }, [note]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenu("");
        setRail(false);
        setCompare(false);
        return;
      }
      if ((e.target as HTMLElement).matches("textarea,input,select")) return;
      if (e.metaKey || e.ctrlKey) {
        if (e.key.toLowerCase() === "z" || e.key === "y") {
          e.preventDefault();
          history(e.shiftKey || e.key === "y");
        }
        if (e.key.toLowerCase() === "s") {
          e.preventDefault();
          void output();
        }
      } else if (e.key === "g" && !lab) edit((a) => (a.guides = !a.guides));
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const pick = (i: number) =>
    edit((a) => {
      const [, bg, first, second] = palettes[i];
      a.bg = bg;
      a.fill = 0;
      a.layers.forEach((l) =>
        l.boxes.forEach((b, j) => {
          b.gradient = false;
          b.color = j % 2 ? second : first;
        }),
      );
    });
  const magic = () => {
    const i = palettes.findIndex((c) => c[1] === t.bg);
    pick(i === 5 ? 2 : (i + 1) % palettes.length);
  };
  function load(src: string, aspect: number, to: Tool) {
    change((a) => {
      a.tool = to;
      if (to === "Typefold") {
        Object.assign(a.type, { image: src, aspect, fill: 2, ratio: 0 });
      } else a.labs[to] = labDefaults(to, src, aspect);
    });
  }
  async function run(task: () => Promise<void>) {
    if (busy) return;
    wait(true);
    setMenu("");
    try {
      await task();
    } catch (err) {
      console.error(err);
      notify("Could not process this artwork. Try a smaller image.");
    } finally {
      wait(false);
    }
  }
  async function openFile(file: File) {
    await run(async () => {
      if (!file.type.startsWith("image/")) throw Error("Unsupported file");
      const url = URL.createObjectURL(file);
      try {
        const img = await decode(url),
          ratio = img.width / img.height;
        const g = surface(
          ...dimensions(ratio, Math.min(2400, Math.max(img.width, img.height))),
        );
        g.drawImage(img, 0, 0, g.canvas.width, g.canvas.height);
        load(g.canvas.toDataURL(), ratio, tool);
      } finally {
        URL.revokeObjectURL(url);
      }
    });
  }
  function output(to?: Tool) {
    return run(async () => {
      const canvas = await fullSize(p);
      if (to) load(canvas.toDataURL(), aspect, to);
      else {
        const blob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob((b) => (b ? resolve(b) : reject())),
        );
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = tool.toLowerCase().replace(" ", "-") + ".png";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 3000);
      }
    });
  }
  function select(to: Tool) {
    setMenu("");
    if (to === tool) return;
    if (to === "Typefold" || p.labs[to]) change((a) => (a.tool = to));
    else void output(to);
  }
  const open = () => input.current?.click();
  const compareToggle = () => {
    setCompare((v) => !v);
    setMap(false);
  };
  const toggleMap = () => {
    setMap((v) => !v);
    setCompare(false);
  };
  const zoom = (factor: number, x = 0, y = 0) =>
    setView((v) => {
      const z = clamp(v.zoom * factor, 0.35, 6);
      return {
        zoom: z,
        x: x + ((v.x - x) * z) / v.zoom,
        y: y + ((v.y - y) * z) / v.zoom,
      };
    });
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    if (print && !e.shiftKey) {
      const rect = board.current!.getBoundingClientRect();
      changeLab(
        (a) =>
          (a.light = clamp(
            Math.round((100 * (e.clientX - rect.left)) / rect.width),
            0,
            100,
          )),
        "light",
      );
    } else
      setView((v) => ({
        ...v,
        x: e.clientX - pan.current.x,
        y: e.clientY - pan.current.y,
      }));
  };
  const items = (send: boolean) => (
    <div className="menu">
      {send && <p>Send as a flat PNG to</p>}
      {tools
        .filter((s) => !send || s !== tool)
        .map((s) => (
          <button key={s} onClick={() => (send ? output(s) : select(s))}>
            {s}
            {s === tool && <Check />}
          </button>
        ))}
    </div>
  );
  const typeProps = { t, edit, magic },
    labProps = { tool, l: lab!, edit: changeLab },
    fabricProps = { f: lab?.cloth as Fabric, edit: fabric, palette: colors };
  const margin = stitch && !map ? lab!.cloth.margin : 0;
  return (
    <main
      className={print ? "printing" : ""}
      onPointerDown={(e) => {
        if (!(e.target as HTMLElement).closest(".popup,.modal")) setMenu("");
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files[0]) void openFile(e.dataTransfer.files[0]);
      }}
    >
      <header>
        <img src="/mark.svg" alt="Instrumental" />
        <div className="popup">
          <button
            className="tool"
            onClick={() => setMenu(menu === "tools" ? "" : "tools")}
          >
            {tool}
            <ChevronDown />
          </button>
          {menu === "tools" && items(false)}
        </div>
        <div className="history">
          <button
            title="Undo"
            disabled={!past.current.length}
            onClick={() => history()}
          >
            <Undo2 />
          </button>
          <button
            title="Redo"
            disabled={!future.current.length}
            onClick={() => history(true)}
          >
            <Redo2 />
          </button>
        </div>
      </header>
      <input
        hidden
        ref={input}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void openFile(file);
          e.target.value = "";
        }}
      />
      <nav className="toolbar glass">
        <span>Artboard</span>
        <div className="ratios">
          {ratios.map((r, i) => (
            <button
              key={r}
              aria-pressed={(lab || t).ratio === i}
              onClick={() => {
                setView(fit);
                change((a) => ((a.labs[tool] || a.type).ratio = i));
              }}
            >
              <i />
              {r}
            </button>
          ))}
        </div>
        {lab ? (
          <button
            title="Compare"
            aria-pressed={compare}
            onClick={compareToggle}
          >
            <Columns2 />
            <span>Compare</span>
          </button>
        ) : (
          <button
            title="Reset"
            onClick={() => {
              change((a) => (a.type = typeDefaults()));
              left.current?.scrollTo(0, 0);
            }}
          >
            <RotateCcw />
            <span>Reset</span>
          </button>
        )}
        <button title="Open image" onClick={open}>
          <Upload />
          <span>Open image</span>
        </button>
        <div className="popup">
          <button
            title="Send to"
            disabled={busy}
            aria-expanded={menu === "send"}
            onClick={() => setMenu(menu === "send" ? "" : "send")}
          >
            <ArrowRightToLine />
            <span>Send to</span>
            <ChevronDown />
          </button>
          {menu === "send" && items(true)}
        </div>
        <button
          className="export"
          title="Export"
          disabled={busy}
          onClick={() => output()}
        >
          <Download />
          <span>Export</span>
        </button>
      </nav>
      <div className="workspace">
        <div
          className={"stage " + (lab ? "pan" : "")}
          onWheel={(e) => {
            if (!lab) return;
            const r = e.currentTarget.getBoundingClientRect();
            zoom(
              Math.exp(-e.deltaY * 0.0018),
              e.clientX - r.left - r.width / 2,
              e.clientY - r.top - r.height / 2,
            );
          }}
          onPointerDown={(e) => {
            if (!lab) return;
            pan.current = { x: e.clientX - view.x, y: e.clientY - view.y };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={drag}
        >
          <div
            className={"board " + (lab ? "material" : "")}
            ref={board}
            style={{
              width: "min(100cqw," + 100 * aspect + "cqh)",
              aspectRatio: String(aspect),
              transform:
                "translate(" +
                view.x +
                "px," +
                view.y +
                "px) scale(" +
                view.zoom +
                ")",
            }}
          >
            <canvas aria-label={tool + " artwork"} ref={ref} />
            {!lab && <Guides t={t} edit={edit} />}
            {lab && compare && (
              <div
                className="before"
                style={{
                  clipPath: "inset(0 " + (100 - split) + "% 0 0)",
                  background: lab.cloth.back,
                }}
              >
                <img
                  src={lab.src}
                  alt="Original"
                  style={{
                    width: 100 - 2 * margin + "%",
                    height: 100 - 2 * margin + "%",
                  }}
                />
              </div>
            )}
            {lab && compare && (
              <input
                aria-label="Comparison split"
                className="divider"
                type="range"
                min={0}
                max={100}
                value={split}
                onPointerDown={(e) => e.stopPropagation()}
                onChange={(e) => setSplit(+e.target.value)}
                style={{
                  background:
                    "linear-gradient(to right,transparent calc(" +
                    split +
                    "% - 1px),white " +
                    split +
                    "%,transparent calc(" +
                    split +
                    "% + 1px))",
                }}
              />
            )}
          </div>
        </div>
      </div>
      <aside
        ref={left}
        key={tool}
        className={"inspector " + (rail ? "hide" : "")}
      >
        {!lab ? (
          <TypePanel {...typeProps} open={open} />
        ) : stitch ? (
          <StitchPanel
            {...fabricProps}
            map={map}
            toggle={toggleMap}
            compare={compareToggle}
          />
        ) : (
          <LabPanel {...labProps} palette={colors} />
        )}
      </aside>
      <aside
        className={"rail glass " + (rail ? "expanded" : "")}
        key={"rail" + tool}
      >
        {!lab ? (
          <TypeRail {...typeProps} palette={pick} />
        ) : stitch ? (
          <StitchRail {...fabricProps} />
        ) : (
          <LabRail {...labProps} />
        )}
      </aside>
      <button
        className="mobile-switch"
        title={rail ? "Controls" : "Presets"}
        onClick={() => setRail((v) => !v)}
      >
        {rail ? <SlidersHorizontal /> : <SwatchBook />}
      </button>
      {lab ? (
        <div className="dock glass">
          {stitch ? (
            <>
              <button
                aria-pressed={!!lab.cloth.crumple}
                onClick={() => fabric((a) => a.crumple++)}
              >
                Crumple
              </button>
              <button onClick={() => fabric((a) => (a.crumple = 0))}>
                Lay flat
              </button>
            </>
          ) : print ? (
            <>
              <button aria-pressed={!map} onClick={() => setMap(false)}>
                Artwork
              </button>
              <button aria-pressed={map} onClick={toggleMap}>
                Masks
              </button>
            </>
          ) : (
            <>
              <button aria-pressed={!compare} onClick={() => setCompare(false)}>
                {tool === "Engrave" ? "Engraving" : tool}
              </button>
              <button aria-pressed={compare} onClick={compareToggle}>
                Photo
              </button>
            </>
          )}
          <button title="Zoom out" onClick={() => zoom(0.8)}>
            <Minus />
          </button>
          <button title="Fit view" onClick={() => setView(fit)}>
            {view.zoom === 1 ? "Fit" : Math.round(view.zoom * 100) + "%"}
          </button>
          <button title="Zoom in" onClick={() => zoom(1.25)}>
            <Plus />
          </button>
          <button title="Recenter" onClick={() => setView(fit)}>
            <Scan />
          </button>
        </div>
      ) : (
        <div className="hint glass">
          {t.guides
            ? "Drag a dot to warp a corner · a diamond to move a fold"
            : "Drag text to move it · G to show guides"}
          <span>{dimensions(aspect).join(" × ")} px</span>
        </div>
      )}
      <footer>
        Instrumental · 2026{" "}
        <button onClick={() => setMenu("about")}>
          About, limits & privacy
        </button>
      </footer>
      {(note || error || busy) && (
        <div className="notice" role="status">
          {note ||
            (error ? "Preview failed. Try another image." : "Rendering…")}
        </div>
      )}
      {menu === "about" && (
        <div className="shade">
          <div className="modal card" role="dialog" aria-label="About">
            <h3>
              Instrumental
              <button onClick={() => setMenu("")}>
                <X />
              </button>
            </h3>
            <p>
              Shape text in Typefold, then use Send to for a fresh, flattened
              copy in another tool. Switch tools at the top left to revisit an
              edit. Sending again replaces that tool’s copy.
            </p>
            <p>
              Drag corners and diamonds to fold type. In Stitch Lab, scroll to
              zoom and drag to pan. Use Compare to inspect the original. In
              Print Lab, drag to move the light or hold Shift to pan.
            </p>
            <p>
              G toggles guides. Ctrl or ⌘ with Z undoes an edit, Shift Z redoes
              it, and S exports a PNG. The long edge is 1800 px. Fabric and
              print are visual simulations.
            </p>
            <p>
              Images and edits stay in this browser. The latest session is saved
              locally when storage is available.
            </p>
          </div>
        </div>
      )}
    </main>
  );
}
async function boot() {
  const saved = await get<Project>(storageKey).catch(() => undefined);
  await Promise.all(
    ["Open Sans", "Inter", "Anton", "Space Mono", "Bodoni Moda"].flatMap((f) =>
      ["", "italic "].map((style) =>
        document.fonts.load(style + '800 32px "' + f + '"').catch(() => {}),
      ),
    ),
  );
  createRoot(document.getElementById("root")!).render(
    <App start={saved || initial()} />,
  );
}
void boot();
