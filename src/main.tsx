import { createRoot } from "react-dom/client";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useHistory, Versions, restoreSession } from "./history";
import { Library, Creator } from "./Library";
import { exportPNG } from "./export";
import {
  History,
  Eye,
  EyeOff,
  Hand,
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
  applied,
  selectTool,
  removeTool,
  makeFlat,
  type Pull,
  type Tool,
  type Lab,
  type Fabric,
  tools,
  ratios,
  aspectOf,
  dimensions,
  typeDefaults,
  palettes,
  clamp,
} from "./model";
import { decode, surface } from "./typefold";
import { usePinch } from "./usePinch";
import { useArtwork } from "./useArtwork";
import { TypePanel, TypeRail, type TypeProps } from "./TypePanel";
import { Guides } from "./Guides";
import { StitchPanel, StitchRail } from "./StitchPanel";
import { LabPanel, LabRail } from "./LabPanel";
import "./style.css";

const fit = { zoom: 1, x: 0, y: 0 };
function App({ start }: { start: Awaited<ReturnType<typeof restoreSession>> }) {
  const [menu, setMenu] = useState(""),
    [note, notify] = useState(""),
    [busy, wait] = useState(false);
  const { session, change, history, save, push } = useHistory(start, notify);
  const p = session.now.project;
  const [panMode, setPan] = useState(false);
  const [map, setMap] = useState(false),
    [compare, setCompare] = useState(false),
    [split, setSplit] = useState(50);
  const [view, setView] = useState(fit),
    [rail, setRail] = useState(false);
  const input = useRef<HTMLInputElement>(null),
    left = useRef<HTMLElement>(null),
    right = useRef<HTMLElement>(null),
    board = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const pan = useRef({ x: 0, y: 0 });
  const { tool, type: t } = p,
    lab = p.labs[tool],
    stitch = tool === "Stitch Lab",
    print = tool === "Print Lab";
  const aspect = aspectOf(t);
  const { ref, colors, original, error } = useArtwork(p, map, view.zoom);
  const effects = applied(p);
  useEffect(() => {
    if (!effects.length) setView(fit);
  }, [effects.length]);
  const textile = effects.includes("Stitch Lab")
    ? p.labs["Stitch Lab"]!.cloth
    : null;
  const pull = useRef<{ start: Pull; previous: Pull[]; key: string } | null>(
    null,
  );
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
  useEffect(() => {
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      stage.current?.animate(
        [
          { scale: 1, filter: "brightness(1)" },
          { scale: 0.984, filter: "brightness(.92)", offset: 0.28 },
          { scale: 1, filter: "brightness(1)" },
        ],
        { duration: 420, easing: "cubic-bezier(.27,.65,.3,1)" },
      );
    setPan(false);
    setCompare(false);
    setMap(false);
    setRail(false);
    setSplit(50);
    left.current?.scrollTo(0, 0);
    document.title = "Instrumental — " + tool;
  }, [tool]);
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
      if (
        (e.target as HTMLElement).matches(
          "textarea,input:not([type=range]),select",
        ) &&
        !(e.key.toLowerCase() === "s" && (e.ctrlKey || e.metaKey))
      )
        return;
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
    // Keep cobalt one click from the opening poster, then visit every palette.
    pick(i === 5 ? 2 : i === 4 ? 6 : i === 1 ? 5 : (i + 1) % palettes.length);
  };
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
        const image = g.canvas.toDataURL();
        change(
          (a) => {
            if (lab) {
              a.type = typeDefaults();
              a.type.layers[0].boxes.forEach((b) => (b.text = ""));
            }
            Object.assign(a.type, { image, aspect: ratio, fill: 2, ratio: 0 });
          },
          "",
          "Open image",
        );
        setView(fit);
      } finally {
        URL.revokeObjectURL(url);
      }
    });
  }
  function output() {
    return run(() => exportPNG(p));
  }
  function select(to: Tool) {
    setMenu("");
    if (to === tool) return;
    change((a) => selectTool(a, to), "", to);
  }
  function remove(to: Tool) {
    change((a) => removeTool(a, to), "", "Remove " + to);
    setMenu("");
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
  const pinch = usePinch(view, setView);
  const begin = (e: PointerEvent<HTMLDivElement>) => {
    if (!effects.length) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (pinch.down(e)) {
      pull.current = null;
      return;
    }
    pan.current = { x: e.clientX - view.x, y: e.clientY - view.y };
    const rect = board.current!.getBoundingClientRect();
    const margin = (lab?.cloth.margin ?? 0) / 100;
    const x =
      ((e.clientX - rect.left) / rect.width - margin) / (1 - 2 * margin);
    const y =
      ((e.clientY - rect.top) / rect.height - margin) / (1 - 2 * margin);
    pull.current =
      stitch &&
      !map &&
      !panMode &&
      !e.shiftKey &&
      e.button === 0 &&
      x >= 0 &&
      x <= 1 &&
      y >= 0 &&
      y <= 1
        ? {
            start: { x, y, dx: 0, dy: 0, r: 0.245 },
            previous: lab!.cloth.pulls.slice(-23),
            key: "pull" + e.timeStamp,
          }
        : null;
  };
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId) || pinch.move(e))
      return;
    const d = pull.current;
    if (d) {
      const r = board.current!.getBoundingClientRect();
      const m = lab!.cloth.margin / 100;
      const dx = ((e.clientX - r.left) / r.width - m) / (1 - 2 * m) - d.start.x;
      const dy = ((e.clientY - r.top) / r.height - m) / (1 - 2 * m) - d.start.y;
      fabric((f) => {
        f.pulls = [
          ...d.previous,
          {
            ...d.start,
            dx,
            dy,
            r: clamp(0.15 + Math.hypot(dx * aspect, dy) * 0.94, 0.15, 0.43),
          },
        ];
      }, d.key);
      return;
    }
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
    <div className="menu instruments">
      <p>{send ? "Apply to this composition" : "On this artwork"}</p>
      {!send &&
        ["Typefold" as Tool, ...p.order].map((s) => (
          <div key={s} className="instrument">
            <button onClick={() => select(s)}>
              {s}
              {s === tool && <Check />}
            </button>
            {s !== "Typefold" && (
              <>
                <button
                  title={(p.muted.includes(s) ? "Show " : "Hide ") + s}
                  onClick={() =>
                    change((a) => {
                      if (a.muted.includes(s))
                        a.muted = a.muted.filter((x) => x !== s);
                      else {
                        a.muted.push(s);
                        if (s === a.tool)
                          a.tool = applied(a).at(-1) ?? "Typefold";
                      }
                    })
                  }
                >
                  {p.muted.includes(s) ? <EyeOff /> : <Eye />}
                </button>
                <button title={"Remove " + s} onClick={() => remove(s)}>
                  <X />
                </button>
              </>
            )}
          </div>
        ))}
      {!send && p.order.length < tools.length - 1 && <p>Add instrument</p>}
      {tools
        .filter((s) =>
          send ? s !== tool : s !== "Typefold" && !p.order.includes(s),
        )
        .map((s) => (
          <button key={s} onClick={() => select(s)}>
            {s}
            {p.order.includes(s) || s === "Typefold" ? <Check /> : <Plus />}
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
      data-space={tool}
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
      <header className="glass">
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
        {lab && (
          <button
            className="cancel"
            title={"Cancel " + tool}
            onClick={() => remove(tool)}
          >
            <X />
          </button>
        )}
        <div className="history">
          <button
            title="Undo"
            disabled={!session.past.length}
            onClick={() => history()}
          >
            <Undo2 />
          </button>
          <button
            title="Redo"
            disabled={!session.future.length}
            onClick={() => history(true)}
          >
            <Redo2 />
          </button>
          <div className="popup">
            <button
              title="Version history"
              aria-expanded={menu === "history"}
              onClick={() => setMenu(menu === "history" ? "" : "history")}
            >
              <History />
            </button>
            {menu === "history" && (
              <Versions
                session={session}
                save={(name) => save(name, ref.current!)}
                restore={(e) => {
                  push({ ...e, name: "Restored " + e.name, time: Date.now() });
                  setMenu("");
                  setView(fit);
                }}
                close={() => setMenu("")}
              />
            )}
          </div>
        </div>
      </header>
      <button
        className="brand"
        title="About Instrumental"
        onClick={() => setMenu("about")}
      >
        <img src="/mark.svg" alt="Instrumental" />
      </button>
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
              aria-pressed={t.ratio === i}
              onClick={() => {
                setView(fit);
                change((a) => (a.type.ratio = i));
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
        <div className="atmosphere" key={tool} />
        <div
          ref={stage}
          className={"stage " + (effects.length ? "pan" : "")}
          onWheel={(e) => {
            if (!effects.length) return;
            const r = e.currentTarget.getBoundingClientRect();
            zoom(
              Math.exp(-e.deltaY * 0.0018),
              e.clientX - r.left - r.width / 2,
              e.clientY - r.top - r.height / 2,
            );
          }}
          onPointerDown={begin}
          onLostPointerCapture={(e) => {
            pinch.end(e.pointerId);
            pull.current = null;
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
            {!lab && (
              <div
                className="guide-area"
                style={{ inset: (textile?.margin ?? 0) + "%" }}
              >
                <Guides t={t} edit={edit} textile={textile} />
              </div>
            )}
            {lab && (
              <div
                className="before"
                style={{
                  visibility: compare ? "visible" : "hidden",
                  clipPath: "inset(0 " + (100 - split) + "% 0 0)",
                  background: lab.cloth.back,
                }}
              >
                <canvas
                  ref={original}
                  aria-label="Original"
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
        ref={right}
        className={"rail glass " + (rail ? "expanded" : "")}
        key={"rail" + tool}
      >
        <Library p={p} change={change} />
        {!lab ? (
          <TypeRail {...typeProps} palette={pick} create={setMenu} />
        ) : stitch ? (
          <StitchRail {...fabricProps} create={() => setMenu("material")} />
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
              <button title="Clear folds" onClick={() => fabric(makeFlat)}>
                Lay flat
              </button>
              <button
                title="Pan fabric (or Shift-drag)"
                aria-pressed={panMode}
                onClick={() => setPan((v) => !v)}
              >
                <Hand />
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
          {effects.length > 0 && (
            <button title="Fit view" onClick={() => setView(fit)}>
              <Scan />
            </button>
          )}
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
      {["palette", "fold", "material"].includes(menu) && (
        <Creator
          p={p}
          kind={menu}
          close={() => setMenu("")}
          change={(fn) => {
            change(fn, "", "Save " + menu);
            right.current?.scrollTo(0, 0);
          }}
          inks={colors}
        />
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
              Choose an instrument to apply it to the shared artwork. Use the
              eye to hide a treatment or × to remove it. Select Typefold to edit
              the lettering underneath.
            </p>
            <p>
              Pull the fabric to shape it. Shift-drag or use the hand to pan.
              Scroll or pinch to zoom. In Print Lab, drag to move the studio
              light.
            </p>
            <p>
              G toggles guides. Ctrl or ⌘ with Z undoes an edit, Shift Z redoes
              it, and S exports a PNG. The long edge is 1800 px. Fabric and
              print are visual simulations.
            </p>
            <p>
              Images and edits stay on this device. The latest session is saved
              locally when storage is available.
            </p>
            {location.protocol.startsWith("http") && (
              <a href="/Instrumental-Mac.zip" download className="mac-download">
                <Download />
                Download for Mac · Universal
              </a>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
async function boot() {
  const saved = await restoreSession();
  await Promise.all(
    ["Open Sans", "Inter", "Anton", "Space Mono", "Bodoni Moda"].flatMap((f) =>
      ["", "italic "].map((style) =>
        document.fonts.load(style + '800 32px "' + f + '"').catch(() => {}),
      ),
    ),
  );
  createRoot(document.getElementById("root")!).render(<App start={saved} />);
}
void boot();
