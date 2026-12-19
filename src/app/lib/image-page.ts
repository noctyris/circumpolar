import type { Metadata } from "next";
import { getCldImageUrl } from "next-cloudinary";
import { fetchSingleImage } from "@/app/lib/data";
import { localePath, type Locale } from "@/lib/i18n";

export function parseImageId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function fetchImageForPage(id: number) {
  const [image] = await fetchSingleImage(id);
  return image ?? null;
}

export async function buildImageMetadata(id: number | null, locale: Locale): Promise<Metadata> {
  if (id === null) return {};

  const image = await fetchImageForPage(id);
  if (!image) return {};

  const title = image.title || image.target;
  const description = [image.target, image.optics, image.camera]
    .filter(Boolean)
    .join(" — ");

  const imageUrl = getCldImageUrl({
    width: 1200,
    height: 630,
    src: image.publicid,
    quality: "auto",
    format: "jpg",
    transformations: [],
    crop: "fill",
  });

  const canonical = localePath(locale, `/image/${id}`);

  return {
    title,
    description,
    alternates: {
      canonical,
      languages: { "fr-FR": `/image/${id}`, en: `/en/image/${id}` },
    },
    openGraph: {
      type: "article",
      locale: locale === "fr" ? "fr_FR" : "en_US",
      url: canonical,
      title,
      description,
      images: [{ url: imageUrl, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [imageUrl],
    },
  };
}
