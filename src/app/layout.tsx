import AdminAccessButton from "@/components/AdminAccessButton";
import Footer from "@/components/Footer";
import LanguageBanner from "@/components/LanguageBanner";
import MobileNav from "@/components/MobileNav";
import SiteLogo from "@/components/SiteLogo";
import SiteNav from "@/components/SiteNav";
import Starfield from "@/components/Starfield";
import { Syncopate, Sora, Geist } from "next/font/google";
import { SessionProvider } from "next-auth/react";
import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { auth } from "@root/auth";
import { siteName, siteUrl, siteDescriptionFor } from "@/lib/site";
import { splitLocalePath } from "@/lib/i18n";
import "./globals.css";

const syncopate = Syncopate({
  weight: ["400", "700"],
  subsets: ["latin"],
  variable: "--font-syncopate",
});

const sora = Sora({
  subsets: ["latin"],
  variable: "--font-sora",
});

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
});

const description = siteDescriptionFor("fr");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: siteName,
    template: `%s — ${siteName}`,
  },
  description,
  alternates: {
    types: {
      "application/rss+xml": "/rss.xml",
    },
  },
  openGraph: {
    type: "website",
    siteName,
    locale: "fr_FR",
    url: siteUrl,
    title: siteName,
    description,
    images: [{ url: "/circumpolar-mark.png", width: 512, height: 512, alt: siteName }],
  },
  twitter: {
    card: "summary_large_image",
    title: siteName,
    description,
    images: ["/circumpolar-mark.png"],
  },
};

export const viewport: Viewport = {
  colorScheme: "dark",
  themeColor: "#0a0a0a",
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
  modal,
}: Readonly<{
  children: React.ReactNode;
  modal: React.ReactNode;
}>) {
  const [session, requestHeaders] = await Promise.all([auth(), headers()]);
  const pathname = requestHeaders.get("x-pathname") ?? "/";
  const { locale } = splitLocalePath(pathname);

  return (
    <html lang={locale} className={`${syncopate.variable} ${sora.variable} ${geist.variable} dark`}>
      <body className="font-body antialiased text-white min-h-screen flex flex-col">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-indigo-500 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
        >
          {locale === "fr" ? "Aller au contenu" : "Skip to content"}
        </a>
        <SessionProvider session={session}>
          <Starfield />
          {modal}
          <div className="relative z-10 flex min-h-screen flex-col">
          <header className="max-w-7xl mx-auto p-4 pb-0 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 w-full">
            <div className="font-title text-2xl sm:text-4xl md:text-5xl uppercase tracking-[0.12em] sm:tracking-[0.2em] text-transparent bg-clip-text bg-gradient-to-b from-white to-white/40 m-0 min-w-0">
              <SiteLogo />
            </div>
            <div className="flex items-center gap-2 sm:gap-4">
              <SiteNav />
              <AdminAccessButton isAuth={!!session} />
            </div>
          </header>
          <LanguageBanner />
          <main id="main-content" className="max-w-7xl mx-auto p-4 flex-1 flex flex-col w-full">
            {children}
          </main>
          <Footer />
          <MobileNav />
          </div>
        </SessionProvider>
      </body>
    </html>
  );
}
