// app/api/add-picture/route.ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@root/auth";
import sql from "@/app/lib/data";
import { prepareListForDb } from "@/app/lib/list-columns";
import { readPictureRequest } from "@/app/lib/picture-request";
import { applyAutoOrientation } from "@/lib/plate-solver";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const payload = await readPictureRequest(req);
    if (!payload.ok) {
      return NextResponse.json(
        { error: payload.error, issues: payload.issues },
        { status: payload.status }
      );
    }

    let data = payload.data;
    try {
      data = await applyAutoOrientation(data);
    } catch (solveError) {
      console.warn("Résolution automatique de l'orientation ignorée :", solveError);
    }

    const accessoryList = await prepareListForDb(data.accessories, "accessories");
    const softwareList = await prepareListForDb(data.processing_software, "processing_software");
    const accessoryParam = Array.isArray(accessoryList) ? sql.json(accessoryList) : accessoryList;
    const softwareParam = Array.isArray(softwareList) ? sql.json(softwareList) : softwareList;

    await sql`
      INSERT INTO pictures (
        title,
        target,
        target_category,
        publicid,
        annotated_publicid,
        capture_date,
        optics,
        camera,
        mount,
        accessories,
        focal_length,
        f_number,
        capture_data,
        processing_software,
        ra,
        dec,
        sky_rotation,
        sky_mirrored,
        bortle_class,
        location
      )
      VALUES (
        ${data.title},
        ${data.target},
        ${data.target_category},
        ${data.publicID},
        ${data.annotatedPublicID},
        ${data.capture_date},
        ${data.optics},
        ${data.camera},
        ${data.mount},
        ${accessoryParam},
        ${data.focal_length ?? null},
        ${data.f_number ?? null},
        ${sql.json(data.capture_data)},
        ${softwareParam},
        ${data.ra ?? null},
        ${data.dec ?? null},
        ${data.sky_rotation ?? null},
        ${data.sky_mirrored},
        ${data.bortle_class ?? null},
        ${data.location}
      )
    `;

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Database insert error:", err);
    const pgError = err as { code?: string; constraint_name?: string };
    if (pgError.code === "23505" && pgError.constraint_name === "pictures_publicid_key") {
      return NextResponse.json(
        { error: "Cette image est déjà enregistrée dans la galerie." },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "Erreur lors de l'enregistrement en base de données." },
      { status: 500 }
    );
  }
}
