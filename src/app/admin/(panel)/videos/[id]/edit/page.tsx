import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/admin/page-title";
import { VideoForm } from "@/components/admin/video-form";
import { Notice } from "@/components/admin/ui";
import { requireAdminPage } from "@/lib/auth-guard";
import { adminProjectOptions, adminVideo, adminVideos } from "@/lib/admin-data";
import { cloudinaryEnabled } from "@/lib/env";

export const metadata = { title: "Edit video" };

export default async function EditVideoPage({ params, searchParams }: PageProps<"/admin/videos/[id]/edit">) {
  await requireAdminPage();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [video, projects, videos] = await Promise.all([adminVideo(id), adminProjectOptions(), adminVideos()]);
  if (!video) notFound();
  return (
    <>
      <Link href="/admin/videos" className="text-[13px] text-mute hover:text-ink">
        ← Videos
      </Link>
      <div className="mt-4">
        <PageTitle title={video.title} />
      </div>
      {sp.created && (
        <div className="-mt-4 mb-8">
          <Notice tone="success">Video saved. Preview it, then publish when ready.</Notice>
        </div>
      )}
      <VideoForm
        video={video}
        projects={projects}
        count={videos.length}
        position={videos.findIndex((v) => v.id === video.id) + 1}
        cloudinary={cloudinaryEnabled}
      />
    </>
  );
}
