"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getDictionary, localePath, splitLocalePath } from "@/lib/i18n";

export default function SiteLogo() {
  const pathname = usePathname();
  const { locale } = splitLocalePath(pathname);

  return (
    <Link
      href={localePath(locale, "/")}
      aria-label={getDictionary(locale).logo}
      className="inline-flex items-end"
    >
      <span>Circump</span>
      <Image
        src="/circumpolar-mark.png"
        alt=""
        width={64}
        height={64}
        priority
        className="mx-[0.06em] mb-[0.02em] inline-block h-[0.95em] w-[0.95em] rounded-full object-contain"
      />
      <span>lar</span>
    </Link>
  );
}
