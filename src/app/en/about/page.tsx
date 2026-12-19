import type { Metadata } from "next";
import AboutContent from "@/components/AboutContent";
import { getDictionary } from "@/lib/i18n";

const dictionary = getDictionary("en");

export const metadata: Metadata = {
  title: dictionary.about.metaTitle,
  description: dictionary.about.metaDescription,
  alternates: {
    canonical: "/en/about",
    languages: { "fr-FR": "/about", en: "/en/about" },
  },
  openGraph: {
    type: "profile",
    locale: "en_US",
    title: dictionary.about.ogTitle,
    description: dictionary.about.ogDescription,
  },
};

export default function EnglishAboutPage() {
  return <AboutContent locale="en" />;
}
