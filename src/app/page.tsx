import type { Metadata } from "next";
import HomeView, { type HomeSearchParams } from "@/components/HomeView";
import { getDictionary } from "@/lib/i18n";

export const dynamic = "force-dynamic";

const dictionary = getDictionary("fr");

export const metadata: Metadata = {
  title: dictionary.home.metaTitle,
  description: dictionary.siteDescription,
  alternates: {
    canonical: "/",
    languages: { "fr-FR": "/", en: "/en" },
  },
};

export default function Home({ searchParams }: { searchParams: HomeSearchParams }) {
  return <HomeView locale="fr" searchParams={searchParams} />;
}
