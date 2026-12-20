import type { Picture } from "@/types";
import { normalizeRa, type PlanetariumPicture } from "@/lib/planetarium";

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;
const MIN_PROJECTION_DENOMINATOR = 0.08;

export type Vec3 = [number, number, number];

export type SkyView = { ra: number; dec: number };

export type SkyProjection = {
  x: number;
  y: number;
  z: number;
  visible: boolean;
};

export type SkyBasis = {
  forward: Vec3;
  east: Vec3;
  north: Vec3;
};

export type FieldOfView = {
  widthDeg: number;
  heightDeg: number;
};

export type MosaicFit = {
  center: SkyView;
  pxPerDegree: number;
};

const SENSOR_SIZES: Array<{ pattern: RegExp; widthMm: number; heightMm: number }> = [
  { pattern: /asi\s*120/i, widthMm: 4.8, heightMm: 3.6 },
  { pattern: /asi\s*224/i, widthMm: 4.8, heightMm: 3.6 },
  { pattern: /asi\s*183/i, widthMm: 13.2, heightMm: 8.8 },
  { pattern: /asi\s*294/i, widthMm: 19.1, heightMm: 13.0 },
  { pattern: /asi\s*533/i, widthMm: 11.1, heightMm: 11.1 },
  { pattern: /asi\s*585/i, widthMm: 11.2, heightMm: 6.3 },
  { pattern: /asi\s*2600/i, widthMm: 23.5, heightMm: 15.7 },
  { pattern: /isocell\s*hp3/i, widthMm: 9.14, heightMm: 6.86 },
];

const DEFAULT_SENSOR = { widthMm: 4.8, heightMm: 3.6 };
const PHONE_SENSOR = { widthMm: 9.14, heightMm: 6.86 };
const PHONE_PATTERN = /(isocell|samsung|xiaomi|iphone|pixel|phone)/i;
const FALLBACK_FOV: FieldOfView = { widthDeg: 1, heightDeg: 0.75 };

export function sensorSizeForCamera(camera?: string | null): { widthMm: number; heightMm: number } {
  if (!camera) return DEFAULT_SENSOR;
  const known = SENSOR_SIZES.find((sensor) => sensor.pattern.test(camera));
  if (known) return { widthMm: known.widthMm, heightMm: known.heightMm };
  return PHONE_PATTERN.test(camera) ? PHONE_SENSOR : DEFAULT_SENSOR;
}

export function estimateFieldOfView(
  picture: Pick<Picture, "focal_length" | "camera">
): FieldOfView {
  const focal = picture.focal_length;
  if (typeof focal !== "number" || !Number.isFinite(focal) || focal <= 0) {
    return FALLBACK_FOV;
  }

  const sensor = sensorSizeForCamera(picture.camera);
  const toDegrees = (sizeMm: number) => (2 * Math.atan(sizeMm / (2 * focal))) / DEG;

  return {
    widthDeg: toDegrees(sensor.widthMm),
    heightDeg: toDegrees(sensor.heightMm),
  };
}

/**
 * Tourne le champ capteur si la photo est en portrait, puis adapte la hauteur
 * à l'image réelle pour ne jamais la déformer.
 */
export function orientFieldOfViewForAspect(fov: FieldOfView, aspect?: number): FieldOfView {
  if (!aspect || !Number.isFinite(aspect) || aspect <= 0) return fov;

  const widthDeg = aspect >= 1 ? fov.widthDeg : fov.heightDeg;
  return { widthDeg, heightDeg: widthDeg / aspect };
}

