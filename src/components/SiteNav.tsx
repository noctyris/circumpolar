"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Languages } from "lucide-react";
import { useEffect } from "react";
import { getDictionary, localePath, localizedPagePath, splitLocalePath } from "@/lib/i18n";

const links = [
  { href: "/", label: "gallery", desktopOnly: true },
  { href: "/planetarium", label: "planetarium", desktopOnly: true },
  { href: "/about", label: "about", desktopOnly: true },
] as const;

export default function SiteNav() {
  const pathname = usePathname();
  const { locale, path } = splitLocalePath(pathname);
  const dictionary = getDictionary(locale);
  const targetLocale = locale === "fr" ? "en" : "fr";
  const languageHref = localizedPagePath(targetLocale, path);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return (
    <nav aria-label={dictionary.nav.main} className="flex items-center gap-1">
      {links.map((link) => {
        const href = localePath(locale, link.href);
        const active =
          link.href === "/"
            ? path === "/" || path.startsWith("/image/")
            : path === link.href || path.startsWith(`${link.href}/`);

        return (
          <Link
            key={link.href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`${
              link.desktopOnly ? "hidden sm:inline-flex" : "inline-flex"
            } items-center rounded-full px-2.5 py-2 font-subtitle text-[10px] uppercase tracking-widest transition ${
              active
                ? "bg-indigo-500/15 text-indigo-100 shadow-[inset_0_0_0_1px_rgba(129,140,248,0.25)]"
                : "text-white/65 hover:bg-white/5 hover:text-white"
            }`}
          >
            <span
              aria-hidden="true"
              className={`mr-1.5 h-1.5 w-1.5 rounded-full bg-gradient-to-r from-indigo-400 to-cyan-300 transition-opacity ${
                active ? "opacity-100" : "opacity-0"
              }`}
            />
            {dictionary.nav[link.label]}
          </Link>
        );
      })}
      <Link
        href={languageHref}
        onClick={() => {
          try {
            window.localStorage.setItem("circumpolar-language-choice", targetLocale);
          } catch {
            // localStorage peut être indisponible.
          }
        }}
        aria-label={dictionary.nav.switchLanguage}
        title={dictionary.nav.switchLanguage}
        hrefLang={targetLocale}
        className="inline-flex items-center gap-1 rounded-full px-2.5 py-2 font-subtitle text-[10px] uppercase tracking-widest text-white/60 transition hover:bg-white/5 hover:text-white"
      >
        <Languages className="h-3.5 w-3.5" aria-hidden="true" />
        {dictionary.nav.switchLanguageShort}
      </Link>
    </nav>
  );
}
