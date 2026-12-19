import type { Metadata } from "next";
import { Suspense } from "react";
import { fetchImages } from "@/app/lib/data";
import PlanetariumView from "@/components/planetarium/PlanetariumView";
import { getDictionary } from "@/lib/i18n";
import { hasSkyCoordinates } from "@/lib/planetarium";

export const dynamic = "force-dynamic";

const dictionary = getDictionary("en");
const pageDictionary = dictionary.planetarium;

export const metadata: Metadata = {
  title: pageDictionary.metaTitle,
  description: pageDictionary.metaDescription,
  alternates: {
    canonical: "/en/planetarium",
    languages: { "fr-FR": "/planetarium", en: "/en/planetarium" },
  },
};

export default async function EnglishPlanetariumPage() {
  const images = await fetchImages();
  const positioned = images.filter(hasSkyCoordinates);

  return (
    <div className="space-y-5">
      <div className="space-y-2 pt-1">
        <h1 className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.28em] text-indigo-200/65">
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-indigo-400 to-cyan-300 shadow-[0_0_8px_rgba(99,102,241,0.8)]"
          />
          {pageDictionary.heading}
        </h1>
        <p className="max-w-2xl font-body text-sm leading-relaxed text-white/65 sm:text-base">
          {pageDictionary.description}
        </p>
      </div>

      <Suspense
        fallback={
          <p role="status" className="font-mono text-[10px] uppercase tracking-widest text-white/50">
            {pageDictionary.loading}
          </p>
        }
      >
        <PlanetariumView pictures={positioned} locale="en" />
      </Suspense>
    </div>
  );
}
