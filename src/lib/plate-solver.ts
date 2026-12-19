import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { v2 as cloudinary } from "cloudinary";
import type { NormalizedPictureInput } from "@/lib/picture-schema";
import {
  parseAstapSolution,
  shouldAutoSolveOrientation,
  type PlateSolution,
} from "@/lib/plate-solution";
import { estimateFieldOfView, orientFieldOfViewForAspect } from "@/lib/sky-mosaic";

const execFileAsync = promisify(execFile);

const FAST_TIMEOUT_MS = 15_000;
const SLOW_TIMEOUT_MS = 25_000;
const REMOTE_TIMEOUT_MS = 50_000;
const PREVIEW_WIDTH = 1600;

const SOLVE_ATTEMPTS = [
  { extra: ["-r", "3"], timeout: FAST_TIMEOUT_MS },
  { extra: ["-r", "8", "-speed", "slow"], timeout: SLOW_TIMEOUT_MS },
];

type SolveParameters = {
  raHours: number;
  spd: number;
  fovDeg: number;
};

export type SolveOrientationInput = {
  publicID: string;
  focalLength?: number | null;
  camera?: string | null;
  ra: number;
  dec: number;
};

function pngSize(buffer: Buffer): { width: number; height: number } | null {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (buffer.length < 24 || !signature.every((byte, index) => buffer[index] === byte)) {
    return null;
  }

  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  if (width <= 0 || height <= 0) return null;

  return { width, height };
}

async function fetchPreviewPng(publicID: string): Promise<Buffer> {
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  if (!cloudName) throw new Error("Nom Cloudinary manquant.");

  const url = cloudinary.url(publicID, {
    cloud_name: cloudName,
    resource_type: "image",
    type: "upload",
    secure: true,
    width: PREVIEW_WIDTH,
    crop: "limit",
    fetch_format: "png",
  });

  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) {
    throw new Error(`Téléchargement de l'image impossible (${response.status}).`);
  }

  return Buffer.from(await response.arrayBuffer());
}

async function solveRemoteOrientation(
  baseUrl: string,
  image: Buffer,
  params: SolveParameters
): Promise<PlateSolution | null> {
  const secret = process.env.PLATE_SOLVER_SECRET?.trim();
  if (!secret) {
    throw new Error("PLATE_SOLVER_SECRET manquant pour le solveur distant.");
  }

  const query = new URLSearchParams({
    ra: params.raHours.toFixed(6),
    spd: params.spd.toFixed(6),
    fov: params.fovDeg.toFixed(5),
  });
  const endpoint = `${baseUrl.replace(/\/+$/, "")}/solve?${query.toString()}`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "image/png",
    },
    body: new Uint8Array(image),
    signal: AbortSignal.timeout(REMOTE_TIMEOUT_MS),
  });

  if (response.status === 422) return null;
  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 200);
    throw new Error(
      `Solveur distant en erreur (${response.status})${detail ? ` : ${detail}` : ""}.`
    );
  }

  return parseAstapSolution(await response.text());
}

async function solveLocalOrientation(
  image: Buffer,
  params: SolveParameters
): Promise<PlateSolution | null> {
  const astapPath = process.env.ASTAP_PATH?.trim() || "/opt/astap/astap";
  const directory = await mkdtemp(join(tmpdir(), "circumpolar-solve-"));

  try {
    const imagePath = join(directory, "image.png");
    await writeFile(imagePath, image);

    const baseArgs = [
      "-f",
      imagePath,
      "-ra",
      params.raHours.toFixed(6),
      "-spd",
      params.spd.toFixed(6),
      "-fov",
      params.fovDeg.toFixed(5),
      "-solve",
    ];

    for (const [index, attempt] of SOLVE_ATTEMPTS.entries()) {
      const outputPrefix = join(directory, `solution-${index}`);
      try {
        await execFileAsync(astapPath, [...baseArgs, ...attempt.extra, "-o", outputPrefix], {
          timeout: attempt.timeout,
          maxBuffer: 1024 * 1024,
        });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") {
          throw new Error(`ASTAP introuvable (${astapPath}).`);
        }
        // ASTAP renvoie un code non nul quand il ne trouve pas de solution ;
        // le fichier .ini reste la source de vérité.
      }

      let ini: string;
      try {
        ini = await readFile(`${outputPrefix}.ini`, "utf8");
      } catch {
        continue;
      }

      const solution = parseAstapSolution(ini);
      if (solution) return solution;
    }

    return null;
  } finally {
    await rm(directory, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * Résout l'image avec ASTAP autour des coordonnées fournies, puis retourne
 * la rotation et le miroir à stocker pour le planétarium. Si
 * PLATE_SOLVER_URL est défini, la résolution passe par le micro-service
 * distant ; sinon ASTAP est lancé localement.
 */
export async function solvePictureOrientation(
  input: SolveOrientationInput
): Promise<PlateSolution | null> {
  const image = await fetchPreviewPng(input.publicID);
  const size = pngSize(image);
  if (!size) throw new Error("Format de prévisualisation inattendu.");

  const sensorField = estimateFieldOfView({
    focal_length: input.focalLength ?? undefined,
    camera: input.camera ?? "",
  });
  const field = orientFieldOfViewForAspect(sensorField, size.width / size.height);
  const params: SolveParameters = {
    raHours: (((input.ra % 360) + 360) % 360) / 15,
    spd: 90 + input.dec,
    fovDeg: field.heightDeg,
  };

  const remoteUrl = process.env.PLATE_SOLVER_URL?.trim();
  if (remoteUrl) {
    return solveRemoteOrientation(remoteUrl, image, params);
  }

  return solveLocalOrientation(image, params);
}

export async function applyAutoOrientation(
  data: NormalizedPictureInput
): Promise<NormalizedPictureInput> {
  if (!shouldAutoSolveOrientation(data) || data.ra == null || data.dec == null) {
    return data;
  }

  const solution = await solvePictureOrientation({
    publicID: data.publicID,
    focalLength: data.focal_length,
    camera: data.camera,
    ra: data.ra,
    dec: data.dec,
  });

  if (!solution) return data;

  return {
    ...data,
    sky_rotation: solution.skyRotation,
    sky_mirrored: solution.skyMirrored,
  };
}
