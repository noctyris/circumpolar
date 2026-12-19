import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import ImageViewer from "@/components/ImageViewer";
import ImageDetails from "@/components/ImageDetails";
import { Picture } from "@/types";
import { getDictionary, localePath, type Locale } from "@/lib/i18n";

export default function ImagePageClient({
  image,
  locale = "fr",
}: {
  image: Picture;
  locale?: Locale;
}) {
  const dictionary = getDictionary(locale);

  return (
    <article className="w-full pb-6">
      <div className="flex items-center py-2">
        <Link
          href={localePath(locale, "/")}
          className="inline-flex items-center gap-2 rounded-full border border-white/10 px-3.5 py-2.5 font-subtitle text-[10px] uppercase tracking-widest text-white/65 transition hover:border-white/20 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {dictionary.imagePage.back}
        </Link>
      </div>

      <div className="mt-4 grid gap-6 sm:gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0">
          <ImageViewer image={image} locale={locale} />
        </div>

        <aside className="lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto lg:pr-2">
          <ImageDetails image={image} locale={locale} />
        </aside>
      </div>
    </article>
  );
}
