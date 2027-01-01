"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Img } from "@/components/ui/img";
import { deleteProject, reorderProjects, setProjectStatus, toggleFeatured } from "@/actions/projects";
import { coverOf } from "@/lib/serialize";
import type { Project } from "@/lib/types";
import { DragHandle, SortableList } from "./sortable";
import { Notice } from "./ui";

export function ProjectsList({ projects, featuredIds }: { projects: Project[]; featuredIds: string[] }) {
  const router = useRouter();
  const [items, setItems] = useState(projects);
  const [featured, setFeatured] = useState(new Set(featuredIds));
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [pending, start] = useTransition();

  // Keep in sync when the server sends a fresh list.
  const [source, setSource] = useState(projects);
  if (source !== projects) {
    setSource(projects);
    setItems(projects);
  }

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, done?: string) =>
    start(async () => {
      setError("");
      setSaved("");
      const res = await fn();
      if (!res.ok) setError(res.error ?? "Something went wrong.");
      else if (done) setSaved(done);
      router.refresh();
    });

  const onReorder = (next: Project[]) => {
    setItems(next);
    run(() => reorderProjects(next.map((p) => p.id)), "Order saved.");
  };

  if (items.length === 0) {
    return (
      <div className="border border-dashed border-line px-6 py-16 text-center">
        <p className="text-[14px]">No projects yet.</p>
        <Link href="/admin/projects/new" className="mt-2 inline-block text-[13px] underline underline-offset-4">
          Add your first project
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-3 flex min-h-5 items-center justify-between text-[12px] text-mute">
        <span>Drag to change the order on the Projects page.</span>
        <span aria-live="polite">{pending ? "Saving…" : saved}</span>
      </div>
      {error && (
        <div className="mb-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      <SortableList
        items={items}
        getId={(p) => p.id}
        onReorder={onReorder}
        className="divide-y divide-line border-y border-line"
        itemClassName={() => "bg-paper"}
      >
        {(p, _i, handle) => {
          const cover = coverOf(p);
          const isFeatured = featured.has(p.id);
          const actionProps = {
            project: p,
            isFeatured,
            onFeature: () =>
              run(async () => {
                const res = await toggleFeatured(p.id);
                if (res.ok) {
                  setFeatured((s) => {
                    const n = new Set(s);
                    if (res.data.featured) n.add(p.id);
                    else n.delete(p.id);
                    return n;
                  });
                }
                return res;
              }),
            onStatus: () => run(() => setProjectStatus(p.id, p.status === "published" ? "draft" : "published")),
            onDelete: () => {
              if (window.confirm(`Delete “${p.title}”? This cannot be undone.`)) {
                setItems((x) => x.filter((y) => y.id !== p.id));
                run(() => deleteProject(p.id), "Deleted.");
              }
            },
          };
          return (
            <div className="flex items-center gap-3 py-3 md:gap-4">
              <DragHandle handle={handle} />
              <Link href={`/admin/projects/${p.id}`} className="relative h-14 w-20 shrink-0 overflow-hidden bg-soft md:h-16 md:w-24">
                {cover && <Img src={cover.url} alt="" fill sizes="96px" className="object-cover" />}
              </Link>
              <div className="min-w-0 flex-1">
                <Link href={`/admin/projects/${p.id}`} className="block truncate text-[14px] hover:underline">
                  {p.title}
                </Link>
                {p.isDemo && (
                  <span
                    title="Demonstration project with sample photography. Replace or delete it before launch."
                    className="mt-0.5 inline-block border border-line px-1.5 py-px text-[11px] uppercase tracking-[0.08em] text-mute"
                  >
                    Demo
                  </span>
                )}
                <p className="truncate text-[12px] text-mute">
                  {[p.category?.name, p.location, p.year].filter(Boolean).join(" · ") || "—"}
                </p>
                <p className="mt-1 flex flex-wrap gap-x-3 text-[12px] md:hidden">
                  <span className={p.status === "published" ? "" : "text-mute"}>
                    {p.status === "published" ? "Published" : "Draft"}
                  </span>
                  {isFeatured && <span>Homepage</span>}
                </p>
              </div>
              <div className="hidden w-24 text-[12px] md:block">
                <span className={p.status === "published" ? "" : "text-mute"}>
                  {p.status === "published" ? "Published" : "Draft"}
                </span>
              </div>
              <details className="relative md:hidden">
                <summary className="cursor-pointer list-none px-2 py-2 text-[13px]" aria-label="Actions">•••</summary>
                <ProjectActions {...actionProps} />
              </details>
              <div className="hidden md:block">
                <ProjectActions {...actionProps} inline />
              </div>
            </div>
          );

        }}
      </SortableList>
    </div>
  );
}

function ProjectActions({
  project: p,
  isFeatured,
  inline = false,
  onFeature,
  onStatus,
  onDelete,
}: {
  project: Project;
  isFeatured: boolean;
  inline?: boolean;
  onFeature: () => void;
  onStatus: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      className={
        inline
          ? "flex items-center gap-4 text-[12px]"
          : "absolute right-0 z-20 mt-1 flex w-44 flex-col gap-2 border border-line bg-paper p-3 text-[13px] shadow-sm"
      }
    >
      <button type="button" className="text-left hover:underline" title="Show on the homepage" onClick={onFeature}>
        {isFeatured ? "★ Homepage" : "☆ Homepage"}
      </button>
      <button type="button" className="text-left hover:underline" onClick={onStatus}>
        {p.status === "published" ? "Unpublish" : "Publish"}
      </button>
      <Link href={`/admin/projects/${p.id}`} className="hover:underline">
        Edit
      </Link>
      <button type="button" className="text-left text-red-700 hover:underline" onClick={onDelete}>
        Delete
      </button>
    </div>
  );
}
