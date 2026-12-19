import { NextRequest, NextResponse } from "next/server";
import { v2 as cloudinary } from "cloudinary";
import { auth } from "@root/auth";
import sql from "@/app/lib/data";

cloudinary.config({
  cloud_name: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY ?? process.env.NEXT_PUBLIC_CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

function parseId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const id = parseId((await params).id);
  if (id === null) {
    return NextResponse.json({ error: "Identifiant invalide." }, { status: 400 });
  }

  try {
    const [row] = await sql`
      SELECT publicid FROM pictures WHERE id = ${id}
    `;

    if (!row || typeof row.publicid !== "string" || row.publicid.length === 0) {
      return NextResponse.json({ error: "Image introuvable." }, { status: 404 });
    }

    // `fl_attachment` force Cloudinary à envoyer le fichier original en pièce
    // jointe, sans passer par nos serveurs.
    const url = cloudinary.url(row.publicid, {
      resource_type: "image",
      type: "upload",
      secure: true,
      flags: ["attachment"],
    });

    const response = NextResponse.redirect(url, 302);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (err) {
    console.error("Download error:", err);
    return NextResponse.json(
      { error: "Impossible de télécharger cette image." },
      { status: 500 }
    );
  }
}
