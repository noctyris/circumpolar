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
import { formatDecDegrees, formatRaHours } from "@/lib/sky-projection";
import {
  estimateFieldOfView,
  fitMosaicView,
  meanSkyCenter,
  orientFieldOfViewForAspect,
  projectionLocalScale,
  projectSkyPoint,
  skyTangentOffset,
} from "@/lib/sky-mosaic";

const DEG = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const DEC_LIMIT = 85;
const MIN_TILE_PX = 22;
const MAX_PIXELS_PER_DEGREE = 3200;
const NORTH_PROBE_RAD = 0.001;
const STAR_COUNT = 520;

type MosaicView = { ra: number; dec: number; scale: number };

type SkyStar = {
  ra: number;
  dec: number;
  size: number;
  alpha: number;
  hue: "white" | "indigo" | "cyan";
};

type Hit = {
  picture: PlanetariumPicture;
  x: number;
  y: number;
  halfWidth: number;
  halfHeight: number;
  angle: number;
};

type HoverState = {
  picture: PlanetariumPicture;
  x: number;
  y: number;
};

type LoadedImage = {
  image: HTMLImageElement;
  aspect: number;
};

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function createStars(count: number): SkyStar[] {
  let seed = 20261219;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const hues: SkyStar["hue"][] = ["white", "white", "indigo", "cyan"];

  return Array.from({ length: count }, () => ({
    ra: random() * 360,
    dec: (Math.asin(2 * random() - 1) / DEG),
    size: 0.5 + random() * random() * 1.7,
    alpha: 0.22 + random() * 0.6,
    hue: hues[Math.floor(random() * hues.length)],
  }));
}

function starColor(hue: SkyStar["hue"]): string {
  if (hue === "indigo") return "#c7d2fe";
  if (hue === "cyan") return "#cffafe";
  return "#eef2ff";
}

