export type PlateSolution = {
  ra: number;
  dec: number;
  skyRotation: number;
  skyMirrored: boolean;
};

export type AutoOrientationCandidate = {
  target_category: string;
  ra?: number | null;
  dec?: number | null;
  sky_rotation?: number | null;
};

const COORDINATE_CATEGORIES = new Set(["Ciel profond", "Open Field"]);

function parseNumber(text: string, key: string): number | null {
  const match = text.match(new RegExp(`^${key}\\s*=\\s*([-+]?[0-9]*\\.?[0-9]+(?:[eE][-+]?[0-9]+)?)`, "m"));
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

function normalizeRotation(value: number): number {
  return ((((value + 180) % 360) + 360) % 360) - 180;
}

function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Convertit un fichier .ini ASTAP en centre, rotation et parité pour le
 * planétarium. Le signe de la matrice CD indique si l'image est en miroir.
 */
export function parseAstapSolution(ini: string): PlateSolution | null {
  if (!/^PLTSOLVD\s*=\s*T\b/im.test(ini)) return null;

  const a = parseNumber(ini, "CD1_1");
  const b = parseNumber(ini, "CD1_2");
  const c = parseNumber(ini, "CD2_1");
  const d = parseNumber(ini, "CD2_2");
  const ra = parseNumber(ini, "CRVAL1");
  const dec = parseNumber(ini, "CRVAL2");

  if (a === null || b === null || c === null || d === null || ra === null || dec === null) {
    return null;
  }

  const determinant = a * d - b * c;
  if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-18) return null;

  // A = diag(1, -1) * inv(CD) / 3600 : pixels par arcseconde.
  // Le nord correspond à la deuxième colonne de A.
  const northX = -b / determinant;
  const northY = -a / determinant;
  const northClockwise = (Math.atan2(northX, -northY) * 180) / Math.PI;
  const mirrored = determinant > 0;
  const rotation = normalizeRotation(mirrored ? northClockwise : -northClockwise);

  return {
    ra: round(((ra % 360) + 360) % 360, 6),
    dec: round(dec, 6),
    skyRotation: round(rotation, 2),
    skyMirrored: mirrored,
  };
}

export function shouldAutoSolveOrientation(input: AutoOrientationCandidate): boolean {
  if (!COORDINATE_CATEGORIES.has(input.target_category)) return false;
  if (input.sky_rotation != null) return false;

  return (
    typeof input.ra === "number" &&
    Number.isFinite(input.ra) &&
    typeof input.dec === "number" &&
    Number.isFinite(input.dec)
  );
}
