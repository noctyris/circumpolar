import type { Picture } from "@/types";

export type PictureListField = "accessories" | "processing_software";
export type PictureListValue = string | string[] | null;

/**
 * Les anciennes colonnes stockaient des listes séparées par des virgules.
 * On accepte les deux formats pendant la migration.
 */
export function normalizeList(value: unknown): string[] | undefined {
  const items = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(",")
      : [];

  const normalized = items.map((item) => String(item).trim()).filter(Boolean);
  const unique = Array.from(new Set(normalized));

  return unique.length > 0 ? unique : undefined;
}

function toTrimmedText(value: unknown): unknown {
  return typeof value === "string" ? value.trim() : value;
}

function toNumber(value: unknown): number | undefined {
  if (value === null || value === undefined || value === "") return undefined;

  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function normalizePictureLists(row: Record<string, unknown>): Picture {
  return {
    ...row,
    title: typeof row.title === "string" ? row.title.trim() || null : row.title,
    target: toTrimmedText(row.target),
    accessories: normalizeList(row.accessories),
    processing_software: normalizeList(row.processing_software),
    // PostgreSQL renvoie les colonnes numeric sous forme de chaînes.
    focal_length: toNumber(row.focal_length),
    f_number: toNumber(row.f_number),
    ra: toNumber(row.ra),
    dec: toNumber(row.dec),
    sky_rotation: toNumber(row.sky_rotation),
    sky_mirrored: Boolean(row.sky_mirrored),
    bortle_class: toNumber(row.bortle_class),
  } as unknown as Picture;
}