export default function SkyMosaic({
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
  const imagesRef = useRef(new Map<number, LoadedImage>());
  const fitPxPerDegreeRef = useRef(1);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{ distance: number; scale: number } | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  } | null>(null);

  const center = useMemo(() => meanSkyCenter(pictures), [pictures]);
  const [view, setView] = useState<MosaicView>(() => ({ ...center, scale: 1 }));
  const [hovered, setHovered] = useState<HoverState | null>(null);
  const viewRef = useRef(view);
  const hoveredRef = useRef(hovered);
  const stars = useMemo(() => createStars(STAR_COUNT), []);

  // Charge les images une seule fois par photo.
  useEffect(() => {
    let cancelled = false;
    const current = imagesRef.current;

    for (const picture of pictures) {
      if (current.has(picture.id)) continue;
      const image = new Image();
      image.decoding = "async";
      image.onload = () => {
        if (cancelled) return;
        current.set(picture.id, {
          image,
          aspect: image.naturalWidth / Math.max(1, image.naturalHeight),
        });
        drawRef.current();
      };
      image.src = getCldImageUrl({
        width: "900",
        src: picture.publicid,
        quality: "auto",
        format: "webp",
        transformations: [],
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

    if (
      canvas.width !== Math.round(width * dpr) ||
      canvas.height !== Math.round(height * dpr)
    ) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const sky = viewRef.current;
    const fit = fitMosaicView(pictures, width, height);
    fitPxPerDegreeRef.current = fit.pxPerDegree;
    const pxPerDeg = fit.pxPerDegree * sky.scale;
    const cx = width / 2;
    const cy = height / 2;

    const toScreen = (ra: number, dec: number) => {
      const projection = projectSkyPoint(ra, dec, sky);
      return {
        projection,
        x: cx + projection.x * RAD_TO_DEG * pxPerDeg,
        y: cy - projection.y * RAD_TO_DEG * pxPerDeg,
      };
    };

    const background = ctx.createRadialGradient(
      cx,
      cy,
      0,
      cx,
      cy,
      Math.max(width, height) * 0.75
    );
    background.addColorStop(0, "#111128");
    background.addColorStop(0.55, "#080814");
    background.addColorStop(1, "#030308");
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);

    // Étoiles de fond projetées sur la voûte.
    for (const star of stars) {
      const point = toScreen(star.ra, star.dec);
      if (!point.projection.visible) continue;
      if (point.x < -20 || point.x > width + 20 || point.y < -20 || point.y > height + 20) {
        continue;
      }
      const depth = 0.35 + 0.65 * Math.max(0, point.projection.z);
      ctx.globalAlpha = star.alpha * depth;
      ctx.fillStyle = starColor(star.hue);
      if (star.size > 1.3) {
        const span = star.size * 2.4;
        ctx.fillRect(point.x - span, point.y - 0.35, span * 2, 0.7);
        ctx.fillRect(point.x - 0.35, point.y - span, 0.7, span * 2);
      } else {
        ctx.beginPath();
        ctx.arc(point.x, point.y, star.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // Grille équatoriale.
    const strokeCurve = (points: Array<{ ra: number; dec: number }>, color: string) => {
      ctx.beginPath();
      let started = false;
      for (const point of points) {
        const projected = projectSkyPoint(point.ra, point.dec, sky);
        if (!projected.visible) {
          started = false;
          continue;
        }
        const sx = cx + projected.x * RAD_TO_DEG * pxPerDeg;
        const sy = cy - projected.y * RAD_TO_DEG * pxPerDeg;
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
      const points: Array<{ ra: number; dec: number }> = [];
      for (let dec = -90; dec <= 90; dec += 3) points.push({ ra, dec });
      strokeCurve(points, "rgba(129, 140, 248, 0.1)");
    }
    for (let dec = -60; dec <= 60; dec += 30) {
      const points: Array<{ ra: number; dec: number }> = [];
      for (let ra = 0; ra <= 360; ra += 3) points.push({ ra, dec });
      strokeCurve(
        points,
        dec === 0 ? "rgba(165, 180, 252, 0.16)" : "rgba(129, 140, 248, 0.1)"
      );
    }

    ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(165, 180, 252, 0.5)";
    for (let ra = 0; ra < 360; ra += 30) {
      const point = toScreen(ra, 0);
      if (!point.projection.visible) continue;
      if (point.x < 20 || point.x > width - 20 || point.y < 20 || point.y > height - 20) {
        continue;
      }
      ctx.fillText(formatRaHours(ra), point.x, point.y - 9);
    }
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(165, 180, 252, 0.42)";
    for (let dec = -60; dec <= 60; dec += 30) {
      const point = toScreen(sky.ra, dec);
      if (!point.projection.visible) continue;
      if (point.x < 0 || point.x > width - 50 || point.y < 16 || point.y > height - 16) {
        continue;
      }
      ctx.fillText(formatDecDegrees(dec), point.x + 7, point.y);
    }

    // Images : les grands champs d'abord, les gros plans par-dessus.
    const items = pictures
      .map((picture) => {
        const loaded = imagesRef.current.get(picture.id);
        const fov = orientFieldOfViewForAspect(
          estimateFieldOfView(picture),
          loaded?.aspect
        );
        return {
          picture,
          loaded,
          fov,
          area: fov.widthDeg * fov.heightDeg,
        };
      })
      .sort((a, b) => b.area - a.area);

    const hits: Hit[] = [];
    const minTile = Math.min(width, height) < 520 ? 18 : MIN_TILE_PX;

    for (const { picture, loaded, fov } of items) {
      const projected = projectSkyPoint(picture.ra, picture.dec, sky);
      if (!projected.visible) continue;

      const sx = cx + projected.x * RAD_TO_DEG * pxPerDeg;
      const sy = cy - projected.y * RAD_TO_DEG * pxPerDeg;
      const localScale = projectionLocalScale(projected.z);
      const localPxPerDeg = pxPerDeg * localScale;
      let drawWidth = fov.widthDeg * localPxPerDeg;
      let drawHeight = fov.heightDeg * localPxPerDeg;

      if (Math.max(drawWidth, drawHeight) < minTile) {
        const boost = minTile / Math.max(drawWidth, drawHeight, 0.0001);
        drawWidth *= boost;
        drawHeight *= boost;
      }

      const margin = Math.max(drawWidth, drawHeight) / 2 + 24;
      if (sx + margin < 0 || sx - margin > width || sy + margin < 0 || sy - margin > height) {
        continue;
      }

      const northPoint = skyTangentOffset(picture.ra, picture.dec, 0, NORTH_PROBE_RAD);
      const northProjected = projectSkyPoint(northPoint.ra, northPoint.dec, sky);
      let northAngle = -Math.PI / 2;
      if (northProjected.visible) {
        const dx = northProjected.x - projected.x;
        const dy = northProjected.y - projected.y;
        if (Math.hypot(dx, dy) > 1e-9) {
          northAngle = Math.atan2(-dy, dx);
        }
      }

      const rotation = (picture.sky_rotation ?? 0) * DEG;
      const angle = northAngle + Math.PI / 2 + rotation;
      const hoveredNow = hoveredRef.current?.picture.id === picture.id;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(angle);

      ctx.shadowColor = hoveredNow ? "rgba(103, 232, 249, 0.75)" : "rgba(0, 0, 0, 0.8)";
      ctx.shadowBlur = hoveredNow ? 24 : 12;
      ctx.shadowOffsetY = hoveredNow ? 0 : 4;
      ctx.fillStyle = "#070711";
      ctx.fillRect(-drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;

      if (loaded) {
        ctx.drawImage(
          loaded.image,
          -drawWidth / 2,
          -drawHeight / 2,
          drawWidth,
          drawHeight
        );
      } else {
        const placeholder = ctx.createLinearGradient(
          -drawWidth / 2,
          -drawHeight / 2,
          drawWidth / 2,
          drawHeight / 2
        );
        placeholder.addColorStop(0, "#312e81");
        placeholder.addColorStop(1, "#0e7490");
        ctx.fillStyle = placeholder;
        ctx.fillRect(-drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
        ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
        const fontSize = Math.max(9, Math.min(28, Math.min(drawWidth, drawHeight) * 0.32));
        ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(
          (picture.title || picture.target).trim().slice(0, 2).toUpperCase(),
          0,
          0
        );
      }

      ctx.lineWidth = hoveredNow ? 2 : 1;
      ctx.strokeStyle = hoveredNow
        ? "rgba(165, 180, 252, 0.95)"
        : "rgba(165, 180, 252, 0.32)";
      ctx.strokeRect(
        -drawWidth / 2 + 0.5,
        -drawHeight / 2 + 0.5,
        Math.max(1, drawWidth - 1),
        Math.max(1, drawHeight - 1)
      );
      ctx.restore();

      if (hoveredNow || Math.max(drawWidth, drawHeight) >= 64) {
        const label = (picture.title || picture.target).trim();
        const cosA = Math.abs(Math.cos(angle));
        const sinA = Math.abs(Math.sin(angle));
        const bottomOffset = (sinA * drawWidth + cosA * drawHeight) / 2 + 7;
        ctx.save();
        ctx.font = `600 ${hoveredNow ? 11 : 10}px ui-sans-serif, system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.shadowColor = "rgba(0, 0, 0, 0.95)";
        ctx.shadowBlur = 6;
        ctx.fillStyle = hoveredNow ? "rgba(255,255,255,0.96)" : "rgba(255,255,255,0.72)";
        ctx.fillText(label, sx, sy + bottomOffset, Math.max(110, drawWidth + 70));
        ctx.restore();
      }

      hits.push({
        picture,
        x: sx,
        y: sy,
        halfWidth: drawWidth / 2,
        halfHeight: drawHeight / 2,
        angle,
      });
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

  const maxScale = useCallback(() => {
    const fitPx = fitPxPerDegreeRef.current || 1;
    return Math.max(2, MAX_PIXELS_PER_DEGREE / fitPx);
  }, []);

  const zoomAt = useCallback(
    (factor: number, clientX?: number, clientY?: number) => {
      const canvas = canvasRef.current;
      const fitPx = fitPxPerDegreeRef.current || 1;
      const limit = Math.max(2, MAX_PIXELS_PER_DEGREE / fitPx);

      setView((current) => {
        const nextScale = clamp(current.scale * factor, 1, limit);
        if (Math.abs(nextScale - current.scale) < 1e-4) return current;

        if (clientX === undefined || clientY === undefined || !canvas) {
          return { ...current, scale: nextScale };
        }

        const rect = canvas.getBoundingClientRect();
        const dx = clientX - (rect.left + rect.width / 2);
        const dy = clientY - (rect.top + rect.height / 2);
        const oldPxPerDeg = fitPx * current.scale;
        const shift = 1 - current.scale / nextScale;
        const east = (dx / oldPxPerDeg) * shift;
        const north = (-dy / oldPxPerDeg) * shift;
        const dec = clamp(current.dec + north, -DEC_LIMIT, DEC_LIMIT);
        const ra = normalizeRa(
          current.ra + east / Math.max(0.15, Math.cos(dec * DEG))
        );

        return { ra, dec, scale: nextScale };
      });
    },
    []
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    function onWheel(event: WheelEvent) {
      event.preventDefault();
      const multiplier = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1;
      const factor = clamp(Math.exp(-event.deltaY * multiplier * 0.0015), 0.4, 2.5);
      zoomAt(factor, event.clientX, event.clientY);
      setHovered(null);
    }

    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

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
      const dx = x - hit.x;
      const dy = y - hit.y;
      const cos = Math.cos(-hit.angle);
      const sin = Math.sin(-hit.angle);
      const localX = dx * cos - dy * sin;
      const localY = dx * sin + dy * cos;
      if (
        Math.abs(localX) <= hit.halfWidth + 4 &&
        Math.abs(localY) <= hit.halfHeight + 4
      ) {
        return hit;
      }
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
        x: clamp(hit.x, 80, rect.width - 80),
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
        scale: viewRef.current.scale,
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
      const target = pinchRef.current.scale * (distance / pinchRef.current.distance);
      const limit = maxScale();
      setView((current) => ({
        ...current,
        scale: clamp(target, 1, limit),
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

    const fitPx = fitPxPerDegreeRef.current || 1;
    setView((current) => {
      const pxPerDeg = Math.max(0.001, fitPx * current.scale);
      const dec = clamp(current.dec + dy / pxPerDeg, -DEC_LIMIT, DEC_LIMIT);
      const ra = normalizeRa(
        current.ra - dx / pxPerDeg / Math.max(0.15, Math.cos(dec * DEG))
      );
      return { ...current, ra, dec };
    });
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

  function resetView() {
    setView({ ...center, scale: 1 });
    setHovered(null);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLCanvasElement>) {
    const fitPx = fitPxPerDegreeRef.current || 1;

    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const direction = event.key === "ArrowLeft" ? -1 : 1;
      setView((current) => {
        const step = 90 / Math.max(0.001, fitPx * current.scale);
        const dec = current.dec;
        const ra = normalizeRa(
          current.ra + (direction * step) / Math.max(0.15, Math.cos(dec * DEG))
        );
        return { ...current, ra };
      });
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      const direction = event.key === "ArrowUp" ? 1 : -1;
      setView((current) => {
        const step = 90 / Math.max(0.001, fitPx * current.scale);
        return {
          ...current,
          dec: clamp(current.dec + direction * step, -DEC_LIMIT, DEC_LIMIT),
        };
      });
    } else if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      zoomAt(1.5);
    } else if (event.key === "-" || event.key === "_") {
      event.preventDefault();
      zoomAt(1 / 1.5);
    } else if (event.key === "0") {
      event.preventDefault();
      resetView();
    }
  }

  const atMinZoom = view.scale <= 1.0001;

  return (
    <div className="space-y-3">
      <div className="relative h-[min(64vh,700px)] min-h-[340px] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#05050a] sm:h-[min(70vh,700px)]">
        <canvas
          ref={canvasRef}
          tabIndex={0}
          role="img"
          aria-label={dictionary.mosaicAria}
          className={`h-full w-full touch-none outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/70 ${
            hovered ? "cursor-pointer" : "cursor-grab active:cursor-grabbing"
          }`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onPointerLeave={() => {
            if (pointersRef.current.size === 0) setHovered(null);
          }}
          onKeyDown={onKeyDown}
          onContextMenu={(event) => event.preventDefault()}
        />

        <div className="pointer-events-none absolute left-2 top-2 rounded-full border border-white/10 bg-black/50 px-2.5 py-1 font-mono text-[9px] uppercase tracking-widest text-indigo-100/65 backdrop-blur sm:left-3 sm:top-3">
          RA {formatRaHours(view.ra)} · Dec {formatDecDegrees(view.dec)}
        </div>

        <div className="absolute right-2 top-2 flex flex-col gap-1.5 sm:right-3 sm:top-3">
          <button
            type="button"
            onClick={() => zoomAt(1.6)}
            aria-label={dictionary.zoomIn}
            title={dictionary.zoomIn}
            className="pointer-events-auto inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-black/55 text-white/75 backdrop-blur transition hover:bg-white/10 hover:text-white disabled:opacity-35 sm:h-9 sm:w-9"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => zoomAt(1 / 1.6)}
            disabled={atMinZoom}
            aria-label={dictionary.zoomOut}
            title={dictionary.zoomOut}
            className="pointer-events-auto inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-black/55 text-white/75 backdrop-blur transition hover:bg-white/10 hover:text-white disabled:opacity-35 sm:h-9 sm:w-9"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={resetView}
            disabled={atMinZoom}
            aria-label={dictionary.resetView}
            title={dictionary.resetView}
            className="pointer-events-auto inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-black/55 text-white/75 backdrop-blur transition hover:bg-white/10 hover:text-white disabled:opacity-35 sm:h-9 sm:w-9"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {hovered && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-xl border border-indigo-300/25 bg-[#080812]/95 px-3 py-2 text-center shadow-[0_18px_50px_-20px_rgba(0,0,0,0.9)] backdrop-blur"
            style={{ left: hovered.x, top: Math.max(54, hovered.y - 14) }}
          >
            <p className="whitespace-nowrap font-subtitle text-[10px] uppercase tracking-widest text-white">
              {(hovered.picture.title || hovered.picture.target).trim()}
            </p>
            <p className="mt-0.5 whitespace-nowrap font-mono text-[9px] uppercase tracking-widest text-indigo-200/60">
              {hovered.picture.title ? `${hovered.picture.target.trim()} · ` : ""}
              {categoryLabel(hovered.picture.target_category, locale)} ·{" "}
              {dictionary.viewPhoto}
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
