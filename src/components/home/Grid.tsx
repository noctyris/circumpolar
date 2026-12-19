"use client";

import Masonry from "react-masonry-css";
import AstroImage from "@/components/home/AstroImage";
import { Picture } from "@/types";
import type { Locale } from "@/lib/i18n";

const breakpointColumnsObj = {
  default: 3,
  1280: 3,
  1024: 2,
  640: 1,
};

export default function Grid({ images, locale }: { images: Picture[]; locale: Locale }) {
  return (
    <Masonry
      breakpointCols={breakpointColumnsObj}
      className="flex w-auto -ml-3 sm:-ml-4"
      columnClassName="pl-3 bg-clip-padding sm:pl-4"
    >
      {images.map((img, index) => (
        <div key={img.id} className="mb-3 sm:mb-4">
          <AstroImage image={img} priority={index < 3} locale={locale} />
        </div>
      ))}
    </Masonry>
  );
}
