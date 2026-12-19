"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { ArrowUpRight, X } from "lucide-react";
import ImageViewer from "./ImageViewer";
import ImageDetails from "./ImageDetails";
import useBodyScrollLock from "./useBodyScrollLock";
import { Picture } from "@/types";
import { getDictionary, localePath, type Locale } from "@/lib/i18n";

export default function ImageModalClient({
  image,
  locale = "fr",
}: {
  image: Picture;
  locale?: Locale;
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const title = image.title || image.target;
  const dictionary = getDictionary(locale);

  useBodyScrollLock(true);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
  }, []);

  function onDismiss() {
    router.back();
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={(event) => {
        // Un close venu du zoom imbriqué ne doit pas faire remonter la route.
        if (event.target !== event.currentTarget) return;
        onDismiss();
      }}
      aria-label={`${title} — ${image.target_category}`}
      className="m-0 h-[100dvh] w-screen max-w-none overflow-hidden border-none bg-black/60 p-0 text-white outline-none backdrop-blur-md"
    >
      <div className="flex h-full min-h-0 flex-col lg:flex-row">
        <div className="relative flex min-h-0 flex-1 flex-col p-2.5 pt-3 sm:p-4 lg:p-8">
          <ImageViewer
            image={image}
            locale={locale}
            className="flex h-full min-h-0 flex-col gap-3"
            frameClassName="min-h-0 flex-1"
          />

          <button
            onClick={onDismiss}
            aria-label={dictionary.modal.close}
            className="absolute right-2.5 top-2.5 z-30 rounded-full border border-white/10 bg-black/60 p-3 text-white/70 backdrop-blur transition hover:bg-white/10 hover:text-white sm:right-5 sm:top-5 sm:p-2.5"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <aside className="flex max-h-[52dvh] min-h-0 w-full shrink-0 flex-col rounded-t-2xl border-t border-white/10 bg-[#0a0a0a]/95 shadow-[0_-20px_50px_-25px_rgba(0,0,0,0.9)] lg:h-full lg:max-h-none lg:w-[400px] lg:rounded-none lg:border-l lg:border-t-0">
          <div aria-hidden="true" className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-white/15 lg:hidden" />
          <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3 sm:p-7">
            <ImageDetails image={image} headingLevel="h2" locale={locale} />

            <a
              href={localePath(locale, `/image/${image.id}`)}
              className="mt-8 inline-flex items-center gap-2 font-subtitle text-[10px] uppercase tracking-widest text-white/50 transition hover:text-white"
            >
              {dictionary.modal.viewFullPage}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </aside>
      </div>
    </dialog>
  );
}
