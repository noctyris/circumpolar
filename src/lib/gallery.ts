import type { Picture } from "@/types";
import { getDictionary, type Locale } from "@/lib/i18n";

const SORT_VALUES = [
  "capture_date",
  "upload_date",
  "title",
  "target",
  "target_category",
  "focal_length",
  "f_number",
  "bortle_class",
  "id",
] as const;

export type PictureSort = (typeof SORT_VALUES)[number];
export const DEFAULT_SORT: PictureSort = "capture_date";

const GROUP_VALUES = [
  "none",
  "target_category",
  "optics",
  "camera",
  "location",
  "bortle_class",
  "target",
] as const;

export type PictureGroup = (typeof GROUP_VALUES)[number];

export type SortOption = { value: PictureSort; label: string };
export type GroupOption = { value: PictureGroup; label: string };

export function getSortOptions(locale: Locale): SortOption[] {
  const labels = getDictionary(locale).sortLabels;
  return SORT_VALUES.map((value) => ({ value, label: labels[value] }));
}

export function getGroupOptions(locale: Locale): GroupOption[] {
  const labels = getDictionary(locale).groupLabels;
  return GROUP_VALUES.map((value) => ({ value, label: labels[value] }));
}

export type SortOrder = "asc" | "desc";

export function parseSort(value?: string): PictureSort {
  return SORT_VALUES.some((option) => option === value) ? (value as PictureSort) : DEFAULT_SORT;
}

export function parseGroup(value?: string): PictureGroup {
  return GROUP_VALUES.some((option) => option === value) ? (value as PictureGroup) : "none";
}

export function parseOrder(value?: string): SortOrder {
  return value === "asc" ? "asc" : "desc";
}

export type PictureGroupResult = {
  key: string;
  label: string | null;
  images: Picture[];
};

function groupValue(image: Picture, group: Exclude<PictureGroup, "none">, locale: Locale): string {
  const value = image[group];

  if (value === undefined || value === null || value === "") {
    return getDictionary(locale).unspecified;
  }

  if (group === "bortle_class") {
    return `Bortle ${value}`;
  }

  return String(value);
}

export function groupPictures(
  images: Picture[],
  group: PictureGroup,
  locale: Locale = "fr"
): PictureGroupResult[] {
  if (group === "none") {
    return [{ key: "all", label: null, images }];
  }

  const groups = new Map<string, Picture[]>();

  for (const image of images) {
    const value = groupValue(image, group, locale);
    const bucket = groups.get(value);

    if (bucket) {
      bucket.push(image);
    } else {
      groups.set(value, [image]);
    }
  }

  return Array.from(groups.entries())
    .sort(([a], [b]) => a.localeCompare(b, locale))
    .map(([label, groupImages]) => ({
      key: `${group}-${label}`,
      label,
      images: groupImages,
    }));
}
