import type { Picture } from "@/types";
import { PICTURE_CATEGORIES } from "@/lib/picture-schema";

export type PlanetariumPicture = Picture & { ra: number; dec: number };

export const DEFAULT_PLANETARIUM_CATEGORIES = ["Ciel profond"];

export function hasSkyCoordinates(picture: Picture): picture is PlanetariumPicture {
  return (
    typeof picture.ra === "number" &&
    Number.isFinite(picture.ra) &&
    typeof picture.dec === "number" &&
    Number.isFinite(picture.dec) &&
    picture.dec >= -90 &&
    picture.dec <= 90
  );
}

export function normalizeRa(ra: number): number {
  return ((ra % 360) + 360) % 360;
}

export function parsePlanetariumCategories(raw?: string | null): string[] {
  if (raw === undefined || raw === null) return [...DEFAULT_PLANETARIUM_CATEGORIES];
  if (raw === "all") return [...PICTURE_CATEGORIES];

  const valid = new Set<string>(PICTURE_CATEGORIES);
  const selected = Array.from(
    new Set(
      raw
        .split(",")
        .map((value) => value.trim())
        .filter((value) => valid.has(value))
    )
  );

  if (selected.length === 0 && raw.trim() !== "") {
    return [...DEFAULT_PLANETARIUM_CATEGORIES];
  }

  return selected;
}

export function serializePlanetariumCategories(selected: string[]): string | null {
  const valid = new Set<string>(PICTURE_CATEGORIES);
  const ordered = PICTURE_CATEGORIES.filter((category) => selected.includes(category));

  if (ordered.length === 0) return "";
  if (ordered.length === PICTURE_CATEGORIES.length) return "all";

  if (
    ordered.length === DEFAULT_PLANETARIUM_CATEGORIES.length &&
    ordered.every((category) => DEFAULT_PLANETARIUM_CATEGORIES.includes(category))
  ) {
    return null;
  }

  return ordered.filter((category) => valid.has(category)).join(",");
}

export function filterPlanetariumPictures(
  pictures: Picture[],
  categories: string[]
): PlanetariumPicture[] {
  if (categories.length === 0) return [];
  const allowed = new Set(categories);

  return pictures.filter(
    (picture): picture is PlanetariumPicture =>
      hasSkyCoordinates(picture) && allowed.has(picture.target_category)
  );
}

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function filterPlanetariumBySearch(
  pictures: PlanetariumPicture[],
  query: string,
  getCategoryLabel: (category: string) => string = (category) => category
): PlanetariumPicture[] {
  const needle = normalizeSearchText(query);
  if (!needle) return pictures;

  return pictures.filter((picture) =>
    [
      picture.title ?? "",
      picture.target,
      getCategoryLabel(picture.target_category),
    ].some((value) => normalizeSearchText(value).includes(needle))
  );
}

export function countPlanetariumCategories(
  pictures: Pick<Picture, "target_category">[]
): Record<string, number> {
  const counts: Record<string, number> = {};

  for (const picture of pictures) {
    counts[picture.target_category] = (counts[picture.target_category] ?? 0) + 1;
  }

  return counts;
}
