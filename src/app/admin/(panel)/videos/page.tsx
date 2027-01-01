import Link from "next/link";
import { PageTitle } from "@/components/admin/page-title";
import { VideosList } from "@/components/admin/videos-list";
import { requireAdminPage } from "@/lib/auth-guard";
import { adminVideos } from "@/lib/admin-data";

export const metadata = { title: "Videos" };

export default async function AdminVideosPage() {
  await requireAdminPage();
  const videos = await adminVideos();
  return (
    <>
      <PageTitle
        title="Videos"
        description="Walkthroughs and films for “Spaces in Motion” on the homepage. Published films appear there once Cloudinary has finished preparing them."
        actions={
          <Link href="/admin/videos/new" className="bg-ink px-4 py-2.5 text-[13px] text-paper hover:bg-black">
            Add video
          </Link>
        }
      />
      <VideosList videos={videos} />
    </>
  );
}
