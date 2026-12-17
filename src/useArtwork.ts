import { useEffect, useRef, useState } from "react";
import { applied, type Project } from "./model";
import { decode, surface, drawType } from "./typefold";
import RenderWorker from "./render.worker?worker&inline";

function raster(data: ImageData) {
  const g = surface(data.width, data.height);
  g.putImageData(data, 0, 0);
  return g.canvas;
}
function process(
  worker: Worker,
  p: Project,
  base: HTMLCanvasElement,
  map = false,
  id = 0,
  detail = 1,
) {
  const source = base
    .getContext("2d")!
    .getImageData(0, 0, base.width, base.height);
  worker.postMessage(
    { id, source, order: applied(p), labs: p.labs, tool: p.tool, map, detail },
    [source.data.buffer],
  );
}
export async function fullSize(p: Project) {
  const base = drawType(
    p.type,
    p.type.image ? await decode(p.type.image) : undefined,
  );
  if (!applied(p).length) return base;
  const worker = new RenderWorker();
  try {
    return await new Promise<HTMLCanvasElement>((resolve, reject) => {
      worker.onmessage = ({ data: { result } }) => {
        try {
          resolve(raster(result));
        } catch (e) {
          reject(e);
        }
      };
      worker.onerror = reject;
      process(worker, p, base);
    });
  } finally {
    worker.terminate();
  }
}
function present(canvas: HTMLCanvasElement, art: HTMLCanvasElement) {
  const factor = Math.min(
    1,
    (canvas.getBoundingClientRect().width * devicePixelRatio) / art.width,
  );
  const w = Math.max(1, Math.round(art.width * factor)),
    h = Math.max(1, Math.round(art.height * factor));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const g = canvas.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  // On WebKit a single wide reduction can skip entire yarns. Box-filter
  // in two passes before the final fractional reduction.
  let source = art;
  while (source.width > 1.92 * w) {
    const half = surface(
      Math.round(source.width / 2),
      Math.round(source.height / 2),
    );
    half.drawImage(source, 0, 0, half.canvas.width, half.canvas.height);
    source = half.canvas;
  }
  g.drawImage(source, 0, 0, w, h);
}

export function useArtwork(p: Project, map: boolean, zoom: number) {
  const ref = useRef<HTMLCanvasElement>(null);
  const original = useRef<HTMLCanvasElement>(null);
  const art = useRef<HTMLCanvasElement | null>(null);
  const [colors, setColors] = useState<string[]>([]);
  const [error, setError] = useState(false);
  const image = useRef<HTMLImageElement | null>(null);
  const src = p.type.image;
  const cache = useRef(
    new Map<
      number,
      { key: string; image: string; canvas: HTMLCanvasElement }
    >(),
  );
  const worker = useRef<Worker | null>(null);
  const generation = useRef(0);
  const running = useRef(false);
  const pending = useRef<null | (() => void)>(null);
  const lastDraft = useRef<Project | null>(null);
  const high = applied(p).at(-1) === "Stitch Lab" && !map && zoom >= 1.8;
  useEffect(() => {
    const paint = () => {
      if (ref.current && art.current) present(ref.current, art.current);
    };
    const obs = new ResizeObserver(paint);
    obs.observe(ref.current!);
    paint();
    return () => obs.disconnect();
  }, [zoom, p.tool]);
  const finished = useRef(-1);
  type Frame = {
    id: number;
    result: ImageData;
    colors: string[];
    before?: ImageData;
  };
  function show({ id, result, colors, before }: Frame) {
    const c = ref.current;
    if (!c) return;
    art.current = raster(result);
    present(c, art.current);
    c.dataset.rendered = p.tool;
    c.dataset.resolution = String(Math.max(result.width, result.height));
    if (before && original.current) {
      const b = original.current;
      b.width = before.width;
      b.height = before.height;
      b.getContext("2d")!.putImageData(before, 0, 0);
    }
    setColors(colors);
    setError(false);
  }
  useEffect(() => {
    const w = (worker.current = new RenderWorker());
    w.onmessage = ({ data }: MessageEvent<Frame>) => {
      if (
        finished.current !== generation.current &&
        (data.id === generation.current || pending.current)
      )
        show(data);
      running.current = false;
      const job = pending.current;
      pending.current = null;
      job?.();
    };
    w.onerror = () => {
      running.current = false;
      setError(true);
    };
    return () => {
      w.terminate();
      running.current = false;
      pending.current = null;
    };
  }, [p.tool]);
  useEffect(() => {
    let timer = 0,
      disposed = false;
    let detailWorker: Worker | undefined;
    const id = ++generation.current;
    const c = ref.current!,
      stack = applied(p);
    const key = JSON.stringify({ ...p.type, image: undefined });
    const draw = async () => {
      if (src && image.current?.src !== src) {
        const img = await decode(src);
        if (disposed) return;
        image.current = img;
      }
      const base = (size: number) => {
        const old = cache.current.get(size);
        if (old?.key === key && old.image === src) return old.canvas;
        const canvas = drawType(p.type, image.current ?? undefined, size);
        cache.current.set(size, { key, image: src, canvas });
        return canvas;
      };
      if (!stack.length) {
        c.dataset.resolution = "1200";
        art.current = base(1200);
        present(c, art.current);
        c.dataset.rendered = p.tool;
        timer = window.setTimeout(() => {
          if (!disposed) {
            art.current = base(1800);
            present(c, art.current);
            c.dataset.resolution = "1800";
          }
        }, 160);
        return;
      }
      if (p !== lastDraft.current) {
        const job = () => {
          if (disposed) return;
          running.current = true;
          process(worker.current!, p, base(560), map, id);
        };
        if (running.current) pending.current = job;
        else job();
      }
      lastDraft.current = p;
      // A new pull cancels the expensive detail pass immediately. The draft
      // worker stays warm and keeps only the most recent pointer position.
      timer = window.setTimeout(() => {
        const w = (detailWorker = new RenderWorker());
        w.onmessage = ({ data }: MessageEvent<Frame>) => {
          if (!disposed && id === generation.current) {
            finished.current = id;
            show(data);
          }
          w.terminate();
        };
        w.onerror = () => {
          if (!disposed) setError(true);
          w.terminate();
        };
        process(w, p, base(1800), map, id, high ? 1.6 : 1);
      }, 215);
    };
    setError(false);
    const frame = requestAnimationFrame(() =>
      draw().catch(() => {
        if (!disposed) setError(true);
      }),
    );
    return () => {
      disposed = true;
      detailWorker?.terminate();
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [p, map, src, high]);
  return { ref, original, colors, error };
}
