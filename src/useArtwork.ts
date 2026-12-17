import { useEffect, useRef, useState } from "react";
import { type Project, type Lab, aspectOf, dimensions } from "./model";
import { decode, surface, drawType, paintImage } from "./typefold";
import { palette } from "./palette";

function sourceImage(img: HTMLImageElement, lab: Lab, max: number) {
  const g = surface(...dimensions(aspectOf(lab), max));
  g.fillStyle = "white";
  g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  paintImage(g, img);
  return g.getImageData(0, 0, g.canvas.width, g.canvas.height);
}
function inksFor(img: HTMLImageElement, lab: Lab, print: boolean) {
  return palette(sourceImage(img, lab, 256), print ? 6 : lab.cloth.count);
}
function renderLab(
  worker: Worker,
  img: HTMLImageElement,
  tool: string,
  lab: Lab,
  inks: string[],
  max: number,
  map: boolean,
) {
  const source = sourceImage(img, lab, max);
  worker.postMessage(
    { tool, lab: { ...lab, src: "" }, source, palette: inks, map },
    [source.data.buffer],
  );
}
export async function fullSize(p: Project, map = false) {
  if (p.tool === "Typefold")
    return drawType(
      p.type,
      p.type.image ? await decode(p.type.image) : undefined,
    );
  const lab = p.labs[p.tool]!,
    img = await decode(lab.src);
  const worker = new Worker(new URL("./render.worker.ts", import.meta.url), {
    type: "module",
  });
  return new Promise<HTMLCanvasElement>((resolve, reject) => {
    worker.onmessage = ({ data: { result } }) => {
      const g = surface(result.width, result.height);
      g.putImageData(result, 0, 0);
      worker.terminate();
      resolve(g.canvas);
    };
    worker.onerror = (e) => {
      worker.terminate();
      reject(e);
    };
    renderLab(
      worker,
      img,
      p.tool,
      lab,
      inksFor(img, lab, p.tool === "Print Lab"),
      1800,
      map,
    );
  });
}
// Keep a full-size raster for zooming. Resample it to the actual display
// resolution so the compositor doesn't alias small, repeating threads.
function present(canvas: HTMLCanvasElement, art: HTMLCanvasElement) {
  const rect = canvas.getBoundingClientRect();
  const factor = Math.min(1, (rect.width * devicePixelRatio) / art.width);
  const w = Math.max(1, Math.round(art.width * factor)),
    h = Math.max(1, Math.round(art.height * factor));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const g = canvas.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(art, 0, 0, w, h);
}

export function useArtwork(p: Project, map: boolean, zoom: number) {
  const ref = useRef<HTMLCanvasElement>(null);
  const raster = useRef<HTMLCanvasElement | null>(null);
  const [colors, setColors] = useState<string[]>([]);
  const [error, setError] = useState(false);
  const lab = p.labs[p.tool];
  const src = lab?.src || p.type.image;
  const image = useRef<HTMLImageElement | null>(null);
  const queue = useRef<{
    busy: boolean;
    next?: () => void;
    worker: Worker;
  } | null>(null);
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      if (raster.current && ref.current) present(ref.current, raster.current);
    });
    observer.observe(ref.current!);
    if (raster.current) present(ref.current!, raster.current);
    return () => observer.disconnect();
  }, [zoom]);
  useEffect(() => {
    if (!lab) return;
    const worker = new Worker(new URL("./render.worker.ts", import.meta.url), {
      type: "module",
    });
    const q: NonNullable<typeof queue.current> = { worker, busy: false };
    queue.current = q;
    worker.onmessage = ({ data: { result } }) => {
      const g = surface(result.width, result.height);
      g.putImageData(result, 0, 0);
      raster.current = g.canvas;
      present(ref.current!, g.canvas);
      ref.current!.dataset.rendered = p.tool;
      q.busy = false;
      const next = q.next;
      q.next = undefined;
      next?.();
    };
    worker.onerror = () => {
      q.busy = false;
      setError(true);
    };
    return () => {
      worker.terminate();
      queue.current = null;
    };
  }, [p.tool, src, !!lab]);
  useEffect(() => {
    let disposed = false,
      timer = 0;
    const draw = async () => {
      if (src && image.current?.src !== src) {
        const img = await decode(src);
        if (disposed) return;
        image.current = img;
      }
      if (!lab) {
        const art = drawType(p.type, image.current ?? undefined, 1200);
        raster.current = art;
        present(ref.current!, art);
        ref.current!.dataset.rendered = p.tool;
      } else {
        const img = image.current!,
          inks = inksFor(img, lab, p.tool === "Print Lab");
        setColors(inks);
        const q = queue.current!;
        // At most one frame in flight and one pending. Drop superseded slider
        // positions and refine the last preview after the pointer comes to rest.
        const schedule = (max: number) => {
          const job = () => {
            if (disposed) return;
            q.busy = true;
            renderLab(q.worker, img, p.tool, lab, inks, max, map);
          };
          if (q.busy) q.next = job;
          else job();
        };
        schedule(640);
        timer = window.setTimeout(() => schedule(1800), 170);
      }
    };
    setError(false);
    const frame = requestAnimationFrame(() =>
      draw().catch(() => {
        if (!disposed) setError(true);
      }),
    );
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [src, p, map, lab]);
  return { ref, colors, error };
}
