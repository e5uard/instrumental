import { useEffect, useRef, useState } from "react";
import { get, set } from "idb-keyval";
import { Camera, RotateCcw, X } from "lucide-react";
import {
  initial,
  material,
  selectTool,
  type Project,
  type Tool,
} from "./model";
import { surface } from "./typefold";

export type Entry = {
  project: Project;
  time: number;
  name: string;
  thumb?: string;
};
type Session = { now: Entry; past: Entry[]; future: Entry[]; saved: Entry[] };
const key = "instrumental-v2";
function entry(project: Project, name = project.tool as string): Entry {
  return { project, name, time: Date.now() };
}
function blank() {
  return {
    now: entry(initial(), "Original"),
    past: [],
    future: [],
    saved: [],
  } as Session;
}
// Keep imported image strings out of repeated snapshots in IndexedDB.
function storeSession(s: Session) {
  const images: string[] = [];
  function pack(e: Entry) {
    const { type } = e.project;
    let i = images.indexOf(type.image);
    if (i < 0) i = images.push(type.image) - 1;
    return {
      ...e,
      project: { ...e.project, type: { ...type, image: String(i) } },
    };
  }
  return set(key, {
    now: pack(s.now),
    past: s.past.map(pack),
    future: s.future.map(pack),
    saved: s.saved.map(pack),
    images,
  });
}
export async function restoreSession() {
  const s = await get<Session & { images: string[] }>(key).catch(
    () => undefined,
  );
  if (s) {
    for (const e of [s.now, ...s.past, ...s.future, ...s.saved]) {
      e.project.type.image = s.images[Number(e.project.type.image)] || "";
    }
    return s;
  }
  const old = await get<Project>("instrumental-v1").catch(() => undefined);
  const session = blank();
  if (old) {
    const p = session.now.project;
    p.type = old.type;
    if (old.tool !== "Typefold" && old.labs[old.tool]) {
      selectTool(p, old.tool);
      const { src, aspect, ratio, ...lab } = old.labs[old.tool] as NonNullable<
        Project["labs"][Tool]
      > & { src: string; aspect: number; ratio: number };
      // Preserve the editable original as well as a potentially unrelated flat import.
      if (src) {
        session.saved.push(
          entry({ ...initial(), type: p.type }, "Previous Typefold"),
        );
        p.type = { ...initial().type, image: src, aspect, ratio, fill: 2 };
        p.type.layers[0].boxes.forEach((b) => (b.text = ""));
      }
      p.labs[old.tool] = { ...lab, cloth: { ...material(), ...lab.cloth } };
    }
  }
  return session;
}
export function useHistory(start: Session, notify: (message: string) => void) {
  const [session, show] = useState(start),
    ref = useRef(session);
  const group = useRef({ key: "", time: 0 });
  function update(s: Session) {
    ref.current = s;
    show(s);
  }
  function push(next: Entry, id = "") {
    const s = ref.current;
    const same =
      !!id &&
      group.current.key === id &&
      (performance.now() - group.current.time < 700 || /^(pull|drag)/.test(id));
    group.current = { key: id, time: performance.now() };
    update({
      ...s,
      now: next,
      past: same ? s.past : [...s.past, s.now].slice(-40),
      future: [],
    });
  }
  function change(fn: (p: Project) => void, id = "", name?: string) {
    const last = ref.current.now.project;
    const next = structuredClone({
      ...last,
      type: { ...last.type, image: "" },
    });
    next.type.image = last.type.image;
    fn(next);
    push(entry(next, name || next.tool), id);
  }
  function history(redo = false) {
    const s = ref.current;
    const from = redo ? "future" : "past",
      to = redo ? "past" : "future";
    const now = s[from].at(-1);
    if (!now) return;
    group.current.key = "";
    update({
      ...s,
      [to]: [...s[to], s.now],
      [from]: s[from].slice(0, -1),
      now,
    });
  }
  function save(label: string, canvas: HTMLCanvasElement) {
    const s = ref.current;
    const g = surface(96, 96);
    g.fillStyle = "#19191b";
    g.fillRect(0, 0, 96, 96);
    const scale = 96 / Math.max(canvas.width, canvas.height),
      w = canvas.width * scale,
      h = canvas.height * scale;
    g.drawImage(canvas, (96 - w) / 2, (96 - h) / 2, w, h);
    const snapshot = {
      ...entry(
        s.now.project,
        label.trim() || "Snapshot " + (s.saved.length + 1),
      ),
      thumb: g.canvas.toDataURL(),
    };
    update({ ...s, saved: [snapshot, ...s.saved] });
  }
  useEffect(() => {
    const persist = () =>
      storeSession(ref.current).catch(() =>
        notify("Local storage unavailable. Export before closing."),
      );
    const timer = window.setTimeout(persist, 250);
    const flush = () => {
      if (document.hidden) void persist();
    };
    document.addEventListener("visibilitychange", flush);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", flush);
    };
  }, [session, notify]);
  return { session, change, history, save, push };
}
export function Versions({
  session,
  save,
  restore,
  close,
}: {
  session: Session;
  save: (name: string) => void;
  restore: (e: Entry) => void;
  close: () => void;
}) {
  const [name, setName] = useState("");
  function row(e: Entry, i: number) {
    return (
      <button
        key={i}
        className="version"
        onClick={() => restore(e)}
        title={"Restore " + e.name}
      >
        {e.thumb ? (
          <img src={e.thumb} alt="" />
        ) : (
          <i style={{ background: e.project.type.bg }} />
        )}
        <span>
          {e.name}
          <small>
            {new Date(e.time).toLocaleString(undefined, {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            })}
          </small>
        </span>
        <RotateCcw />
      </button>
    );
  }
  return (
    <div className="menu versions">
      <h3>
        Version history
        <button title="Close history" onClick={close}>
          <X />
        </button>
      </h3>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(name);
          setName("");
        }}
      >
        <input
          aria-label="Snapshot name"
          placeholder="Name this version"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
        />
        <button title="Save snapshot">
          <Camera />
          Save
        </button>
      </form>
      {session.saved.length > 0 && (
        <>
          <p>Snapshots</p>
          {session.saved.map(row)}
        </>
      )}
      <p>Recent edits · select to restore</p>
      {session.past.length ? (
        [...session.past].reverse().map(row)
      ) : (
        <p>Your edits will appear here.</p>
      )}
    </div>
  );
}
