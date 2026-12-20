"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getCldImageUrl } from "next-cloudinary";
import { Crosshair, Minus, Plus, RotateCcw } from "lucide-react";
import {
  categoryLabel,
  getDictionary,
  localePath,
  type Locale,
} from "@/lib/i18n";
import { normalizeRa, type PlanetariumPicture } from "@/lib/planetarium";
import { formatDecDegrees, formatRaHours } from "@/lib/sky-projection";
import { CATALOG_STARS, CONSTELLATION_LINES } from "@/lib/sky-catalog";
import {
  createSkyImageProjector,
  estimateFieldOfView,
  fitMosaicView,
  meanSkyCenter,
  orientFieldOfViewForAspect,
  projectSkyPoint,
  projectSkyVector,
  skyBasis,
  skyImageFrame,
  skyVector,
  type Vec3,
} from "@/lib/sky-mosaic";

const DEG = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const DEC_LIMIT = 85;
const MAX_PIXELS_PER_DEGREE = 3200;
const SMALL_IMAGE_MARKER_PX = 22;
const SMALL_IMAGE_MARKER_FADE_PX = 8;
const SMALL_IMAGE_MARKER_RADIUS = 7;
const FAINT_STAR_COUNT = 1200;
const STAR_TAU = Math.PI * 2;

type MosaicView = { ra: number; dec: number; scale: number };

type BucketStar = {
  vector: Vec3;
  radius: number;
};

type StarBucket = {
  color: string;
  alpha: number;
  stars: BucketStar[];
};

type BrightStar = BucketStar & {
  color: string;
  alpha: number;
};

type SkyCatalog = {
  buckets: StarBucket[];
  bright: BrightStar[];
  constellations: Vec3[][];
};

type Hit = {
  picture: PlanetariumPicture;
  x: number;
  y: number;
  polygon: Array<{ x: number; y: number }>;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  markerRadius: number;
};

type MeshVertex = {
  x: number;
  y: number;
  visible: boolean;
  sourceX: number;
  sourceY: number;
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

function tracePolygon(
  ctx: CanvasRenderingContext2D,
  polygon: Array<{ x: number; y: number }>
) {
  if (polygon.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(polygon[0].x, polygon[0].y);
  for (let index = 1; index < polygon.length; index += 1) {
    ctx.lineTo(polygon[index].x, polygon[index].y);
  }
  ctx.closePath();
}

function pointInPolygon(
  x: number,
  y: number,
  polygon: Array<{ x: number; y: number }>
): boolean {
  let inside = false;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index, index += 1) {
    const a = polygon[index];
    const b = polygon[previous];
    if (
      a.y > y !== b.y > y &&
      x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x
    ) {
      inside = !inside;
    }
  }
  return inside;
}

function distanceToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(px - ax, py - ay);
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / lengthSquared, 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function hitContainsPoint(hit: Hit, x: number, y: number): boolean {
  const left = Math.min(hit.minX, hit.x - hit.markerRadius);
  const right = Math.max(hit.maxX, hit.x + hit.markerRadius);
  const top = Math.min(hit.minY, hit.y - hit.markerRadius);
  const bottom = Math.max(hit.maxY, hit.y + hit.markerRadius);
  if (x < left - 4 || x > right + 4 || y < top - 4 || y > bottom + 4) {
    return false;
  }
  if (
    hit.markerRadius > 0 &&
    Math.hypot(x - hit.x, y - hit.y) <= hit.markerRadius + 4
  ) {
    return true;
  }
  if (pointInPolygon(x, y, hit.polygon)) return true;

  for (
    let index = 0, previous = hit.polygon.length - 1;
    index < hit.polygon.length;
    previous = index, index += 1
  ) {
    const a = hit.polygon[index];
    const b = hit.polygon[previous];
    if (distanceToSegment(x, y, a.x, a.y, b.x, b.y) <= 4) return true;
  }
  return false;
}

function drawCenterCrosshair(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number
) {
  const gap = 2.5;
  const length = 7;
  ctx.save();
  ctx.strokeStyle = "rgba(165, 180, 252, 0.42)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x - length, y);
  ctx.lineTo(x - gap, y);
  ctx.moveTo(x + gap, y);
  ctx.lineTo(x + length, y);
  ctx.moveTo(x, y - length);
  ctx.lineTo(x, y - gap);
  ctx.moveTo(x, y + gap);
  ctx.lineTo(x, y + length);
  ctx.stroke();
  ctx.fillStyle = "rgba(165, 180, 252, 0.5)";
  ctx.beginPath();
  ctx.arc(x, y, 0.75, 0, STAR_TAU);
  ctx.fill();
  ctx.restore();
}

function drawTexturedTriangle(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  a: MeshVertex,
  b: MeshVertex,
  c: MeshVertex
) {
  if (!a.visible || !b.visible || !c.visible) return;

  const ds1 = b.sourceX - a.sourceX;
  const dt1 = b.sourceY - a.sourceY;
  const ds2 = c.sourceX - a.sourceX;
  const dt2 = c.sourceY - a.sourceY;
  const determinant = ds1 * dt2 - ds2 * dt1;
  if (Math.abs(determinant) < 1e-6) return;

  const dx1 = b.x - a.x;
  const dy1 = b.y - a.y;
  const dx2 = c.x - a.x;
  const dy2 = c.y - a.y;
  if (Math.abs(dx1 * dy2 - dy1 * dx2) < 0.01) return;

  const a11 = (dx1 * dt2 - dx2 * dt1) / determinant;
  const a12 = (ds1 * dx2 - ds2 * dx1) / determinant;
  const a21 = (dy1 * dt2 - dy2 * dt1) / determinant;
  const a22 = (ds1 * dy2 - ds2 * dy1) / determinant;
  const tx = a.x - a11 * a.sourceX - a12 * a.sourceY;
  const ty = a.y - a21 * a.sourceX - a22 * a.sourceY;

  const centerX = (a.x + b.x + c.x) / 3;
  const centerY = (a.y + b.y + c.y) / 3;
  const expand = (vertex: MeshVertex) => {
    const offsetX = vertex.x - centerX;
    const offsetY = vertex.y - centerY;
    const length = Math.hypot(offsetX, offsetY) || 1;
    return {
      x: vertex.x + (offsetX / length) * 0.6,
      y: vertex.y + (offsetY / length) * 0.6,
    };
  };
  const pa = expand(a);
  const pb = expand(b);
  const pc = expand(c);

  const minSourceX = Math.max(
    0,
    Math.floor(Math.min(a.sourceX, b.sourceX, c.sourceX)) - 1
  );
  const minSourceY = Math.max(
    0,
    Math.floor(Math.min(a.sourceY, b.sourceY, c.sourceY)) - 1
  );
  const maxSourceX = Math.min(
    image.naturalWidth,
    Math.ceil(Math.max(a.sourceX, b.sourceX, c.sourceX)) + 1
  );
  const maxSourceY = Math.min(
    image.naturalHeight,
    Math.ceil(Math.max(a.sourceY, b.sourceY, c.sourceY)) + 1
  );
  const sourceWidth = maxSourceX - minSourceX;
  const sourceHeight = maxSourceY - minSourceY;
  if (sourceWidth <= 0 || sourceHeight <= 0) return;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pa.x, pa.y);
  ctx.lineTo(pb.x, pb.y);
  ctx.lineTo(pc.x, pc.y);
  ctx.closePath();
  ctx.clip();
  ctx.transform(a11, a21, a12, a22, tx, ty);
  ctx.drawImage(
    image,
    minSourceX,
    minSourceY,
    sourceWidth,
    sourceHeight,
    minSourceX,
    minSourceY,
    sourceWidth,
    sourceHeight
  );
  ctx.restore();
}

