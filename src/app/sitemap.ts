import type { MetadataRoute } from "next";
import { fetchImages } from "./lib/data";
import { absoluteUrl, siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pictures = await fetchImages();

  const pictureEntries: MetadataRoute.Sitemap = pictures.map((picture) => {
    const date = picture.upload_date ? new Date(picture.upload_date) : new Date();
    const lastModified = Number.isNaN(date.getTime()) ? new Date() : date;
    return {
      url: absoluteUrl(`/image/${picture.id}`),
      lastModified,
      changeFrequency: "monthly",
      priority: 0.8,
    };
  });

  const englishPictureEntries: MetadataRoute.Sitemap = pictures.map((picture) => {
    const date = picture.upload_date ? new Date(picture.upload_date) : new Date();
    const lastModified = Number.isNaN(date.getTime()) ? new Date() : date;
    return {
      url: absoluteUrl(`/en/image/${picture.id}`),
      lastModified,
      changeFrequency: "monthly",
      priority: 0.6,
    };
  });

  return [
    {
      url: siteUrl,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: absoluteUrl("/about"),
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: absoluteUrl("/planetarium"),
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: absoluteUrl("/en"),
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: absoluteUrl("/en/about"),
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.4,
    },
    {
      url: absoluteUrl("/en/planetarium"),
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.6,
    },
    ...pictureEntries,
    ...englishPictureEntries,
  ];
}
