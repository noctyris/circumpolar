"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Globe2, X } from "lucide-react";
import { getDictionary, localizedPagePath, splitLocalePath, type Locale } from "@/lib/i18n";

const DISMISSED_KEY = "circumpolar-language-banner-dismissed";
const CHOICE_KEY = "circumpolar-language-choice";

const subscribe = () => () => {};

function shouldOfferEnglish(locale: Locale): boolean {
  if (locale !== "fr") return false;

  try {
    if (
      window.localStorage.getItem(DISMISSED_KEY) ||
      window.localStorage.getItem(CHOICE_KEY)
    ) {
      return false;
    }
  } catch {
    // localStorage peut être indisponible (navigation privée stricte).
  }

  const primary = (navigator.languages?.[0] ?? navigator.language ?? "").toLowerCase();

  return primary !== "" && !primary.startsWith("fr");
}

export default function LanguageBanner() {
  const pathname = usePathname();
  const { locale, path } = splitLocalePath(pathname);
  const dictionary = getDictionary(locale).languageBanner;
  const [dismissed, setDismissed] = useState(false);
  const offerEnglish = useSyncExternalStore(
    subscribe,
    () => shouldOfferEnglish(locale),
    () => false
  );
  const search = useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => ""
  );

  if (!offerEnglish || dismissed) return null;

  const href = `${localizedPagePath("en", path)}${search}`;

  function dismiss() {
    try {
      window.localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      // Rien à faire si le stockage est indisponible.
    }
    setDismissed(true);
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-3 sm:pt-4">
      <div
        role="region"
        aria-label={dictionary.text}
        className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-indigo-300/20 bg-indigo-500/10 px-4 py-3 font-body text-sm text-indigo-50/90 shadow-[0_18px_50px_-32px_rgba(99,102,241,0.9)] backdrop-blur"
      >
        <Globe2 className="h-4 w-4 shrink-0 text-indigo-300" aria-hidden="true" />
        <p className="min-w-0 flex-1">{dictionary.text}</p>
        <Link
          href={href}
          hrefLang="en"
          className="rounded-full bg-white px-4 py-2 font-subtitle text-[10px] uppercase tracking-widest text-black transition hover:bg-indigo-100 sm:px-3.5 sm:py-1.5"
        >
          {dictionary.action}
        </Link>
        <button
          type="button"
          onClick={dismiss}
          aria-label={dictionary.dismiss}
          className="rounded-full p-2 text-indigo-100/60 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