function drawAffineImage(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  topLeft: MeshVertex,
  topRight: MeshVertex,
  bottomLeft: MeshVertex
) {
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  if (width <= 0 || height <= 0) return;

  const a11 = (topRight.x - topLeft.x) / width;
  const a21 = (topRight.y - topLeft.y) / width;
  const a12 = (bottomLeft.x - topLeft.x) / height;
  const a22 = (bottomLeft.y - topLeft.y) / height;

  ctx.save();
  ctx.transform(a11, a21, a12, a22, topLeft.x, topLeft.y);
  ctx.drawImage(image, 0, 0, width, height);
  ctx.restore();
}

function bvToColor(bv: number): string {
  if (bv < -0.1) return "#cfe0ff";
  if (bv < 0.25) return "#eef2ff";
  if (bv < 0.65) return "#fff7e6";
  if (bv < 1.2) return "#ffe0b0";
  return "#ffc9a3";
}

/** Coordonnées galactiques (l, b) vers équatoriales J2000 (RA, Dec), en degrés. */
function galacticToEquatorial(lDeg: number, bDeg: number): { ra: number; dec: number } {
  const l = lDeg * DEG;
  const b = bDeg * DEG;
  const gx = Math.cos(b) * Math.cos(l);
  const gy = Math.cos(b) * Math.sin(l);
  const gz = Math.sin(b);

  const x = -0.0548755604 * gx + 0.4941094279 * gy - 0.867666149 * gz;
  const y = -0.8734370902 * gx - 0.44482963 * gy - 0.1980763734 * gz;
  const z = -0.4838350155 * gx + 0.7469822445 * gy + 0.4559837762 * gz;

  return {
    ra: normalizeRa(Math.atan2(y, x) * RAD_TO_DEG),
    dec: Math.asin(clamp(z, -1, 1)) * RAD_TO_DEG,
  };
}

