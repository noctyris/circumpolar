"use client";

import Masonry from 'react-masonry-css';
import PictureCard from "@/components/dashboard/Image"
import { Picture } from '@/types';

const breakpointColumnsObj = {
  default: 4,
  1280: 3,
  1024: 2,
  640: 1
};

export default function Grid({ images }: { images: Picture[] }) {
  return (
    <Masonry
      breakpointCols={breakpointColumnsObj}
      className="flex w-auto -ml-3 sm:-ml-4" 
      columnClassName="pl-3 bg-clip-padding sm:pl-4"
    >
      {images.map((img) => (
        <div key={img.id} className="mb-3 sm:mb-4">
          <PictureCard image={img} />
        </div>
      ))}
    </Masonry>
  );
}

