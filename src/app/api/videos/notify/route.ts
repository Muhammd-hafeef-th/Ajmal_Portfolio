import { NextResponse } from "next/server";
import { cloudinary, ownsPublicId } from "@/lib/cloudinary";
import { cloudinaryEnabled } from "@/lib/env";
import { connectDB } from "@/lib/db";
import { VideoModel } from "@/lib/models";
import { refreshProcessing } from "@/lib/video-server";
import { publishContent } from "@/actions/shared";

/**
 * Cloudinary's notification when a video's background versions are ready
 * (sent only to a public https site). The request must carry Cloudinary's
 * signature; even then only the public ID is taken from it, and the film is
 * re-checked against the actual delivery URLs before anything changes.
 */
export async function POST(req: Request) {
  if (!cloudinaryEnabled) return NextResponse.json({ ok: false }, { status: 404 });
  const body = await req.text();
  const timestamp = Number(req.headers.get("x-cld-timestamp"));
  const signature = req.headers.get("x-cld-signature") ?? "";
  if (body.length > 64 * 1024 || !timestamp || !signature) return NextResponse.json({ ok: false }, { status: 400 });
  let valid = false;
  try {
    valid = cloudinary.utils.verifyNotificationSignature(body, timestamp, signature, 7200);
  } catch {}
  if (!valid) return NextResponse.json({ ok: false }, { status: 401 });

  let publicId = "";
  try {
    publicId = String((JSON.parse(body) as { public_id?: string }).public_id ?? "");
  } catch {}
  if (!ownsPublicId(publicId, "video")) return NextResponse.json({ ok: true });

  await connectDB();
  const doc = await VideoModel.findOne({ $or: [{ "source.publicId": publicId }, { "pending.publicId": publicId }] }).lean();
  if (doc && (await refreshProcessing(doc))) publishContent();
  return NextResponse.json({ ok: true });
}