function createSkyCatalog(): SkyCatalog {
  const bucketMap = new Map<string, StarBucket>();
  const bright: BrightStar[] = [];

  const addStar = (vector: Vec3, radius: number, alpha: number, color: string) => {
    const quantized = Math.max(0.24, Math.round(alpha / 0.08) * 0.08);
    const key = `${color}|${quantized.toFixed(2)}`;
    let bucket = bucketMap.get(key);
    if (!bucket) {
      bucket = { color, alpha: quantized, stars: [] };
      bucketMap.set(key, bucket);
    }
    bucket.stars.push({ vector, radius });
  };

  // Étoiles réelles du catalogue (magnitude ≤ 5,4).
  for (const [ra, dec, mag, bv] of CATALOG_STARS) {
    const vector = skyVector(ra, dec);
    const radius = clamp(0.3 + (5.6 - mag) * 0.19, 0.3, 1.75);
    const alpha = clamp(0.95 - (mag + 1.5) * 0.075, 0.34, 0.98);
    const color = bvToColor(bv);

    if (mag <= 2.6) {
      bright.push({ vector, radius, alpha, color });
    } else {
      addStar(vector, radius, alpha, color);
    }
  }

  // Poussière d'étoiles supplémentaires, répartie sur la sphère et le long
  // de la Voie lactée pour donner du relief aux régions non photographiées.
  const random = (() => {
    let seed = 20261219;
    return () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  })();
  const faintColors = ["#eef2ff", "#dbeafe", "#c7d2fe", "#cffafe"];

  for (let index = 0; index < FAINT_STAR_COUNT; index += 1) {
    let ra: number;
    let dec: number;

    if (index % 2 === 0) {
      const l = random() * 360;
      const b = (random() + random() - 1) * 9;
      ({ ra, dec } = galacticToEquatorial(l, b));
    } else {
      ra = random() * 360;
      dec = Math.asin(2 * random() - 1) * RAD_TO_DEG;
    }

    const radius = 0.3 + random() * 0.42;
    const alpha = 0.24 + random() * 0.42;
    const color = faintColors[Math.floor(random() * faintColors.length)];
    addStar(skyVector(ra, dec), radius, alpha, color);
  }

  return {
    buckets: Array.from(bucketMap.values()),
    bright,
    constellations: CONSTELLATION_LINES.map((line) =>
      line.map(([ra, dec]) => skyVector(ra, dec))
    ),
  };
}

const skyCatalog = createSkyCatalog();

const GRID_CURVES: Array<{ vectors: Vec3[]; color: string }> = (() => {
  const curves: Array<{ vectors: Vec3[]; color: string }> = [];
  for (let ra = 0; ra < 360; ra += 30) {
    const vectors: Vec3[] = [];
    for (let dec = -90; dec <= 90; dec += 3) vectors.push(skyVector(ra, dec));
    curves.push({ vectors, color: "rgba(129, 140, 248, 0.1)" });
  }
  for (let dec = -60; dec <= 60; dec += 30) {
    const vectors: Vec3[] = [];
    for (let ra = 0; ra <= 360; ra += 3) vectors.push(skyVector(ra, dec));
    curves.push({
      vectors,
      color:
        dec === 0 ? "rgba(165, 180, 252, 0.16)" : "rgba(129, 140, 248, 0.1)",
    });
  }
  return curves;
})();

const OPEN_FIELD_VERTEX_SHADER = `
  attribute vec2 aPosition;
  void main() {
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }
`;

const OPEN_FIELD_FRAGMENT_SHADER = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif

  uniform vec2 uResolution;
  uniform float uPxPerRad;
  uniform vec3 uViewForward;
  uniform vec3 uViewEast;
  uniform vec3 uViewNorth;
  uniform vec3 uImageForward;
  uniform vec3 uImageEast;
  uniform vec3 uImageNorth;
  uniform vec2 uRight;
  uniform vec2 uUp;
  uniform vec2 uTanHalf;
  uniform sampler2D uImage;

  void main() {
    vec2 pixel = vec2(
      gl_FragCoord.x - uResolution.x * 0.5,
      (uResolution.y - gl_FragCoord.y) - uResolution.y * 0.5
    );
    float xProjection = pixel.x / uPxPerRad;
    float yProjection = -pixel.y / uPxPerRad;
    float halfX = xProjection * 0.5;
    float halfY = yProjection * 0.5;
    float radius2 = halfX * halfX + halfY * halfY;
    float inverse = 1.0 / (1.0 + radius2);
    float forwardComponent = (1.0 - radius2) * inverse;
    vec3 world =
      -(xProjection * inverse) * uViewEast +
      (yProjection * inverse) * uViewNorth +
      forwardComponent * uViewForward;

    float depth = dot(world, uImageForward);
    if (depth <= 0.0) discard;
    vec2 tangent = vec2(
      dot(world, uImageEast) / depth,
      dot(world, uImageNorth) / depth
    );
    float u = dot(tangent, uRight) / uTanHalf.x;
    float v = -dot(tangent, uUp) / uTanHalf.y;
    if (abs(u) > 1.0 || abs(v) > 1.0) discard;

    vec2 textureCoordinate = vec2((u + 1.0) * 0.5, (1.0 - v) * 0.5);
    gl_FragColor = texture2D(uImage, textureCoordinate);
  }
