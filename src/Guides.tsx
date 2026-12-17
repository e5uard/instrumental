import { useRef, type PointerEvent } from "react";
import {
  move,
  seam,
  clamp,
  constrain,
  readFold,
  type Point,
  type Layer,
  type Fabric,
  aspectOf,
} from "./model";
import type { TypeProps } from "./TypePanel";

import { clothProjection } from "./drape";

export function Guides({
  t,
  edit,
  textile,
}: TypeProps & { textile: Fabric | null }) {
  const projection = clothProjection(textile, aspectOf(t));
  function position(point: Point) {
    const [x, y] = projection?.project(point) ?? point;
    return { left: x * 100 + "%", top: y * 100 + "%" };
  }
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
      const l = a.layers[li];
      if (kind === 4) l.fold = index;
      else {
        a.bi = index;
        if (kind < 4) {
          const prev = l.side ? kind === 0 || kind === 3 : kind < 2;
          l.fold = clamp(
            prev ? index - 1 : index,
            0,
            Math.max(0, l.boxes.length - 2),
          );
        }
      }
      readFold(l);
    }, drag.current.key);
  };
  const update = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const { left, top, width, height } =
      e.currentTarget.getBoundingClientRect();
    function local(x: number, y: number) {
      const xy: Point = [(x - left) / width, (y - top) / height];
      return projection?.source(xy) ?? xy;
    }
    const [u, v] = local(d.x, d.y),
      [x, y] = local(e.clientX, e.clientY);
    const dx = x - u,
      dy = y - v;
    const shift = ([x, y]: Point): Point => [
      clamp(x + dx, 0, 1),
      clamp(y + dy, 0, 1),
    ];
    edit((_, l) => {
      const b = d.layer.boxes[d.index];
      const prior = d.layer.boxes.map((b) => b.q);
      l.boxes.forEach((b, i) => (b.q = structuredClone(prior[i])));
      if (d.kind === 4) {
        const [first, second] = seam(d.layer, d.index);
        move(l, d.index, l.side ? 1 : 3, shift(first));
        move(l, d.index, 2, shift(second));
        l.x = Math.round(d.layer.x + dx * 100);
        l.y = Math.round(d.layer.y + dy * 100);
      } else if (d.kind === 5) {
        b.q.forEach((v, k) => move(l, d.index, k, shift(v)));
      } else move(l, d.index, d.kind, shift(b.q[d.kind]));
      constrain(l, prior);
      readFold(l);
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
              points={(projection?.outline(b.q) ?? b.q)
                .map(([x, y]) => x * 1000 + "," + y * 1000)
                .join(" ")}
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
            style={position([x, y])}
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
              style={position([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])}
              onPointerDown={(e) => start(e, i, 4)}
            />
          );
        })}
    </div>
  );
}
