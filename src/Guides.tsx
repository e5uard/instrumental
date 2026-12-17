import { useRef, type PointerEvent } from "react";
import { move, seam, clamp, type Point, type Layer } from "./model";
import type { TypeProps } from "./TypePanel";

export function Guides({ t, edit }: TypeProps) {
  const drag = useRef<{
    x: number;
    y: number;
    layer: Layer;
    kind: number;
    index: number;
    key: string;
  } | null>(null);
  const active = t.layers[t.li];
  const start = (e: PointerEvent, index: number, kind: number, li = t.li) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      layer: t.layers[li],
      kind,
      index,
      key: "drag" + e.timeStamp,
    };
    edit((a) => {
      a.li = li;
      if (kind === 4) a.layers[li].fold = index;
      else a.bi = index;
    }, drag.current.key);
  };
  const update = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const { width, height } = e.currentTarget.getBoundingClientRect();
    const dx = (e.clientX - d.x) / width,
      dy = (e.clientY - d.y) / height;
    const shift = ([x, y]: Point): Point => [
      clamp(x + dx, -0.5, 1.5),
      clamp(y + dy, -0.5, 1.5),
    ];
    edit((_, l) => {
      const b = d.layer.boxes[d.index];
      if (d.kind === 4) {
        const [first, second] = seam(d.layer, d.index);
        move(l, d.index, l.side ? 1 : 3, shift(first));
        move(l, d.index, 2, shift(second));
        l.x = Math.round(d.layer.x + dx * 100);
        l.y = Math.round(d.layer.y + dy * 100);
      } else if (d.kind === 5) {
        b.q.forEach((v, k) => move(l, d.index, k, shift(v)));
      } else move(l, d.index, d.kind, shift(b.q[d.kind]));
    }, d.key);
  };
  return (
    <div
      className="guides"
      onPointerMove={update}
      onLostPointerCapture={() => (drag.current = null)}
    >
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="none">
        {t.layers.map((l, i) =>
          l.boxes.map((b, j) => (
            <polygon
              key={i + "-" + j}
              points={b.q.map(([x, y]) => x * 1000 + "," + y * 1000).join(" ")}
              className={
                t.guides && i === t.li
                  ? j === t.bi
                    ? "selected"
                    : "unselected"
                  : ""
              }
              onPointerDown={(e) => start(e, j, 5, i)}
            />
          )),
        )}
      </svg>
      {t.guides &&
        active.boxes[t.bi].q.map(([x, y], k) => (
          <button
            key={k}
            className="corner"
            title="Drag to warp corner"
            style={{ left: x * 100 + "%", top: y * 100 + "%" }}
            onPointerDown={(e) => start(e, t.bi, k)}
          />
        ))}
      {t.guides &&
        !active.detached &&
        active.boxes.slice(1).map((_, i) => {
          const [a, b] = seam(active, i);
          return (
            <button
              key={i}
              className="diamond"
              title="Drag to move fold"
              style={{
                left: (a[0] + b[0]) * 50 + "%",
                top: (a[1] + b[1]) * 50 + "%",
              }}
              onPointerDown={(e) => start(e, i, 4)}
            />
          );
        })}
    </div>
  );
}