`;

type OpenFieldGlUniforms = {
  uResolution: WebGLUniformLocation | null;
  uPxPerRad: WebGLUniformLocation | null;
  uViewForward: WebGLUniformLocation | null;
  uViewEast: WebGLUniformLocation | null;
  uViewNorth: WebGLUniformLocation | null;
  uImageForward: WebGLUniformLocation | null;
  uImageEast: WebGLUniformLocation | null;
  uImageNorth: WebGLUniformLocation | null;
  uRight: WebGLUniformLocation | null;
  uUp: WebGLUniformLocation | null;
  uTanHalf: WebGLUniformLocation | null;
  uImage: WebGLUniformLocation | null;
};

type OpenFieldGlRenderer = {
  gl: WebGLRenderingContext;
  program: WebGLProgram;
  buffer: WebGLBuffer;
  position: number;
  uniforms: OpenFieldGlUniforms;
  textures: Map<number, WebGLTexture>;
};

function compileGlShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createOpenFieldGlRenderer(
  canvas: HTMLCanvasElement
): OpenFieldGlRenderer | null {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    premultipliedAlpha: false,
    powerPreference: "high-performance",
  }) as WebGLRenderingContext | null;
  if (!gl) return null;

  const vertexShader = compileGlShader(gl, gl.VERTEX_SHADER, OPEN_FIELD_VERTEX_SHADER);
  const fragmentShader = compileGlShader(
    gl,
    gl.FRAGMENT_SHADER,
    OPEN_FIELD_FRAGMENT_SHADER
  );
  if (!vertexShader || !fragmentShader) return null;

  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }

  const buffer = gl.createBuffer();
  if (!buffer) return null;
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    gl.STATIC_DRAW
  );
  const position = gl.getAttribLocation(program, "aPosition");
  if (position < 0) return null;
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);

  const uniform = (name: string) => gl.getUniformLocation(program, name);
  return {
    gl,
    program,
    buffer,
    position,
    uniforms: {
      uResolution: uniform("uResolution"),
      uPxPerRad: uniform("uPxPerRad"),
      uViewForward: uniform("uViewForward"),
      uViewEast: uniform("uViewEast"),
      uViewNorth: uniform("uViewNorth"),
      uImageForward: uniform("uImageForward"),
      uImageEast: uniform("uImageEast"),
      uImageNorth: uniform("uImageNorth"),
      uRight: uniform("uRight"),
      uUp: uniform("uUp"),
      uTanHalf: uniform("uTanHalf"),
      uImage: uniform("uImage"),
    },
    textures: new Map(),
  };
}

function createOpenFieldTexture(
  gl: WebGLRenderingContext,
  image: HTMLImageElement
): WebGLTexture | null {
  const texture = gl.createTexture();
  if (!texture) return null;
  try {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  } catch {
    gl.deleteTexture(texture);
    return null;
  }
  return texture;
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
  const glCanvasRef = useRef<HTMLCanvasElement>(null);
  const glRendererRef = useRef<OpenFieldGlRenderer | null>(null);
  const glFailedRef = useRef(false);
  const drawRef = useRef<() => void>(() => {});
  const frameRef = useRef<number | null>(null);
  const hitsRef = useRef<Hit[]>([]);
  const imagesRef = useRef(new Map<number, LoadedImage>());
  const fitPxPerDegreeRef = useRef(0);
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
  const [showCrosshair, setShowCrosshair] = useState(true);
  const viewRef = useRef(view);
  const hoveredRef = useRef(hovered);
  const scheduleDraw = useCallback(() => {
    if (frameRef.current !== null) return;
    frameRef.current = window.requestAnimationFrame(() => {
      frameRef.current = null;
      drawRef.current();
    });
  }, []);

  useEffect(() => {
    return () => {
      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    };
  }, []);

  // Charge les images une seule fois par photo.
  useEffect(() => {
    let cancelled = false;
    const current = imagesRef.current;

    for (const picture of pictures) {
      if (current.has(picture.id)) continue;
      const image = new Image();
      image.decoding = "async";
      if (picture.target_category === "Open Field") {
        image.crossOrigin = "anonymous";
      }
      image.onload = () => {
        if (cancelled) return;
        current.set(picture.id, {
          image,
          aspect: image.naturalWidth / Math.max(1, image.naturalHeight),
        });
        scheduleDraw();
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
  }, [pictures, scheduleDraw]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const canvasContext = canvas.getContext("2d");
    if (!canvasContext) return;
    const ctx = canvasContext;

    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    const maxDprForArea = Math.sqrt(2_800_000 / Math.max(1, width * height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.max(1, maxDprForArea));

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
    if (fitPxPerDegreeRef.current <= 0) {
      fitPxPerDegreeRef.current = fit.pxPerDegree;
    }
    const cx = width / 2;
    const cy = height / 2;
    const basis = skyBasis(sky);
    const pxPerRad = fitPxPerDegreeRef.current * sky.scale * RAD_TO_DEG;

    // Les grands champs Open Field servent de fond sous la carte du ciel et
    // les autres images ; les autres catégories restent au premier plan.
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

    const toScreen = (ra: number, dec: number) => {
      const projection = projectSkyPoint(ra, dec, sky);
      return {
        projection,
        x: cx + projection.x * pxPerRad,
        y: cy - projection.y * pxPerRad,
      };
    };

    const toScreenVector = (vector: Vec3) => {
      const projection = projectSkyVector(vector, basis);
      if (!projection.visible) return null;
      return {
        x: cx + projection.x * pxPerRad,
        y: cy - projection.y * pxPerRad,
        z: projection.z,
      };
    };

    const webglDrawnIds = new Set<number>();
    const glCanvas = glCanvasRef.current;
    if (glCanvas && !glFailedRef.current) {
      let renderer = glRendererRef.current;
      if (!renderer) {
        renderer = createOpenFieldGlRenderer(glCanvas);
        if (renderer) glRendererRef.current = renderer;
        else glFailedRef.current = true;
      }
      if (renderer) {
        const { gl } = renderer;
        if (glCanvas.width !== canvas.width || glCanvas.height !== canvas.height) {
          glCanvas.width = canvas.width;
          glCanvas.height = canvas.height;
        }
        gl.viewport(0, 0, glCanvas.width, glCanvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(renderer.program);
        gl.bindBuffer(gl.ARRAY_BUFFER, renderer.buffer);
        gl.enableVertexAttribArray(renderer.position);
        gl.vertexAttribPointer(renderer.position, 2, gl.FLOAT, false, 0, 0);
        const uniforms = renderer.uniforms;
        gl.uniform2f(uniforms.uResolution, glCanvas.width, glCanvas.height);
        gl.uniform1f(uniforms.uPxPerRad, pxPerRad * dpr);
        gl.uniform3f(
          uniforms.uViewForward,
          basis.forward[0],
          basis.forward[1],
          basis.forward[2]
        );
        gl.uniform3f(uniforms.uViewEast, basis.east[0], basis.east[1], basis.east[2]);
        gl.uniform3f(
          uniforms.uViewNorth,
          basis.north[0],
          basis.north[1],
          basis.north[2]
        );
        gl.activeTexture(gl.TEXTURE0);
        gl.uniform1i(uniforms.uImage, 0);

        for (const item of items) {
          if (item.picture.target_category !== "Open Field" || !item.loaded) continue;
          let texture: WebGLTexture | null =
            renderer.textures.get(item.picture.id) ?? null;
          if (!texture) {
            texture = createOpenFieldTexture(gl, item.loaded.image);
            if (texture) renderer.textures.set(item.picture.id, texture);
          }
          if (!texture) continue;

          const frame = skyImageFrame({
            ra: item.picture.ra,
            dec: item.picture.dec,
            widthDeg: item.fov.widthDeg,
            heightDeg: item.fov.heightDeg,
            rotationDeg: item.picture.sky_rotation,
            mirrored: item.picture.sky_mirrored,
          });
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.uniform3f(
            uniforms.uImageForward,
            frame.center[0],
            frame.center[1],
            frame.center[2]
          );
          gl.uniform3f(
            uniforms.uImageEast,
            frame.east[0],
            frame.east[1],
            frame.east[2]
          );
          gl.uniform3f(
            uniforms.uImageNorth,
            frame.north[0],
            frame.north[1],
            frame.north[2]
          );
          gl.uniform2f(uniforms.uRight, frame.rightEast, frame.rightNorth);
          gl.uniform2f(uniforms.uUp, frame.upEast, frame.upNorth);
          gl.uniform2f(uniforms.uTanHalf, frame.tanHalfWidth, frame.tanHalfHeight);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          webglDrawnIds.add(item.picture.id);
        }
      }
    }

    drawItems(items.filter((item) => item.picture.target_category === "Open Field"));

    // Grille équatoriale.
    for (const curve of GRID_CURVES) {
      ctx.beginPath();
      let started = false;
      for (const vector of curve.vectors) {
        const projected = projectSkyVector(vector, basis);
        if (!projected.visible) {
          started = false;
          continue;
        }
        const sx = cx + projected.x * pxPerRad;
        const sy = cy - projected.y * pxPerRad;
        if (started) ctx.lineTo(sx, sy);
        else {
          ctx.moveTo(sx, sy);
          started = true;
        }
      }
      ctx.strokeStyle = curve.color;
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Tracés de constellations, sans noms, sous les étoiles et sous les images.
    ctx.save();
    ctx.strokeStyle = "rgba(165, 180, 252, 0.2)";
    ctx.lineWidth = 1;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    for (const line of skyCatalog.constellations) {
      let started = false;
      for (const vector of line) {
        const point = toScreenVector(vector);
        if (
          !point ||
          point.x < -40 ||
          point.x > width + 40 ||
          point.y < -40 ||
          point.y > height + 40
        ) {
          started = false;
          continue;
        }
        if (started) ctx.lineTo(point.x, point.y);
        else {
          ctx.moveTo(point.x, point.y);
          started = true;
        }
      }
    }
    ctx.stroke();
    ctx.restore();

    // Étoiles de fond : catalogue réel + poussière d'étoiles.
    // Projection en ligne pour éviter des milliers d'allocations par image.
    const east = basis.east;
    const north = basis.north;
    const forward = basis.forward;

    for (const bucket of skyCatalog.buckets) {
      ctx.fillStyle = bucket.color;
      ctx.globalAlpha = bucket.alpha;
      ctx.beginPath();
      for (const star of bucket.stars) {
        const vector = star.vector;
        const z =
          vector[0] * forward[0] +
          vector[1] * forward[1] +
          vector[2] * forward[2];
        const denominator = 1 + z;
        if (denominator < 0.08) continue;

        const x =
          cx -
          ((2 * (vector[0] * east[0] + vector[1] * east[1] + vector[2] * east[2])) /
            denominator) *
            pxPerRad;
        if (x < -6 || x > width + 6) continue;
        const y =
          cy -
          ((2 * (vector[0] * north[0] + vector[1] * north[1] + vector[2] * north[2])) /
            denominator) *
            pxPerRad;
        if (y < -6 || y > height + 6) continue;

        if (star.radius < 0.58) {
          ctx.rect(x - 0.5, y - 0.5, 1, 1);
        } else {
          ctx.moveTo(x + star.radius, y);
          ctx.arc(x, y, star.radius, 0, STAR_TAU);
        }
      }
      ctx.fill();
    }

    for (const star of skyCatalog.bright) {
      const vector = star.vector;
      const z =
        vector[0] * forward[0] +
        vector[1] * forward[1] +
        vector[2] * forward[2];
      const denominator = 1 + z;
      if (denominator < 0.08) continue;

      const x =
        cx -
        ((2 * (vector[0] * east[0] + vector[1] * east[1] + vector[2] * east[2])) /
          denominator) *
          pxPerRad;
      if (x < -10 || x > width + 10) continue;
      const y =
        cy -
        ((2 * (vector[0] * north[0] + vector[1] * north[1] + vector[2] * north[2])) /
          denominator) *
          pxPerRad;
      if (y < -10 || y > height + 10) continue;

      const depth = 0.55 + 0.45 * Math.max(0, z);
      const alpha = star.alpha * depth;

      ctx.fillStyle = star.color;
      ctx.globalAlpha = alpha * 0.2;
      ctx.beginPath();
      ctx.arc(x, y, star.radius * 2.7, 0, STAR_TAU);
      ctx.fill();

      const spike = star.radius * 3.3;
      ctx.globalAlpha = alpha * 0.6;
      ctx.fillRect(x - spike, y - 0.3, spike * 2, 0.6);
      ctx.fillRect(x - 0.3, y - spike, 0.6, spike * 2);

      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(x, y, star.radius, 0, STAR_TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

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

    // Images du premier plan : les grands champs d'abord, les gros plans
    // par-dessus, après les étoiles et constellations.
    function drawItems(itemsToDraw: typeof items) {
      for (const { picture, loaded, fov } of itemsToDraw) {
      const projectImage = createSkyImageProjector(
        {
          ra: picture.ra,
          dec: picture.dec,
          widthDeg: fov.widthDeg,
          heightDeg: fov.heightDeg,
          rotationDeg: picture.sky_rotation,
          mirrored: picture.sky_mirrored,
        },
        basis
      );

      // Subdivise les grands champs pour épouser la courbure de la sphère ;
      // un petit champ reste sur une seule cellule, déjà quasiment plane.
      const maxFov = Math.max(fov.widthDeg, fov.heightDeg);
      let cols = clamp(Math.ceil(fov.widthDeg / 9), 1, 12);
      let rows = clamp(Math.ceil(fov.heightDeg / 9), 1, 12);
      if (maxFov > 2 && cols === 1 && rows === 1) {
        cols = 2;
        rows = 2;
      }
      const image = loaded?.image;
      const imageWidth = image?.naturalWidth ?? 1;
      const imageHeight = image?.naturalHeight ?? 1;
      const grid: MeshVertex[][] = [];
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      let visibleCount = 0;

      for (let row = 0; row <= rows; row += 1) {
        const v = (row / rows) * 2 - 1;
        const line: MeshVertex[] = [];
        for (let col = 0; col <= cols; col += 1) {
          const u = (col / cols) * 2 - 1;
          const projection = projectImage(u, v);
          const x = cx + projection.x * pxPerRad;
          const y = cy - projection.y * pxPerRad;
          const visible =
            projection.visible && Number.isFinite(x) && Number.isFinite(y);
          line.push({
            x,
            y,
            visible,
            sourceX: (col / cols) * imageWidth,
            sourceY: (row / rows) * imageHeight,
          });
          if (visible) {
            visibleCount += 1;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
        grid.push(line);
      }

      if (visibleCount < 4 || !Number.isFinite(minX)) continue;
      const margin = 40;
      if (
        maxX < -margin ||
        minX > width + margin ||
        maxY < -margin ||
        minY > height + margin
      ) {
        continue;
      }

      const centerProjection = projectImage(0, 0);
      const centerVisible =
        centerProjection.visible &&
        Number.isFinite(centerProjection.x) &&
        Number.isFinite(centerProjection.y);
      const sx = centerVisible ? cx + centerProjection.x * pxPerRad : (minX + maxX) / 2;
      const sy = centerVisible ? cy - centerProjection.y * pxPerRad : (minY + maxY) / 2;

      const polygon: Array<{ x: number; y: number }> = [];
      const addBoundaryPoint = (vertex: MeshVertex) => {
        if (!vertex.visible) return;
        const last = polygon[polygon.length - 1];
        if (!last || Math.hypot(last.x - vertex.x, last.y - vertex.y) > 0.01) {
          polygon.push({ x: vertex.x, y: vertex.y });
        }
      };
      for (let col = 0; col <= cols; col += 1) addBoundaryPoint(grid[0][col]);
      for (let row = 1; row <= rows; row += 1) addBoundaryPoint(grid[row][cols]);
      for (let col = cols - 1; col >= 0; col -= 1) addBoundaryPoint(grid[rows][col]);
      for (let row = rows - 1; row >= 1; row -= 1) addBoundaryPoint(grid[row][0]);
      if (polygon.length > 1) {
        const first = polygon[0];
        const last = polygon[polygon.length - 1];
        if (Math.hypot(first.x - last.x, first.y - last.y) <= 0.01) polygon.pop();
      }
      if (polygon.length < 3) continue;

      const hoveredNow = hoveredRef.current?.picture.id === picture.id;
      const renderedInWebgl = loaded != null && webglDrawnIds.has(picture.id);

      if (!renderedInWebgl) {
        ctx.save();
        ctx.fillStyle = "#070711";
        tracePolygon(ctx, polygon);
        ctx.fill();
        ctx.restore();

        if (image) {
          const topLeft = grid[0][0];
          const topRight = grid[0][cols];
          const bottomLeft = grid[rows][0];
          const bottomRight = grid[rows][cols];
          const canUseAffine =
            maxFov <= 2 &&
            topLeft.visible &&
            topRight.visible &&
            bottomLeft.visible &&
            bottomRight.visible;

          ctx.save();
          ctx.imageSmoothingEnabled = true;
          if (canUseAffine) {
            drawAffineImage(ctx, image, topLeft, topRight, bottomLeft);
          } else {
            for (let row = 0; row < rows; row += 1) {
              for (let col = 0; col < cols; col += 1) {
                const a = grid[row][col];
                const b = grid[row][col + 1];
                const c = grid[row + 1][col];
                const d = grid[row + 1][col + 1];
                drawTexturedTriangle(ctx, image, a, b, c);
                drawTexturedTriangle(ctx, image, b, d, c);
              }
            }
          }
          ctx.restore();
        } else {
          ctx.save();
          tracePolygon(ctx, polygon);
          ctx.clip();
          const placeholder = ctx.createLinearGradient(minX, minY, maxX, maxY);
          placeholder.addColorStop(0, "#312e81");
          placeholder.addColorStop(1, "#0e7490");
          ctx.fillStyle = placeholder;
          ctx.fillRect(minX, minY, maxX - minX, maxY - minY);
          ctx.restore();

          const span = Math.max(maxX - minX, maxY - minY);
          const fontSize = Math.max(9, Math.min(28, span * 0.32));
          ctx.save();
          ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
          ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(
            (picture.title || picture.target).trim().slice(0, 2).toUpperCase(),
            sx,
            sy
          );
          ctx.restore();
        }
      }

      const span = Math.max(maxX - minX, maxY - minY);
      const markerOpacity = clamp(
        (SMALL_IMAGE_MARKER_PX - span) / SMALL_IMAGE_MARKER_FADE_PX,
        0,
        1
      );
      const markerRadius =
        markerOpacity > 0
          ? Math.max(SMALL_IMAGE_MARKER_RADIUS, span / 2 + 3)
          : 0;

      if (centerVisible && markerOpacity > 0.01 && markerRadius > 0) {
        ctx.save();
        ctx.globalAlpha = markerOpacity;
        ctx.fillStyle = hoveredNow
          ? "rgba(103, 232, 249, 0.16)"
          : "rgba(129, 140, 248, 0.09)";
        ctx.beginPath();
        ctx.arc(sx, sy, markerRadius + 2.5, 0, STAR_TAU);
        ctx.fill();
        ctx.fillStyle = hoveredNow
          ? "rgba(103, 232, 249, 0.18)"
          : "rgba(129, 140, 248, 0.12)";
        ctx.beginPath();
        ctx.arc(sx, sy, markerRadius, 0, STAR_TAU);
        ctx.fill();
        ctx.strokeStyle = hoveredNow
          ? "rgba(165, 220, 252, 0.95)"
          : "rgba(165, 180, 252, 0.62)";
        if (hoveredNow) {
          ctx.shadowColor = "rgba(103, 232, 249, 0.9)";
          ctx.shadowBlur = 14;
        }
        ctx.lineWidth = hoveredNow ? 1.4 : 1;
        ctx.beginPath();
        ctx.arc(sx, sy, markerRadius, 0, STAR_TAU);
        ctx.stroke();
        ctx.restore();
      }

      if (hoveredNow) {
        ctx.save();
        ctx.shadowColor = "rgba(103, 232, 249, 0.85)";
        ctx.shadowBlur = 22;
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "rgba(165, 180, 252, 0.85)";
        tracePolygon(ctx, polygon);
        ctx.stroke();
        ctx.restore();
      }

      if (hoveredNow || span >= 64) {
        const label = (picture.title || picture.target).trim();
        ctx.save();
        ctx.font = `600 ${hoveredNow ? 11 : 10}px ui-sans-serif, system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.shadowColor = "rgba(0, 0, 0, 0.95)";
        ctx.shadowBlur = 6;
        ctx.fillStyle = hoveredNow ? "rgba(255,255,255,0.96)" : "rgba(255,255,255,0.72)";
        ctx.fillText(
          label,
          (minX + maxX) / 2,
          maxY + 7,
          Math.max(110, maxX - minX + 70)
        );
        ctx.restore();
      }

        hits.push({
          picture,
          x: sx,
          y: sy,
          polygon,
          minX,
          maxX,
          minY,
          maxY,
          markerRadius: centerVisible ? markerRadius : 0,
        });
      }
    }

    drawItems(items.filter((item) => item.picture.target_category !== "Open Field"));

    if (showCrosshair) {
      drawCenterCrosshair(ctx, cx, cy);
    }

    hitsRef.current = hits;
  }, [pictures, showCrosshair]);

  useEffect(() => {
    viewRef.current = view;
    hoveredRef.current = hovered;
    drawRef.current = draw;
    scheduleDraw();
  }, [draw, view, hovered, scheduleDraw]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const observer = new ResizeObserver(() => scheduleDraw());
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [scheduleDraw]);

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
          current.ra - east / Math.max(0.15, Math.cos(dec * DEG))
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
      if (hitContainsPoint(hits[index], x, y)) return hits[index];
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
        current.ra + dx / pxPerDeg / Math.max(0.15, Math.cos(dec * DEG))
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
    const canvas = canvasRef.current;
    if (canvas) {
      const rect = canvas.getBoundingClientRect();
      const fit = fitMosaicView(
        pictures,
        Math.max(1, rect.width),
        Math.max(1, rect.height)
      );
      fitPxPerDegreeRef.current = fit.pxPerDegree;
      setView({ ...fit.center, scale: 1 });
    } else {
      setView({ ...center, scale: 1 });
    }
    setHovered(null);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLCanvasElement>) {
    const fitPx = fitPxPerDegreeRef.current || 1;

    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const direction = event.key === "ArrowLeft" ? 1 : -1;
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
      <div
        className="relative h-[min(64vh,700px)] min-h-[340px] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#05050a] sm:h-[min(70vh,700px)]"
        style={{
          background:
            "radial-gradient(circle at center, #111128 0%, #080814 55%, #030308 100%)",
        }}
      >
        <canvas
          ref={glCanvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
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
          <button
            type="button"
            onClick={() => setShowCrosshair((visible) => !visible)}
            aria-pressed={showCrosshair}
            aria-label={showCrosshair ? dictionary.hideCrosshair : dictionary.showCrosshair}
            title={showCrosshair ? dictionary.hideCrosshair : dictionary.showCrosshair}
            className={`pointer-events-auto inline-flex h-10 w-10 items-center justify-center rounded-full border backdrop-blur transition sm:h-9 sm:w-9 ${
              showCrosshair
                ? "border-indigo-300/30 bg-indigo-500/15 text-indigo-100 hover:bg-indigo-500/25"
                : "border-white/10 bg-black/55 text-white/55 hover:bg-white/10 hover:text-white"
            }`}
          >
            <Crosshair className="h-4 w-4" aria-hidden="true" />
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
