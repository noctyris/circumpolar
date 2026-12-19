// app/image/[id]/page.tsx
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ImagePageClient from "@/components/ImagePageClient";
import {
  buildImageMetadata,
  fetchImageForPage,
  parseImageId,
} from "@/app/lib/image-page";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  return buildImageMetadata(parseImageId((await params).id), "fr");
}

export default async function ImagePage({ params }: { params: Promise<{ id: string }> }) {
  const id = parseImageId((await params).id);
  if (id === null) notFound();

  const image = await fetchImageForPage(id);
  if (!image) notFound();

  return <ImagePageClient image={image} locale="fr" />;
}
