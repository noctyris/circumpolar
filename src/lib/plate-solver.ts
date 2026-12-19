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
const PREVIEW_WIDTH = 1600;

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

/**
 * Résout l'image avec ASTAP autour des coordonnées fournies, puis retourne
 * la rotation et le miroir à stocker pour le planétarium.
 */
export async function solvePictureOrientation(
  input: SolveOrientationInput
): Promise<PlateSolution | null> {
  const astapPath = process.env.ASTAP_PATH?.trim() || "/opt/astap/astap";
  const directory = await mkdtemp(join(tmpdir(), "circumpolar-solve-"));

  try {
    const image = await fetchPreviewPng(input.publicID);
    const size = pngSize(image);
    if (!size) throw new Error("Format de prévisualisation inattendu.");

    const imagePath = join(directory, "image.png");
    await writeFile(imagePath, image);

    const sensorField = estimateFieldOfView({
      focal_length: input.focalLength ?? undefined,
      camera: input.camera ?? "",
    });
    const field = orientFieldOfViewForAspect(sensorField, size.width / size.height);
    const raHours = (((input.ra % 360) + 360) % 360) / 15;

    const baseArgs = [
      "-f",
      imagePath,
      "-ra",
      raHours.toFixed(6),
      "-spd",
      (90 + input.dec).toFixed(6),
      "-fov",
      field.heightDeg.toFixed(5),
      "-solve",
    ];

    const attempts = [
      { extra: ["-r", "3"], timeout: FAST_TIMEOUT_MS },
      { extra: ["-r", "8", "-speed", "slow"], timeout: SLOW_TIMEOUT_MS },
    ];

    for (const [index, attempt] of attempts.entries()) {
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
