"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getCldImageUrl } from "next-cloudinary";
import { Minus, Plus, RotateCcw } from "lucide-react";
import {
  categoryLabel,
  getDictionary,
  localePath,
  type Locale,
} from "@/lib/i18n";
import { normalizeRa, type PlanetariumPicture } from "@/lib/planetarium";
import {
  formatDecDegrees,
  formatRaHours,
  projectSky,
} from "@/lib/sky-projection";

const MIN_ZOOM = 1;
const MAX_ZOOM = 3.5;
const PATCH_RADIUS_RAD = (9 * Math.PI) / 180;
const DEC_LIMIT = 89;

type SkyView = { ra: number; dec: number; zoom: number };

type Star = {
  ra: number;
  dec: number;
  size: number;
  alpha: number;
};

type Hit = {
  picture: PlanetariumPicture;
  x: number;
  y: number;
  r: number;
  z: number;
};

type HoverState = {
  picture: PlanetariumPicture;
  x: number;
  y: number;
};

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function createStars(count: number): Star[] {
  let seed = 20261219;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  return Array.from({ length: count }, () => ({
    ra: random() * 360,
    dec: Math.asin(2 * random() - 1) / (Math.PI / 180),
    size: 0.4 + random() * random() * 1.6,
    alpha: 0.25 + random() * 0.65,
  }));
}

function initialView(pictures: PlanetariumPicture[]): SkyView {
  if (pictures.length === 0) return { ra: 0, dec: 20, zoom: 1 };

  let sinSum = 0;
  let cosSum = 0;
  let decSum = 0;

  for (const picture of pictures) {
    const ra = (picture.ra * Math.PI) / 180;
    sinSum += Math.sin(ra);
    cosSum += Math.cos(ra);
    decSum += picture.dec;
  }

  return {
    ra: normalizeRa((Math.atan2(sinSum, cosSum) * 180) / Math.PI),
    dec: clamp(decSum / pictures.length, -50, 60),
    zoom: 1,
  };
}

