"use client";

import Link from "next/link";
import { ArrowUpRight } from "@/components/site/icons";
import { useAdminRouter as useRouter } from "./nav-progress";
import { useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { deleteProject, saveProject } from "@/actions/projects";
import { projectSchema, slugify, type ProjectInput } from "@/lib/validation";
import type { Category, Project } from "@/lib/types";
import { ImageManager } from "./image-manager";
import { Button, Field, Input, Panel, SaveBar, Select, Textarea } from "./ui";

export function ProjectForm({ project, categories }: { project: Project | null; categories: Category[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [slugTouched, setSlugTouched] = useState(Boolean(project));

  const form = useForm<ProjectInput>({
    resolver: zodResolver(projectSchema),
    defaultValues: {
      title: project?.title ?? "",
      slug: project?.slug ?? "",
      categoryId: project?.categoryId ?? "",
      location: project?.location ?? "",
      year: project?.year ?? String(new Date().getFullYear()),
      area: project?.area ?? "",
      role: project?.role ?? "",
      credits: project?.credits ?? "",
      description: project?.description ?? "",
      images: project?.images ?? [],
      coverKey: project?.coverKey ?? "",
      status: project?.status ?? "draft",
    },
  });
  const { register, control, handleSubmit, formState, setValue, setError } = form;
  const errors = formState.errors;
  const status = useWatch({ control, name: "status" });
  const coverKey = useWatch({ control, name: "coverKey" });

  const submit = (nextStatus: "draft" | "published") =>
    handleSubmit((values) => {
      setMessage(null);
      start(async () => {
        const res = await saveProject(project?.id ?? null, { ...values, status: nextStatus });
        if (!res.ok) {
          for (const [k, v] of Object.entries(res.fieldErrors ?? {})) setError(k as keyof ProjectInput, { message: v });
          setMessage({ tone: "error", text: res.error });
          return;
        }
        setValue("status", nextStatus);
        form.reset({ ...values, status: nextStatus });
        if (!project) {
          router.replace(`/admin/projects/${res.data.id}?created=1`);
        } else {
          setMessage({ tone: "success", text: nextStatus === "published" ? "Published." : "Saved as draft." });
          router.refresh();
        }
      });
    }, () => setMessage({ tone: "error", text: "Please check the highlighted fields." }));

  const onDelete = () => {
    if (!project) return;
    if (!window.confirm(`Delete “${project.title}”? This cannot be undone.`)) return;
    start(async () => {
      const res = await deleteProject(project.id);
      if (!res.ok) return setMessage({ tone: "error", text: res.error });
      router.replace("/admin/projects");
      router.refresh();
    });
  };

  const titleField = register("title", {
    onChange: (e) => {
      if (!slugTouched) setValue("slug", slugify(e.target.value), { shouldValidate: formState.isSubmitted });
    },
  });

  return (
    <form onSubmit={(e) => e.preventDefault()} noValidate className="space-y-10">
      <Panel title="Project" description="The name and short facts shown on the project page. Only filled fields appear.">
        <Field label="Project name" error={errors.title?.message}>
          <Input {...titleField} aria-invalid={!!errors.title} placeholder="Private Residence" autoFocus={!project} />
        </Field>
        <Field
          label="Page address"
          hint="Used in the link: /projects/your-address"
          error={errors.slug?.message}
        >
          <div className="flex items-stretch">
            <span className="flex items-center border border-r-0 border-line bg-soft px-3 text-[13px] text-mute">
              /projects/
            </span>
            <Input
              {...register("slug", { onChange: () => setSlugTouched(true) })}
              aria-invalid={!!errors.slug}
              autoCapitalize="none"
              autoCorrect="off"
            />
          </div>
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Category" error={errors.categoryId?.message}>
            <Select {...register("categoryId")}>
              <option value="">No category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Location" error={errors.location?.message}>
            <Input {...register("location")} placeholder="Dubai, UAE" />
          </Field>
          <Field label="Year" error={errors.year?.message}>
            <Input {...register("year")} inputMode="numeric" placeholder="2025" />
          </Field>
          <Field label="Area" error={errors.area?.message}>
            <Input {...register("area")} placeholder="240 m²" />
          </Field>
          <Field label="Your role" error={errors.role?.message}>
            <Input {...register("role")} placeholder="Interior design & 3D visualisation" />
          </Field>
          <Field label="Credits" error={errors.credits?.message}>
            <Input {...register("credits")} placeholder="Architect: … / Photography: …" />
          </Field>
        </div>
        <Field label="Description" hint="Keep it short — two or three sentences." error={errors.description?.message}>
          <Textarea {...register("description")} rows={5} />
        </Field>
      </Panel>

      <Panel
        title="Images"
        description="Upload renders, photographs and drawings. Choose a layout for each image and drag to arrange them. Save as a draft and use Preview before publishing."
      >
        <Controller
          control={control}
          name="images"
          render={({ field }) => (
            <ImageManager
              value={field.value}
              onChange={field.onChange}
              coverKey={coverKey}
              onCoverChange={(k) => setValue("coverKey", k, { shouldDirty: true })}
              error={errors.images?.message}
            />
          )}
        />
      </Panel>

      {project && (
        <Panel title="Danger zone" description="Deleting removes the project and its uploaded images.">
          <div>
            <Button variant="danger" onClick={onDelete} disabled={pending}>
              Delete project
            </Button>
          </div>
        </Panel>
      )}

      <SaveBar
        message={
          message ? (
            <span className={message.tone === "error" ? "text-red-700" : "text-ink"} role="status">
              {message.text}
            </span>
          ) : formState.isDirty ? (
            "Unsaved changes"
          ) : project ? (
            status === "published" ? "Published" : "Draft — not visible on the website"
          ) : (
            "New project"
          )
        }
      >
        {project && (
          <Link
            href={`/admin/preview/${project.id}`}
            target="_blank"
            className="px-1 py-2 text-[13px] underline-offset-4 hover:underline"
          >
            Preview <ArrowUpRight size={11} className="inline-block" />
          </Link>
        )}
        {(!project || status === "draft") && (
          <Button variant="secondary" onClick={submit("draft")} disabled={pending}>
            Save draft
          </Button>
        )}
        {project && status === "published" && (
          <Button variant="secondary" onClick={submit("draft")} disabled={pending}>
            Unpublish
          </Button>
        )}
        <Button onClick={submit("published")} disabled={pending}>
          {pending ? "Saving…" : status === "published" && project ? "Update" : "Publish"}
        </Button>
      </SaveBar>
    </form>
  );
}
