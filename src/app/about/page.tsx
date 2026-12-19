import type { Metadata } from "next";
import AboutContent from "@/components/AboutContent";
import { getDictionary } from "@/lib/i18n";

const dictionary = getDictionary("fr");

export const metadata: Metadata = {
  title: dictionary.about.metaTitle,
  description: dictionary.about.metaDescription,
  alternates: {
    canonical: "/about",
    languages: { "fr-FR": "/about", en: "/en/about" },
  },
  openGraph: {
    type: "profile",
    title: dictionary.about.ogTitle,
    description: dictionary.about.ogDescription,
  },
};

export default function AboutPage() {
  return <AboutContent locale="fr" />;
}