export default function SkySphere({
  pictures,
  locale,
}: {
  pictures: PlanetariumPicture[];
  locale: Locale;
}) {
  const router = useRouter();
  const dictionary = getDictionary(locale).planetarium;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef<() => void>(() => {});
  const hitsRef = useRef<Hit[]>([]);
  const imagesRef = useRef(new Map<number, HTMLImageElement>());
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{ distance: number; zoom: number } | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  } | null>(null);

  const [view, setView] = useState<SkyView>(() => initialView(pictures));
  const [hovered, setHovered] = useState<HoverState | null>(null);
  const viewRef = useRef(view);
  const hoveredRef = useRef(hovered);
  const stars = useMemo(() => createStars(650), []);

  // Charge les vignettes Cloudinary une seule fois par image.
  useEffect(() => {
    let cancelled = false;
    const current = imagesRef.current;

    for (const picture of pictures) {
      if (current.has(picture.id)) continue;
      const image = new Image();
      image.decoding = "async";
      image.onload = () => {
        if (cancelled) return;
        current.set(picture.id, image);
        drawRef.current();
      };
      image.src = getCldImageUrl({
        width: "320",
        height: "320",
        src: picture.publicid,
        quality: "auto",
        format: "webp",
        transformations: [],
        crop: "fill",
      });
    }

    return () => {
      cancelled = true;
    };
  }, [pictures]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const sky = viewRef.current;
    const cx = width / 2;
    const cy = height / 2;
    const radius = Math.min(width, height) * 0.46;
    const R = radius * sky.zoom;

    const background = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(width, height) * 0.7);
    background.addColorStop(0, "#111128");
    background.addColorStop(0.55, "#080814");
    background.addColorStop(1, "#030308");
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);

    // Étoiles de fond.
    for (const star of stars) {
      const point = projectSky(star.ra, star.dec, sky);
      if (point.z <= 0) continue;
      const sx = cx + point.x * R;
      const sy = cy - point.y * R;
      const depth = 0.3 + 0.7 * point.z;
      ctx.globalAlpha = star.alpha * depth;
      ctx.fillStyle = "#e0e7ff";
      ctx.beginPath();
      ctx.arc(sx, sy, star.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Limbe de la sphère.
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(129, 140, 248, 0.22)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Grille équatoriale et méridiens.
    const strokeParallel = (points: { ra: number; dec: number }[], color: string) => {
      let started = false;
      ctx.beginPath();
      for (const point of points) {
        const projected = projectSky(point.ra, point.dec, sky);
        if (projected.z < 0.005) {
          started = false;
          continue;
        }
        const sx = cx + projected.x * R;
        const sy = cy - projected.y * R;
        if (started) ctx.lineTo(sx, sy);
        else {
          ctx.moveTo(sx, sy);
          started = true;
        }
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.stroke();
    };

    for (let ra = 0; ra < 360; ra += 30) {
      const points = [];
      for (let dec = -90; dec <= 90; dec += 3) points.push({ ra, dec });
      strokeParallel(points, "rgba(129, 140, 248, 0.11)");
    }
    for (let dec = -60; dec <= 60; dec += 30) {
      const points = [];
      for (let ra = 0; ra <= 360; ra += 3) points.push({ ra, dec });
      strokeParallel(points, dec === 0 ? "rgba(165, 180, 252, 0.2)" : "rgba(129, 140, 248, 0.11)");
    }

    // Graduations.
    ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(165, 180, 252, 0.5)";
    for (let ra = 0; ra < 360; ra += 30) {
      const projected = projectSky(ra, 0, sky);
      if (projected.z < 0.15) continue;
      ctx.fillText(formatRaHours(ra), cx + projected.x * R, cy - projected.y * R - 8);
    }
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(165, 180, 252, 0.4)";
    for (const dec of [-60, -30, 0, 30, 60]) {
      const projected = projectSky(sky.ra, dec, sky);
      if (projected.z < 0.1) continue;
      ctx.fillText(formatDecDegrees(dec), cx + projected.x * R + 6, cy - projected.y * R);
    }

    // Images : de l'arrière vers l'avant.
    const projectedPictures = pictures
      .map((picture) => ({ picture, point: projectSky(picture.ra, picture.dec, sky) }))
      .sort((a, b) => a.point.z - b.point.z);

    const hits: Hit[] = [];
    for (const { picture, point } of projectedPictures) {
      if (point.z <= 0.015) continue;

      const sx = cx + point.x * R;
      const sy = cy - point.y * R;
      const r = Math.max(
        15,
        R * Math.sin(PATCH_RADIUS_RAD) * (0.4 + 0.6 * Math.sqrt(point.z))
      );

      if (sx + r < -40 || sx - r > width + 40 || sy + r < -40 || sy - r > height + 40) {
        continue;
      }

      const hoveredNow = hoveredRef.current?.picture.id === picture.id;
      const image = imagesRef.current.get(picture.id);

      ctx.save();
      ctx.shadowColor = hoveredNow ? "rgba(103, 232, 249, 0.85)" : "rgba(99, 102, 241, 0.75)";
      ctx.shadowBlur = hoveredNow ? 26 : 14;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fillStyle = "#0a0a18";
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.clip();
      if (image) {
        ctx.drawImage(image, sx - r, sy - r, r * 2, r * 2);
      } else {
        const placeholder = ctx.createLinearGradient(sx - r, sy - r, sx + r, sy + r);
        placeholder.addColorStop(0, "#312e81");
        placeholder.addColorStop(1, "#0e7490");
        ctx.fillStyle = placeholder;
        ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
        ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
        ctx.font = `600 ${Math.max(10, r * 0.45)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText((picture.title || picture.target).slice(0, 2).toUpperCase(), sx, sy);
      }
      ctx.restore();

      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.strokeStyle = hoveredNow
        ? "rgba(165, 180, 252, 0.95)"
        : "rgba(129, 140, 248, 0.55)";
      ctx.lineWidth = hoveredNow ? 2 : 1.25;
      ctx.stroke();

      if (point.z > 0.18 || hoveredNow) {
        const label = picture.title || picture.target;
        ctx.save();
        ctx.font = "600 10px ui-sans-serif, system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
        ctx.shadowBlur = 5;
        ctx.fillStyle = hoveredNow ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.72)";
        ctx.fillText(label, sx, sy + r + 6, Math.max(96, r * 3));
        ctx.restore();
      }

      hits.push({ picture, x: sx, y: sy, r, z: point.z });
    }

    hitsRef.current = hits;
  }, [pictures, stars]);

  useEffect(() => {
    viewRef.current = view;
    hoveredRef.current = hovered;
    drawRef.current = draw;
  });

  useEffect(() => {
    draw();
  }, [draw, view, hovered]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const observer = new ResizeObserver(() => drawRef.current());
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    function onWheel(event: WheelEvent) {
      event.preventDefault();
      const multiplier = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1;
      setView((current) => ({
        ...current,
        zoom: clamp(current.zoom - event.deltaY * multiplier * 0.0015, MIN_ZOOM, MAX_ZOOM),
      }));
      setHovered(null);
    }

    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, []);

  const localPoint = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  };

  const findHit = (x: number, y: number): Hit | null => {
    const hits = hitsRef.current;
    for (let index = hits.length - 1; index >= 0; index -= 1) {
      const hit = hits[index];
      if (Math.hypot(x - hit.x, y - hit.y) <= hit.r + 4) return hit;
    }
    return null;
  };

  const updateHover = (clientX: number, clientY: number) => {
    const point = localPoint(clientX, clientY);
    const hit = findHit(point.x, point.y);
    setHovered((current) => {
      if (!hit) return current === null ? current : null;
      if (current?.picture.id === hit.picture.id) return current;
      const canvas = canvasRef.current;
      if (!canvas) return current;
      const rect = canvas.getBoundingClientRect();
      return {
        picture: hit.picture,
        x: clamp(hit.x, 70, rect.width - 70),
        y: hit.y,
      };
    });
  };

  function onPointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    setHovered(null);

    if (pointersRef.current.size === 1) {
      dragRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        lastX: event.clientX,
        lastY: event.clientY,
        moved: false,
      };
      pinchRef.current = null;
    } else if (pointersRef.current.size === 2) {
      const [a, b] = Array.from(pointersRef.current.values());
      pinchRef.current = {
        distance: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        zoom: viewRef.current.zoom,
      };
      dragRef.current = null;
    }
  }

  function onPointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!pointersRef.current.has(event.pointerId)) {
      updateHover(event.clientX, event.clientY);
      return;
    }

    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointersRef.current.size === 2 && pinchRef.current) {
      const [a, b] = Array.from(pointersRef.current.values());
      const distance = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const baseZoom = pinchRef.current.zoom;
      const ratio = distance / pinchRef.current.distance;
      setView((current) => ({
        ...current,
        zoom: clamp(baseZoom * ratio, MIN_ZOOM, MAX_ZOOM),
      }));
      return;
    }

    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const dx = event.clientX - drag.lastX;
    const dy = event.clientY - drag.lastY;
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;

    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 5) {
      drag.moved = true;
    }
    if (!drag.moved) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const radius = Math.max(40, Math.min(rect.width, rect.height) * 0.46 * viewRef.current.zoom);
    const factor = (180 / Math.PI) / radius;

    setView((current) => ({
      ...current,
      ra: normalizeRa(current.ra - dx * factor),
      dec: clamp(current.dec + dy * factor, -DEC_LIMIT, DEC_LIMIT),
    }));
  }

  function onPointerUp(event: React.PointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current;
    const wasSingle = pointersRef.current.size === 1;
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    dragRef.current = null;

    if (wasSingle && drag && !drag.moved) {
      const point = localPoint(event.clientX, event.clientY);
      const hit = findHit(point.x, point.y);
      if (hit) {
        router.push(localePath(locale, `/image/${hit.picture.id}`));
        return;
      }
    }

    if (event.pointerType === "mouse") {
      updateHover(event.clientX, event.clientY);
    }
  }

  function zoomBy(delta: number) {
    setView((current) => ({
      ...current,
      zoom: clamp(current.zoom + delta, MIN_ZOOM, MAX_ZOOM),
    }));
    setHovered(null);
  }

  function resetView() {
    setView(initialView(pictures));
    setHovered(null);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLCanvasElement>) {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const direction = event.key === "ArrowLeft" ? -1 : 1;
      setView((current) => ({ ...current, ra: normalizeRa(current.ra + direction * 10) }));
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      const direction = event.key === "ArrowUp" ? 1 : -1;
      setView((current) => ({
        ...current,
        dec: clamp(current.dec + direction * 10, -DEC_LIMIT, DEC_LIMIT),
      }));
    } else if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      zoomBy(0.25);
    } else if (event.key === "-" || event.key === "_") {
      event.preventDefault();
      zoomBy(-0.25);
    } else if (event.key === "0") {
      event.preventDefault();
      resetView();
    }
  }

  return (
    <div className="space-y-3">
      <div className="relative h-[min(58vh,620px)] min-h-[300px] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#05050a] sm:h-[min(68vh,620px)]">
        <canvas
          ref={canvasRef}
          tabIndex={0}
          role="img"
          aria-label={dictionary.sphereAria}
          className="h-full w-full cursor-grab touch-none outline-none active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-indigo-400/70"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onPointerLeave={() => setHovered(null)}
          onKeyDown={onKeyDown}
          onContextMenu={(event) => event.preventDefault()}
        />

        <div className="pointer-events-none absolute left-2 top-2 rounded-full border border-white/10 bg-black/50 px-2.5 py-1 font-mono text-[9px] uppercase tracking-widest text-indigo-100/65 backdrop-blur sm:left-3 sm:top-3">
          RA {formatRaHours(view.ra)} · Dec {formatDecDegrees(view.dec)}
        </div>

        <div className="absolute right-2 top-2 flex flex-col gap-1.5 sm:right-3 sm:top-3">
          <button
            type="button"
            onClick={() => zoomBy(0.35)}
            disabled={view.zoom >= MAX_ZOOM}
            aria-label={dictionary.zoomIn}
            title={dictionary.zoomIn}
            className="pointer-events-auto inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-black/55 sm:h-9 sm:w-9 text-white/75 backdrop-blur transition hover:bg-white/10 hover:text-white disabled:opacity-35"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => zoomBy(-0.35)}
            disabled={view.zoom <= MIN_ZOOM}
            aria-label={dictionary.zoomOut}
            title={dictionary.zoomOut}
            className="pointer-events-auto inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-black/55 sm:h-9 sm:w-9 text-white/75 backdrop-blur transition hover:bg-white/10 hover:text-white disabled:opacity-35"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={resetView}
            aria-label={dictionary.resetView}
            title={dictionary.resetView}
            className="pointer-events-auto inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-black/55 sm:h-9 sm:w-9 text-white/75 backdrop-blur transition hover:bg-white/10 hover:text-white"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {hovered && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-xl border border-indigo-300/25 bg-[#080812]/95 px-3 py-2 text-center shadow-[0_18px_50px_-20px_rgba(0,0,0,0.9)] backdrop-blur"
            style={{ left: hovered.x, top: Math.max(54, hovered.y - 12) }}
          >
            <p className="whitespace-nowrap font-subtitle text-[10px] uppercase tracking-widest text-white">
              {hovered.picture.title || hovered.picture.target}
            </p>
            <p className="mt-0.5 whitespace-nowrap font-mono text-[9px] uppercase tracking-widest text-indigo-200/60">
              {hovered.picture.title ? `${hovered.picture.target} · ` : ""}
              {categoryLabel(hovered.picture.target_category, locale)} · {dictionary.viewPhoto}
            </p>
          </div>
        )}
      </div>

      <p className="px-2 text-center font-mono text-[10px] uppercase tracking-widest text-white/45">
        {dictionary.dragHint}
      </p>
    </div>
  );
}
