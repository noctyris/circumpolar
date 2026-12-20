"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { startTransition, useMemo, useState } from "react";
import { Search, Sparkles } from "lucide-react";
import ProtectedImage from "@/components/ProtectedImage";
import SkyMosaic from "@/components/planetarium/SkyMosaic";
import { categoryLabel, getDictionary, localePath, type Locale } from "@/lib/i18n";
import {
  countPlanetariumCategories,
  filterPlanetariumBySearch,
  filterPlanetariumPictures,
  parsePlanetariumCategories,
  serializePlanetariumCategories,
  type PlanetariumPicture,
} from "@/lib/planetarium";
import { dedupePlanetariumPictures } from "@/lib/sky-mosaic";
import { PICTURE_CATEGORIES } from "@/lib/picture-schema";

const chartCategories = PICTURE_CATEGORIES;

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
  const [query, setQuery] = useState("");

  const rawCategories = searchParams.get("categories");
  const categories = parsePlanetariumCategories(
    rawCategories === null ? undefined : rawCategories
 );
  const visible = useMemo(
    () => filterPlanetariumPictures(pictures, categories),
    [pictures, categories]
  );
  const searched = useMemo(
    () =>
      filterPlanetariumBySearch(visible, query, (category) =>
        categoryLabel(category, locale)
      ),
    [visible, query, locale]
  );
  const displayed = useMemo(() => dedupePlanetariumPictures(searched), [searched]);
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
        <div className="flex flex-wrap items-center gap-2">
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

          <label className="relative ml-auto flex w-full items-center sm:w-48">
            <Search
              className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-indigo-200/55"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={dictionary.searchPlaceholder}
              aria-label={dictionary.searchLabel}
              className="w-full rounded-full border border-white/10 bg-white/[0.03] py-2 pl-8 pr-3 font-body text-sm text-white/80 outline-none transition placeholder:text-white/35 hover:border-white/20 focus:border-indigo-400/50 focus:bg-indigo-500/[0.06]"
            />
          </label>
        </div>
      </div>

      <p className="font-mono text-[10px] uppercase tracking-widest text-white/50" role="status">
        {displayed.length}{" "}
        {displayed.length === 1 ? dictionary.placedOne : dictionary.placedMany}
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
      ) : displayed.length === 0 ? (
        <p className="rounded-xl border border-white/10 bg-white/[0.03] p-8 text-center font-body text-sm text-white/55">
          {dictionary.noSearchResults}
        </p>
      ) : (
        <>
          <SkyMosaic
            key={displayed.map((picture) => picture.id).join("-")}
            pictures={displayed}
            locale={locale}
          />

          <section className="space-y-3" aria-label={dictionary.objectList}>
            <h2 className="border-b border-white/10 pb-2 font-subtitle text-xs uppercase tracking-[0.25em] text-white/60">
              {dictionary.objectList}
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {displayed.map((picture) => (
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
