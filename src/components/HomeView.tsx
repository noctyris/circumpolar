import { Suspense } from "react";
import { fetchImages } from "@/app/lib/data";
import Grid from "@/components/home/Grid";
import GalleryControls from "@/components/home/GalleryControls";
import { GallerySkeleton } from "@/components/Skeletons";
import { getDictionary, type Locale } from "@/lib/i18n";
import {
  groupPictures,
  parseGroup,
  parseOrder,
  parseSort,
  type PictureGroup,
  type PictureSort,
  type SortOrder,
} from "@/lib/gallery";

export type HomeSearchParams = Promise<{ sort?: string; order?: string; group?: string }>;

async function GalleryData({
  sort,
  order,
  group,
  locale,
}: {
  sort: PictureSort;
  order: SortOrder;
  group: PictureGroup;
  locale: Locale;
}) {
  const dictionary = getDictionary(locale);
  const images = await fetchImages({ sort, order });

  if (images.length === 0) {
    return (
      <p className="rounded-xl border border-white/10 bg-white/[0.03] p-8 text-center font-body text-sm text-white/50">
        {dictionary.home.empty}
      </p>
    );
  }

  return (
    <div className="space-y-10">
      {groupPictures(images, group, locale).map((section) => (
        <section key={section.key} className="space-y-4">
          {section.label && (
            <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-2">
              <h2 className="flex items-center gap-2 font-subtitle text-xs uppercase tracking-[0.25em] text-white/70">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full bg-gradient-to-br from-indigo-400 via-cyan-300 to-fuchsia-300 shadow-[0_0_10px_rgba(99,102,241,0.7)]"
                />
                {section.label}
              </h2>
              <span className="font-mono text-[10px] uppercase tracking-widest text-indigo-200/55">
                {section.images.length}{" "}
                {section.images.length > 1
                  ? dictionary.imageWord.other
                  : dictionary.imageWord.one}
              </span>
            </div>
          )}
          <Grid images={section.images} locale={locale} />
        </section>
      ))}
    </div>
  );
}

export default async function HomeView({
  locale,
  searchParams,
}: {
  locale: Locale;
  searchParams: HomeSearchParams;
}) {
  const dictionary = getDictionary(locale);
  const params = await searchParams;
  const sort = parseSort(params.sort);
  const order = parseOrder(params.order);
  const group = parseGroup(params.group);

  return (
    <div className="space-y-5">
      <div className="space-y-2 pt-1">
        <h1 className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.28em] text-indigo-200/65">
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-indigo-400 to-cyan-300 shadow-[0_0_8px_rgba(99,102,241,0.8)]"
          />
          {dictionary.home.heading}
        </h1>
        <p className="max-w-2xl font-body text-sm leading-relaxed text-white/65 sm:text-base">
          {dictionary.home.description}
        </p>
      </div>

      <GalleryControls sort={sort} order={order} group={group} locale={locale} />

      <Suspense
        key={`${sort}-${order}-${group}-${locale}`}
        fallback={<GallerySkeleton locale={locale} />}
      >
        <GalleryData sort={sort} order={order} group={group} locale={locale} />
      </Suspense>
    </div>
  );
}
