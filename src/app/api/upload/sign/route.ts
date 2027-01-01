import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { cloudinaryEnabled, localUploadsEnabled, videoMaxBytes } from "@/lib/env";
import { UPLOAD_KINDS, signUpload, type UploadKind } from "@/lib/cloudinary";

/**
 * Returns where and how the browser should upload a file. With Cloudinary
 * configured, files go straight from the browser to Cloudinary with a
 * short-lived signature (valid for one hour), so large renders and videos
 * never pass through the server. Only signed-in administrators get one.
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { kind } = (await req.json().catch(() => ({}))) as { kind?: string };
  const resource: UploadKind = (UPLOAD_KINDS as readonly string[]).includes(kind ?? "") ? (kind as UploadKind) : "image";

  if (cloudinaryEnabled) {
    return NextResponse.json({ provider: "cloudinary", ...signUpload(resource) });
  }
  if (localUploadsEnabled) {
    return NextResponse.json({
      provider: "local",
      url: "/api/upload/local",
      fields: { kind: resource },
      ...(resource === "video" ? { maxBytes: videoMaxBytes, chunkBytes: 0 } : {}),
    });
  }
  return NextResponse.json(
    { error: "Uploads are not configured. Add the Cloudinary environment variables." },
    { status: 503 },
  );
}
