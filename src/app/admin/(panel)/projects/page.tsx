import Link from "next/link";
import { PageTitle } from "@/components/admin/page-title";
import { ProjectsList } from "@/components/admin/projects-list";
import { requireAdminPage } from "@/lib/auth-guard";
import { adminProjects, adminSettings } from "@/lib/admin-data";

export const metadata = { title: "Projects" };

export default async function AdminProjectsPage() {
  await requireAdminPage();
  const [projects, settings] = await Promise.all([adminProjects(), adminSettings()]);
  return (
    <>
      <PageTitle
        title="Projects"
        description="Publish, reorder and choose which projects appear on the homepage (★)."
        actions={
          <Link href="/admin/projects/new" className="bg-ink px-4 py-2.5 text-[13px] text-paper hover:bg-black">
            Add project
          </Link>
        }
      />
      <ProjectsList projects={projects} featuredIds={settings.featuredProjectIds} />
    </>
  );
}
