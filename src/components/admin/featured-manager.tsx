"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Img } from "@/components/ui/img";
import { saveFeatured } from "@/actions/site";
import type { ProjectSummary } from "@/lib/types";
import { DragHandle, SortableList } from "./sortable";
import { Button, Select } from "./ui";

export function FeaturedManager({
  projects,
  featuredIds,
}: {
  projects: (ProjectSummary & { published: boolean })[];
  featuredIds: string[];
}) {
  const router = useRouter();
  const byId = new Map(projects.map((p) => [p.id, p]));
  const [ids, setIds] = useState(featuredIds.filter((id) => byId.has(id)));
  const [status, setStatus] = useState("");
  const [pending, start] = useTransition();

  const save = (next: string[]) => {
    setIds(next);
    start(async () => {
      const res = await saveFeatured(next);
      setStatus(res.ok ? "Saved." : res.error);
      router.refresh();
    });
  };

  const available = projects.filter((p) => !ids.includes(p.id));

  return (
    <div className="space-y-4">
      {ids.length === 0 ? (
        <p className="text-[13px] text-mute">
          No projects selected — the homepage shows the first six published projects.
        </p>
      ) : (
        <SortableList
          items={ids}
          getId={(id) => id}
          onReorder={save}
          className="divide-y divide-line border-y border-line"
          itemClassName={() => "bg-paper"}
        >
          {(id, i, handle) => {
            const p = byId.get(id)!;
            return (
              <div className="flex items-center gap-3 py-2">
                <DragHandle handle={handle} />
                <span className="w-5 text-[12px] text-mute">{String(i + 1).padStart(2, "0")}</span>
                <div className="relative h-10 w-14 shrink-0 overflow-hidden bg-soft">
                  {p.cover && <Img src={p.cover.url} alt="" fill sizes="56px" className="object-cover" />}
                </div>
                <span className="min-w-0 flex-1 truncate text-[14px]">
                  {p.title}
                  {!p.published && <span className="ml-2 text-[12px] text-mute">(draft — hidden)</span>}
                </span>
                <Button variant="danger" onClick={() => save(ids.filter((x) => x !== id))}>
                  Remove
                </Button>
              </div>
            );
          }}
        </SortableList>
      )}
      {available.length > 0 && (
        <Select
          aria-label="Add a project to the homepage"
          value=""
          onChange={(e) => e.target.value && save([...ids, e.target.value])}
        >
          <option value="">Add a project…</option>
          {available.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
              {p.published ? "" : " (draft)"}
            </option>
          ))}
        </Select>
      )}
      <p className="min-h-4 text-[12px] text-mute" aria-live="polite">
        {pending ? "Saving…" : status}
      </p>
    </div>
  );
}
