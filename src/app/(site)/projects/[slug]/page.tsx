import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProjectView } from "@/components/site/project-view";
import { getProjectBySlug } from "@/lib/data";
import { coverOf } from "@/lib/serialize";
import { assetUrl } from "@/lib/media";

export async function generateMetadata({ params }: PageProps<"/projects/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const result = await getProjectBySlug(slug);
  if (!result) return { title: "Project not found" };
  const { project } = result;
  const cover = coverOf(project);
  const description =
    project.description.slice(0, 160) ||
    [project.category?.name, project.location, project.year].filter(Boolean).join(" · ");
  return {
    title: project.title,
    description,
    alternates: { canonical: `/projects/${project.slug}` },
    openGraph: {
      title: project.title,
      description,
      images: cover ? [{ url: assetUrl(cover.url, 1200), alt: cover.alt || project.title }] : undefined,
    },
  };
}

export default async function ProjectPage({ params }: PageProps<"/projects/[slug]">) {
  const { slug } = await params;
  const result = await getProjectBySlug(slug);
  if (!result) notFound();
  return <ProjectView project={result.project} next={result.next} />;
}
