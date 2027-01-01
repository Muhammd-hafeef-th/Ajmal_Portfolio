import Link from "next/link";
import { ArrowUpRight } from "@/components/site/icons";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/admin/page-title";
import { ProjectForm } from "@/components/admin/project-form";
import { Notice } from "@/components/admin/ui";
import { requireAdminPage } from "@/lib/auth-guard";
import { adminCategories, adminProject } from "@/lib/admin-data";

export const metadata = { title: "Edit project" };

export default async function EditProjectPage({ params, searchParams }: PageProps<"/admin/projects/[id]">) {
  await requireAdminPage();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [project, categories] = await Promise.all([adminProject(id), adminCategories()]);
  if (!project) notFound();
  return (
    <>
      <Link href="/admin/projects" className="text-[13px] text-mute hover:text-ink">
        ← Projects
      </Link>
      <div className="mt-4">
        <PageTitle
          title={project.title}
          actions={
            project.status === "published" ? (
              <a href={`/projects/${project.slug}`} target="_blank" rel="noopener noreferrer" className="text-[13px] hover:underline">
                View on website <ArrowUpRight size={11} className="inline-block" />
              </a>
            ) : undefined
          }
        />
      </div>
      {sp.created && (
        <div className="-mt-4 mb-8">
          <Notice tone="success">Project created. Preview it, then publish when ready.</Notice>
        </div>
      )}
      <ProjectForm project={project} categories={categories} />
    </>
  );
}
