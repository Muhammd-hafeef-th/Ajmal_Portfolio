"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createCategory, deleteCategory, renameCategory, reorderCategories } from "@/actions/projects";
import type { Category } from "@/lib/types";
import { DragHandle, SortableList } from "./sortable";
import { Button, Input, inputCls } from "./ui";

export function CategoryManager({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const [items, setItems] = useState(categories);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const [source, setSource] = useState(categories);
  if (source !== categories) {
    setSource(categories);
    setItems(categories);
  }

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError("");
      const res = await fn();
      if (!res.ok) setError(res.error ?? "Something went wrong.");
      router.refresh();
    });

  return (
    <div className="space-y-4">
      <SortableList
        items={items}
        getId={(c) => c.id}
        onReorder={(next) => {
          setItems(next);
          run(() => reorderCategories(next.map((c) => c.id)));
        }}
        className="divide-y divide-line border-y border-line"
        itemClassName={() => "bg-paper"}
      >
        {(c, _i, handle) => (
          <div className="flex items-center gap-2 py-2">
            <DragHandle handle={handle} />
            <input
              defaultValue={c.name}
              aria-label={`Rename ${c.name}`}
              className={`${inputCls} border-transparent px-2 py-1.5 hover:border-line`}
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v && v !== c.name) run(() => renameCategory(c.id, v));
              }}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), e.currentTarget.blur())}
            />
            <Button
              variant="danger"
              onClick={() => {
                if (window.confirm(`Delete the category “${c.name}”? Projects in it will become uncategorised.`)) {
                  setItems((x) => x.filter((y) => y.id !== c.id));
                  run(() => deleteCategory(c.id));
                }
              }}
            >
              Delete
            </Button>
          </div>
        )}
      </SortableList>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const v = name.trim();
          if (!v) return;
          run(async () => {
            const res = await createCategory(v);
            if (res.ok) setName("");
            return res;
          });
        }}
      >
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="New category" maxLength={60} />
        <Button type="submit" variant="secondary" disabled={pending || !name.trim()}>
          Add
        </Button>
      </form>
      {error && <p className="text-[12px] text-red-700">{error}</p>}
    </div>
  );
}
