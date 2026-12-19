import { notFound } from "next/navigation";
import ImageModalClient from "@/components/ImageModalClient";
import { fetchImageForPage, parseImageId } from "@/app/lib/image-page";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = parseImageId((await params).id);
  if (id === null) notFound();

  const image = await fetchImageForPage(id);
  if (!image) notFound();

  return <ImageModalClient image={image} locale="fr" />;
}
