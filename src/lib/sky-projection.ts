import { normalizeRa } from "@/lib/planetarium";

const DEG = Math.PI / 180;

export type SkyCoordinates = { ra: number; dec: number };

export type ProjectedPoint = {
  x: number;
  y: number;
  z: number;
};

/**
 * Projection orthographique de la sphère céleste centrée sur (view.ra, view.dec).
 * x et y sont dans [-1, 1] (x vers la droite, y vers le haut), z vaut 1 au centre
 * de la vue et devient négatif sur l'hémisphère caché.
 */
export function projectSky(raDeg: number, decDeg: number, view: SkyCoordinates): ProjectedPoint {
  const ra = normalizeRa(raDeg) * DEG;
  const dec = decDeg * DEG;
  const centerRa = normalizeRa(view.ra) * DEG;
  const centerDec = Math.max(-89.5, Math.min(89.5, view.dec)) * DEG;

  const cosDec = Math.cos(dec);
  const sinDec = Math.sin(dec);
  const vx = cosDec * Math.cos(ra);
  const vy = cosDec * Math.sin(ra);
  const vz = sinDec;

  const cRa = Math.cos(centerRa);
  const sRa = Math.sin(centerRa);
  const cDec = Math.cos(centerDec);
  const sDec = Math.sin(centerDec);

  // Axe vers le centre de la vue.
  const fx = cDec * cRa;
  const fy = cDec * sRa;
  const fz = sDec;
  // Est local (ascension droite croissante) vers la droite de l'écran.
  const ex = -sRa;
  const ey = cRa;
  // Nord local (déclinaison croissante) vers le haut de l'écran.
  const ux = -sDec * cRa;
  const uy = -sDec * sRa;
  const uz = cDec;

  return {
    x: vx * ex + vy * ey,
    y: vx * ux + vy * uy + vz * uz,
    z: vx * fx + vy * fy + vz * fz,
  };
}

export function skyRadius(raDeg: number, decDeg: number, view: SkyCoordinates): number {
  const point = projectSky(raDeg, decDeg, view);
  return Math.hypot(point.x, point.y);
}

export function formatRaHours(raDeg: number): string {
  const hours = normalizeRa(raDeg) / 15;
  const wholeHours = Math.floor(hours);
  const minutes = Math.round((hours - wholeHours) * 60);
  if (minutes === 60) return `${(wholeHours + 1) % 24}h`;
  return `${wholeHours}h${String(minutes).padStart(2, "0")}`;
}

export function formatDecDegrees(decDeg: number): string {
  const rounded = Math.round(decDeg);
  return `${rounded > 0 ? "+" : rounded < 0 ? "−" : ""}${Math.abs(rounded)}°`;
}
