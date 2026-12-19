"use client";

import { House, LayoutDashboard, LogIn, LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { getDictionary, localePath, splitLocalePath } from "@/lib/i18n";

const actionClass =
  "inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] text-white/55 transition hover:border-indigo-300/30 hover:bg-indigo-500/10 hover:text-white";

export default function AdminAccessButton({ isAuth }: { isAuth: boolean }) {
  const pathname = usePathname();
  const { locale, path } = splitLocalePath(pathname);
  const dictionary = getDictionary(locale);
  const isHome = path === "/";
  const isDashboard = path.startsWith("/dashboard");
  const href = isHome
    ? isAuth
      ? "/dashboard"
      : "/login"
    : localePath(locale, "/");
  const label = isHome
    ? isAuth
      ? dictionary.admin.dashboard
      : dictionary.admin.login
    : dictionary.admin.back;
  const Icon = isHome ? (isAuth ? LayoutDashboard : LogIn) : House;

  return (
    <div className="flex items-center gap-1.5">
      <Link href={href} aria-label={label} title={label} className={actionClass}>
        <Icon className="h-4 w-4" aria-hidden="true" />
      </Link>
      {isDashboard && isAuth && (
        <button
          type="button"
          onClick={() => signOut({ callbackUrl: localePath(locale, "/") })}
          aria-label={dictionary.admin.logout}
          title={dictionary.admin.logout}
          className={actionClass}
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
