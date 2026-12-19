import type { Metadata } from "next";
import HomeView, { type HomeSearchParams } from "@/components/HomeView";
import { getDictionary } from "@/lib/i18n";

export const dynamic = "force-dynamic";

const dictionary = getDictionary("en");

export const metadata: Metadata = {
  title: dictionary.home.metaTitle,
  description: dictionary.siteDescription,
  alternates: {
    canonical: "/en",
    languages: { "fr-FR": "/", en: "/en" },
  },
};

export default function EnglishHome({ searchParams }: { searchParams: HomeSearchParams }) {
  return <HomeView locale="en" searchParams={searchParams} />;
}
