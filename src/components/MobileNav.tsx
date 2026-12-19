"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, Info, Telescope } from "lucide-react";
import { getDictionary, localePath, splitLocalePath } from "@/lib/i18n";

const links = [
  { href: "/", label: "gallery", Icon: House },
  { href: "/planetarium", label: "planetarium", Icon: Telescope },
  { href: "/about", label: "about", Icon: Info },
] as const;

export default function MobileNav() {
  const pathname = usePathname();
  const { locale, path } = splitLocalePath(pathname);

  if (path.startsWith("/dashboard") || path.startsWith("/login")) return null;

  const dictionary = getDictionary(locale);

  return (
    <nav
      aria-label={dictionary.nav.main}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#08080d]/90 px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-1.5 shadow-[0_-18px_40px_-28px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:hidden"
    >
      <div className="mx-auto flex max-w-md items-stretch justify-around gap-1">
        {links.map(({ href, label, Icon }) => {
          const active =
            href === "/"
              ? path === "/" || path.startsWith("/image/")
              : path === href || path.startsWith(`${href}/`);

          return (
            <Link
              key={href}
              href={localePath(locale, href)}
              aria-current={active ? "page" : undefined}
              className={`relative flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl px-2 py-2 font-subtitle text-[9px] uppercase tracking-widest transition ${
                active
                  ? "bg-indigo-500/15 text-indigo-100"
                  : "text-white/55 active:bg-white/5 active:text-white"
              }`}
            >
              <span
                aria-hidden="true"
                className={`absolute inset-x-4 top-0 h-0.5 rounded-full bg-gradient-to-r from-indigo-400 to-cyan-300 transition-opacity ${
                  active ? "opacity-100" : "opacity-0"
                }`}
              />
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span className="max-w-full truncate">{dictionary.nav[label]}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
