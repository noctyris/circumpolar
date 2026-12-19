import { getDictionary, type Locale } from "@/lib/i18n";

export const siteName = "Circumpolar";

export const siteUrl = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://circumpolar.dpdns.org"
).replace(/\/+$/, "");

export const siteDescription = getDictionary("fr").siteDescription;

export function siteDescriptionFor(locale: Locale): string {
  return getDictionary(locale).siteDescription;
}

export function absoluteUrl(pathname = "/"): string {
  return `${siteUrl}${pathname.startsWith("/") ? pathname : `/${pathname}`}`;
}