export function skyVector(raDeg: number, decDeg: number): Vec3 {
  const ra = normalizeRa(raDeg) * DEG;
  const dec = decDeg * DEG;
  const cosDec = Math.cos(dec);
  return [cosDec * Math.cos(ra), cosDec * Math.sin(ra), Math.sin(dec)];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function skyBasis(view: SkyView): SkyBasis {
  const ra = normalizeRa(view.ra) * DEG;
  const dec = Math.max(-89.5, Math.min(89.5, view.dec)) * DEG;
  const cosRa = Math.cos(ra);
  const sinRa = Math.sin(ra);
  const cosDec = Math.cos(dec);
  const sinDec = Math.sin(dec);

  return {
    forward: [cosDec * cosRa, cosDec * sinRa, sinDec],
    east: [-sinRa, cosRa, 0],
    north: [-sinDec * cosRa, -sinDec * sinRa, cosDec],
  };
}

export function meanSkyCenter(
  pictures: Array<Pick<PlanetariumPicture, "ra" | "dec">>
): SkyView {
  if (pictures.length === 0) return { ra: 0, dec: 0 };

  const sum: Vec3 = [0, 0, 0];
  for (const picture of pictures) {
    const vector = skyVector(picture.ra, picture.dec);
    sum[0] += vector[0];
    sum[1] += vector[1];
    sum[2] += vector[2];
  }

  const length = Math.hypot(sum[0], sum[1], sum[2]);
  if (length < 1e-6) return { ra: 0, dec: 0 };

  const x = sum[0] / length;
  const y = sum[1] / length;
  const z = Math.max(-1, Math.min(1, sum[2] / length));

  return {
    ra: normalizeRa(Math.atan2(y, x) * RAD),
    dec: Math.asin(z) * RAD,
  };
}

/**
 * Projection stéréographique d'un vecteur céleste déjà calculé, avec une base
 * de vue partagée : évite de refaire la trigonométrie pour chaque étoile.
 */
export function projectSkyVector(vector: Vec3, basis: SkyBasis): SkyProjection {
  // Carte du ciel standard vue de l'intérieur : nord en haut, est à gauche.
  const x = -dot(vector, basis.east);
  const y = dot(vector, basis.north);
  const z = dot(vector, basis.forward);
  const denominator = 1 + z;

  if (denominator < MIN_PROJECTION_DENOMINATOR) {
    return { x: 0, y: 0, z, visible: false };
  }

  return {
    x: (2 * x) / denominator,
    y: (2 * y) / denominator,
    z,
    visible: true,
  };
}

/**
 * Projection stéréographique centrée sur `view` : elle conserve les angles
 * localement (pas de cisaillement) et affiche presque toute la sphère.
 * x vers l'ouest (est à gauche), y vers le nord, en radians pour les petits écarts.
 */
export function projectSkyPoint(
  raDeg: number,
  decDeg: number,
  view: SkyView
): SkyProjection {
  return projectSkyVector(skyVector(raDeg, decDeg), skyBasis(view));
}

export function projectionLocalScale(z: number): number {
  if (1 + z <= MIN_PROJECTION_DENOMINATOR) return 0;
  return 2 / (1 + z);
}

export type SkyImageProjectionOptions = {
  ra: number;
  dec: number;
  widthDeg: number;
  heightDeg: number;
  rotationDeg?: number | null;
  mirrored?: boolean | null;
};

export type SkyImageFrame = {
  center: Vec3;
  east: Vec3;
  north: Vec3;
  rightEast: number;
  rightNorth: number;
  upEast: number;
  upNorth: number;
  tanHalfWidth: number;
  tanHalfHeight: number;
};

/** Repère tangent de l'image sur la sphère céleste. */
export function skyImageFrame(image: SkyImageProjectionOptions): SkyImageFrame {
  const centerBasis = skyBasis({ ra: image.ra, dec: image.dec });
  const rotation = (image.rotationDeg ?? 0) * DEG;
  const cosRotation = Math.cos(rotation);
  const sinRotation = Math.sin(rotation);
  const mirrored = Boolean(image.mirrored);

  return {
    center: centerBasis.forward,
    east: centerBasis.east,
    north: centerBasis.north,
    rightEast: mirrored ? cosRotation : -cosRotation,
    rightNorth: mirrored ? sinRotation : -sinRotation,
    upEast: -sinRotation,
    upNorth: cosRotation,
    tanHalfWidth: Math.tan(
      Math.min(179, Math.max(0.0001, image.widthDeg)) * DEG * 0.5
    ),
    tanHalfHeight: Math.tan(
      Math.min(179, Math.max(0.0001, image.heightDeg)) * DEG * 0.5
    ),
  };
}

/**
 * Projette une image rectiligne sur la sphère céleste, puis dans la projection
 * stéréographique de la vue. `u` et `v` vont de -1 à 1 (gauche/droite,
 * haut/bas). Chaque point de l'image est projeté indépendamment pour suivre
 * la courbure du ciel et rester à la même échelle que les étoiles à tout zoom.
 */
export function createSkyImageProjector(
  image: SkyImageProjectionOptions,
  viewBasis: SkyBasis
): (u: number, v: number) => SkyProjection {
  const frame = skyImageFrame(image);
  const rightWorld: Vec3 = [
    frame.rightEast * frame.east[0] + frame.rightNorth * frame.north[0],
    frame.rightEast * frame.east[1] + frame.rightNorth * frame.north[1],
    frame.rightEast * frame.east[2] + frame.rightNorth * frame.north[2],
  ];
  const upWorld: Vec3 = [
    frame.upEast * frame.east[0] + frame.upNorth * frame.north[0],
    frame.upEast * frame.east[1] + frame.upNorth * frame.north[1],
    frame.upEast * frame.east[2] + frame.upNorth * frame.north[2],
  ];

  return (u: number, v: number) => {
    const alongRight = u * frame.tanHalfWidth;
    const alongUp = -v * frame.tanHalfHeight;
    const x = frame.center[0] + alongRight * rightWorld[0] + alongUp * upWorld[0];
    const y = frame.center[1] + alongRight * rightWorld[1] + alongUp * upWorld[1];
    const z = frame.center[2] + alongRight * rightWorld[2] + alongUp * upWorld[2];
    const length = Math.hypot(x, y, z) || 1;
    return projectSkyVector([x / length, y / length, z / length], viewBasis);
  };
}

/** Point du ciel décalé de `eastRad` / `northRad` radians depuis (ra, dec). */
export function skyTangentOffset(
  raDeg: number,
  decDeg: number,
  eastRad: number,
  northRad: number
): SkyView {
  const vector = skyVector(raDeg, decDeg);
  const basis = skyBasis({ ra: raDeg, dec: decDeg });
  const tanEast = Math.tan(eastRad);
  const tanNorth = Math.tan(northRad);
  const shifted: Vec3 = [
    vector[0] + tanEast * basis.east[0] + tanNorth * basis.north[0],
    vector[1] + tanEast * basis.east[1] + tanNorth * basis.north[1],
    vector[2] + tanEast * basis.east[2] + tanNorth * basis.north[2],
  ];
  const length = Math.hypot(shifted[0], shifted[1], shifted[2]) || 1;

  return {
    ra: normalizeRa(
      Math.atan2(shifted[1] / length, shifted[0] / length) * RAD
    ),
    dec: Math.asin(Math.max(-1, Math.min(1, shifted[2] / length))) * RAD,
  };
}

/** Centre et échelle de départ pour faire tenir toutes les images à l'écran. */
export function fitMosaicView(
  pictures: PlanetariumPicture[],
  width: number,
  height: number
): MosaicFit {
  const center = meanSkyCenter(pictures);
  let extent = 0;

  for (const picture of pictures) {
    const projection = projectSkyPoint(picture.ra, picture.dec, center);
    if (!projection.visible) continue;

    const fov = estimateFieldOfView(picture);
    const halfDiagonal = 0.5 * Math.hypot(fov.widthDeg, fov.heightDeg);
    const localExtent =
      Math.hypot(projection.x, projection.y) * RAD +
      halfDiagonal * projectionLocalScale(projection.z);
    extent = Math.max(extent, localExtent);
  }

  const radius = Math.max(80, Math.min(width, height) * 0.42);
  return {
    center,
    pxPerDegree: extent > 0.001 ? radius / extent : 1,
  };
}
