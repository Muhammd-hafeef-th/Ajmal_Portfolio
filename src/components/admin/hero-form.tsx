"use client";

import { useRouter } from "next/navigation";
import { ArrowUpRight } from "@/components/site/icons";
import { useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { saveHeroText } from "@/actions/site";
import { heroTextSchema, type HeroTextInput } from "@/lib/validation";
import { Button, Field, Input, Textarea } from "./ui";

/** A small, live sketch of the opening's line arrangement. */
function Preview({ heading, layout }: { heading: string; layout: HeroTextInput["layout"] }) {
  const lines = heading
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 4);
  return (
    <div aria-hidden className="border border-line bg-paper px-5 py-6">
      <p className="mb-4 text-[11px] tracking-[0.08em] text-mute uppercase">Preview</p>
      <p className="text-[34px] leading-[0.92] font-medium tracking-[-0.045em]">
        {lines.map((line, i) => (
          <span key={i} className="block" style={{ paddingLeft: layout === "stepped" && i === 1 ? "33%" : 0 }}>
            {line}
          </span>
        ))}
      </p>
    </div>
  );
}

export function HeroForm({ initial }: { initial: HeroTextInput }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const form = useForm<HeroTextInput>({ resolver: zodResolver(heroTextSchema), defaultValues: initial });
  const { register, handleSubmit, formState, control } = form;
  const errors = formState.errors;
  const heading = useWatch({ control, name: "heading" }) ?? "";
  const layout = useWatch({ control, name: "layout" }) ?? "stepped";

  const onSubmit = handleSubmit(
    (values) => {
      setMessage(null);
      start(async () => {
        const res = await saveHeroText(values);
        if (!res.ok) return setMessage({ tone: "error", text: res.error });
        form.reset(values);
        setMessage({ tone: "success", text: "Opening saved and published." });
        router.refresh();
      });
    },
    () => setMessage({ tone: "error", text: "Please check the highlighted fields." }),
  );

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Field label="Heading" hint="One line per row, up to four. The size adjusts so the longest line fits." error={errors.heading?.message}>
            <Textarea {...register("heading")} rows={4} aria-invalid={!!errors.heading} />
          </Field>
          <fieldset>
            <legend className="mb-2 text-[13px]">Line arrangement</legend>
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-[14px]">
              <label className="flex items-center gap-2.5">
                <input type="radio" value="stepped" {...register("layout")} className="h-4 w-4 accent-ink" />
                Stepped — the second line starts on the next column
              </label>
              <label className="flex items-center gap-2.5">
                <input type="radio" value="flush" {...register("layout")} className="h-4 w-4 accent-ink" />
                Flush left
              </label>
            </div>
          </fieldset>
        </div>
        <Preview heading={heading} layout={layout} />
      </div>

      <div className="grid gap-6 sm:grid-cols-3">
        <Field label="Name" error={errors.name?.message}>
          <Input {...register("name")} aria-invalid={!!errors.name} />
        </Field>
        <Field label="Profession" error={errors.title?.message}>
          <Input {...register("title")} />
        </Field>
        <Field label="Location" error={errors.location?.message}>
          <Input {...register("location")} />
        </Field>
      </div>
      <p className="-mt-3 text-[12px] text-mute">Name, profession and location are your profile details: they also appear on the About page and in the footer.</p>

      <div className="grid gap-6 sm:grid-cols-2">
        <Field label="Scroll prompt" hint="The link at the bottom right that leads to the projects." error={errors.exploreLabel?.message}>
          <Input {...register("exploreLabel")} aria-invalid={!!errors.exploreLabel} />
        </Field>
        <label className="flex items-center gap-2.5 self-center pt-5 text-[14px]">
          <input type="checkbox" {...register("drawing")} className="h-4 w-4 accent-ink" />
          Show the small architectural line drawing
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save opening"}
        </Button>
        <a href="/" target="_blank" rel="noopener noreferrer" className="text-[13px] underline-offset-4 hover:underline">
          View homepage <ArrowUpRight size={11} className="inline-block" />
        </a>
        <span className="text-[13px]" role="status" aria-live="polite">
          {message ? (
            <span className={message.tone === "error" ? "text-red-700" : "text-ink"}>{message.text}</span>
          ) : formState.isDirty ? (
            <span className="text-mute">Unsaved changes</span>
          ) : null}
        </span>
      </div>
    </form>
  );
}
