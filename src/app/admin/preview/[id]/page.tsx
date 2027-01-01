import Link from "next/link";
import { notFound } from "next/navigation";
import { MotionConfig } from "motion/react";
import { Header } from "@/components/site/header";
import { Footer } from "@/components/site/footer";
import { ProjectView } from "@/components/site/project-view";
import { requireAdminPage } from "@/lib/auth-guard";
import { adminProfile, adminProject, adminSettings } from "@/lib/admin-data";
import { getNextProject } from "@/lib/data";
import { toProject, toSummary } from "@/lib/serialize";

export const metadata = { title: "Preview" };

/** Shows a project exactly as it will appear on the website, drafts included. */
export default async function PreviewPage({ params }: PageProps<"/admin/preview/[id]">) {
  await requireAdminPage();
  const { id } = await params;
  const [project, settings, profile] = await Promise.all([adminProject(id), adminSettings(), adminProfile()]);
  if (!project) notFound();
  const nextDoc = await getNextProject(project);
  const next = nextDoc ? toSummary(toProject(nextDoc, new Map())) : null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="sticky top-0 z-[70] flex items-center justify-between bg-ink px-5 py-2.5 text-[12px] text-paper md:px-10">
        <span>
          Preview · {project.status === "published" ? "Published" : "Draft — not visible to visitors"}
        </span>
        <Link href={`/admin/projects/${project.id}`} className="underline underline-offset-4">
          Back to editor
        </Link>
      </div>
      <Header wordmark={settings.wordmark} logo={settings.logo} email={profile.email} phone={profile.phone} />
      <main>
        <ProjectView project={project} next={next} />
      </main>
      <Footer profile={profile} settings={settings} />
    </MotionConfig>
  );
}
