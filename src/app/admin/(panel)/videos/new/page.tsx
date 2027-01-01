import Link from "next/link";
import { PageTitle } from "@/components/admin/page-title";
import { VideoForm } from "@/components/admin/video-form";
import { requireAdminPage } from "@/lib/auth-guard";
import { adminProjectOptions, adminVideos } from "@/lib/admin-data";
import { cloudinaryEnabled } from "@/lib/env";

export const metadata = { title: "Add video" };

export default async function NewVideoPage() {
  await requireAdminPage();
  const [projects, videos] = await Promise.all([adminProjectOptions(), adminVideos()]);
  return (
    <>
      <Link href="/admin/videos" className="text-[13px] text-mute hover:text-ink">
        ← Videos
      </Link>
      <div className="mt-4">
        <PageTitle title="Add video" />
      </div>
      <VideoForm video={null} projects={projects} count={videos.length} cloudinary={cloudinaryEnabled} />
    </>
  );
}
