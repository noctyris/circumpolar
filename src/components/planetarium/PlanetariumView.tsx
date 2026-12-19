"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { startTransition, useMemo } from "react";
import { Sparkles } from "lucide-react";
import ProtectedImage from "@/components/ProtectedImage";
import { categoryLabel, getDictionary, localePath, type Locale } from "@/lib/i18n";
import {
  countPlanetariumCategories,
  filterPlanetariumPictures,
  parsePlanetariumCategories,
  serializePlanetariumCategories,
  type PlanetariumPicture,
} from "@/lib/planetarium";
import { PICTURE_CATEGORIES } from "@/lib/picture-schema";

const chartCategories = PICTURE_CATEGORIES;

function SkyMap({
  pictures,
  locale,
}: {
  pictures: PlanetariumPicture[];
  locale: Locale;
}) {
  const dictionary = getDictionary(locale).planetarium;

  return (
    <div
      role="group"
      aria-label={dictionary.sphereAria}
      className="relative aspect-[2/1] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#06060c]"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(99,102,241,0.16),transparent_65%),radial-gradient(ellipse_at_top,rgba(34,211,238,0.08),transparent_55%)]"
      />

      <div aria-hidden="true" className="absolute inset-0">
        {Array.from({ length: 12 }, (_, index) => (
          <div
            key={`ra-${index}`}
            className="absolute inset-y-0 w-px bg-white/[0.07]"
            style={{ left: `${(index / 12) * 100}%` }}
          >
            <span className="absolute bottom-2 left-1 font-mono text-[9px] text-white/35">
              {index * 2}h
            </span>
          </div>
        ))}
        {[-60, -30, 0, 30, 60].map((dec) => (
          <div
            key={`dec-${dec}`}
            className="absolute inset-x-0 h-px bg-white/[0.07]"
            style={{ top: `${((90 - dec) / 180) * 100}%` }}
          >
            <span className="absolute right-2 top-0.5 font-mono text-[9px] text-white/35">
              {dec > 0 ? `+${dec}°` : `${dec}°`}
            </span>
          </div>
        ))}
      </div>

      {pictures.map((picture) => {
        const left = (picture.ra / 360) * 100;
        const top = ((90 - picture.dec) / 180) * 100;
        const label = picture.title || picture.target;

        return (
          <Link
            key={picture.id}
            href={localePath(locale, `/image/${picture.id}`)}
            scroll={false}
            aria-label={`${label} — ${categoryLabel(picture.target_category, locale)}`}
            title={`${label} · ${categoryLabel(picture.target_category, locale)}`}
            className="group absolute z-10 aspect-square w-[clamp(2.25rem,5vw,4rem)] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full border border-indigo-300/40 bg-black/60 shadow-[0_0_24px_-4px_rgba(99,102,241,0.9)] transition hover:z-20 hover:scale-110 hover:border-cyan-200/70 focus-visible:z-20 focus-visible:scale-110"
            style={{ left: `${left}%`, top: `${top}%` }}
          >
            <ProtectedImage
              src={picture.publicid}
              alt=""
              width="220"
              height="220"
              classname="h-full w-full object-cover transition duration-300 group-hover:opacity-100"
            />
          </Link>
        );
      })}
    </div>
  );
}

export default function PlanetariumView({
  pictures,
  locale,
}: {
  pictures: PlanetariumPicture[];
  locale: Locale;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const dictionary = getDictionary(locale).planetarium;

  const rawCategories = searchParams.get("categories");
  const categories = parsePlanetariumCategories(
    rawCategories === null ? undefined : rawCategories
 );
  const visible = useMemo(
    () => filterPlanetariumPictures(pictures, categories),
    [pictures, categories]
  );
  const counts = useMemo(() => countPlanetariumCategories(pictures), [pictures]);
  const availableCategories = chartCategories.filter((category) => (counts[category] ?? 0) > 0);

  function toggleCategory(category: string) {
    const next = categories.includes(category)
      ? categories.filter((item) => item !== category)
      : [...categories, category];
    const serialized = serializePlanetariumCategories(next);
    const params = new URLSearchParams(searchParams.toString());

    if (serialized === null) {
      params.delete("categories");
    } else {
      params.set("categories", serialized);
    }

    const query = params.toString();
    startTransition(() => {
      router.replace(`${pathname}${query ? `?${query}` : ""}`, { scroll: false });
    });
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.25em] text-indigo-200/60">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          {dictionary.categoriesLabel}
        </p>
        <div className="flex flex-wrap gap-2" role="group" aria-label={dictionary.categoriesLabel}>
          {availableCategories.map((category) => {
            const active = categories.includes(category);
            return (
              <button
                key={category}
                type="button"
                aria-pressed={active}
                onClick={() => toggleCategory(category)}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 font-subtitle text-[10px] uppercase tracking-widest transition ${
                  active
                    ? "border-indigo-300/50 bg-indigo-500/20 text-indigo-50 shadow-[inset_0_0_0_1px_rgba(129,140,248,0.2)]"
                    : "border-white/10 bg-white/[0.03] text-white/60 hover:border-white/20 hover:text-white"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full transition ${
                    active
                      ? "bg-gradient-to-r from-indigo-300 to-cyan-200"
                      : "bg-white/20"
                  }`}
                />
                {categoryLabel(category, locale)}
                <span className="font-mono text-[9px] text-white/45">{counts[category] ?? 0}</span>
              </button>
            );
          })}
        </div>
      </div>

      <p className="font-mono text-[10px] uppercase tracking-widest text-white/50" role="status">
        {visible.length}{" "}
        {visible.length === 1 ? dictionary.placedOne : dictionary.placedMany}
      </p>

      {categories.length === 0 ? (
        <p className="rounded-xl border border-white/10 bg-white/[0.03] p-8 text-center font-body text-sm text-white/55">
          {dictionary.selectCategory}
        </p>
      ) : visible.length === 0 ? (
        <div className="space-y-1 rounded-xl border border-white/10 bg-white/[0.03] p-8 text-center">
          <p className="font-body text-sm text-white/55">{dictionary.emptySelection}</p>
          <p className="font-body text-xs text-white/40">{dictionary.emptyHint}</p>
        </div>
      ) : (
        <>
          <SkyMap pictures={visible} locale={locale} />

          <section className="space-y-3" aria-label={dictionary.objectList}>
            <h2 className="border-b border-white/10 pb-2 font-subtitle text-xs uppercase tracking-[0.25em] text-white/60">
              {dictionary.objectList}
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {visible.map((picture) => (
                <li key={picture.id}>
                  <Link
                    href={localePath(locale, `/image/${picture.id}`)}
                    scroll={false}
                    className="group flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 transition hover:border-indigo-300/30 hover:bg-indigo-500/[0.06]"
                  >
                    <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full border border-white/10">
                      <ProtectedImage
                        src={picture.publicid}
                        alt=""
                        width="140"
                        height="140"
                        classname="h-full w-full object-cover"
                      />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-subtitle text-[11px] uppercase tracking-widest text-white/80">
                        {picture.title || picture.target}
                      </span>
                      <span className="mt-0.5 block truncate font-mono text-[10px] text-white/45">
                        {picture.title ? `${picture.target} · ` : ""}
                        {categoryLabel(picture.target_category, locale)}
                      </span>
                    </span>
                    {picture.ra != null && picture.dec != null && (
                      <span className="hidden shrink-0 font-mono text-[9px] text-white/35 sm:block">
                        {Math.round(picture.ra)}° / {Math.round(picture.dec)}°
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
