import Link from "next/link";
import { PageTitle } from "@/components/admin/page-title";
import { ProjectForm } from "@/components/admin/project-form";
import { requireAdminPage } from "@/lib/auth-guard";
import { adminCategories } from "@/lib/admin-data";

export const metadata = { title: "New project" };

export default async function NewProjectPage() {
  await requireAdminPage();
  const categories = await adminCategories();
  return (
    <>
      <Link href="/admin/projects" className="text-[13px] text-mute hover:text-ink">
        ← Projects
      </Link>
      <div className="mt-4">
        <PageTitle title="New project" />
      </div>
      <ProjectForm project={null} categories={categories} />
    </>
  );
}
