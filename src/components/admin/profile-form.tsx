"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { saveProfile } from "@/actions/site";
import { profileSchema, type ProfileInput } from "@/lib/validation";
import type { Profile } from "@/lib/types";
import { PdfField, SingleImageField } from "./media-fields";
import { Button, Field, Input, Panel, SaveBar, Textarea } from "./ui";

/** A textarea where each line is one list item. */
function LinesField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string[];
  onChange: (v: string[]) => void;
}) {
  const [text, setText] = useState(value.join("\n"));
  return (
    <Field label={label} hint="One per line">
      <Textarea
        rows={Math.max(4, Math.min(12, value.length + 1))}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          onChange(e.target.value.split("\n").map((s) => s.trim()).filter(Boolean));
        }}
      />
    </Field>
  );
}

function RowControls({
  index,
  count,
  onMove,
  onRemove,
}: {
  index: number;
  count: number;
  onMove: (from: number, to: number) => void;
  onRemove: () => void;
}) {
  return (
    <div className="flex items-center gap-3 text-[12px]">
      <button type="button" disabled={index === 0} className="text-mute hover:text-ink disabled:opacity-30" onClick={() => onMove(index, index - 1)} aria-label="Move up">
        ↑
      </button>
      <button type="button" disabled={index === count - 1} className="text-mute hover:text-ink disabled:opacity-30" onClick={() => onMove(index, index + 1)} aria-label="Move down">
        ↓
      </button>
      <button type="button" className="text-red-700 hover:underline" onClick={onRemove}>
        Remove
      </button>
    </div>
  );
}

export function ProfileForm({ profile }: { profile: Profile }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  const form = useForm<ProfileInput>({ resolver: zodResolver(profileSchema), defaultValues: profile });
  const { register, control, handleSubmit, formState, setError } = form;
  const errors = formState.errors;
  const experience = useFieldArray({ control, name: "experience" });
  const education = useFieldArray({ control, name: "education" });

  const onSubmit = handleSubmit(
    (values) => {
      setMessage(null);
      start(async () => {
        const res = await saveProfile(values);
        if (!res.ok) {
          for (const [k, v] of Object.entries(res.fieldErrors ?? {})) setError(k as keyof ProfileInput, { message: v });
          return setMessage({ tone: "error", text: res.error });
        }
        form.reset(values);
        setMessage({ tone: "success", text: "Profile saved and published." });
        router.refresh();
      });
    },
    () => setMessage({ tone: "error", text: "Please check the highlighted fields." }),
  );

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-10">
      <Panel title="Introduction" description="Your name and how you introduce yourself across the website.">
        <Controller
          control={control}
          name="portrait"
          render={({ field }) => (
            <SingleImageField label="Portrait" ratio="4 / 5" value={field.value} onChange={field.onChange} hint="A vertical photograph works best." />
          )}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Name" error={errors.name?.message}>
            <Input {...register("name")} aria-invalid={!!errors.name} />
          </Field>
          <Field label="Professional title" error={errors.title?.message}>
            <Input {...register("title")} />
          </Field>
          <Field label="Location" error={errors.location?.message}>
            <Input {...register("location")} />
          </Field>
        </div>
        <Field label="Short introduction" hint="Shown on the homepage next to your portrait." error={errors.intro?.message}>
          <Textarea {...register("intro")} rows={3} />
        </Field>
        <Field label="Biography" hint="The opening paragraph on the About page." error={errors.bio?.message}>
          <Textarea {...register("bio")} rows={4} />
        </Field>
        <Field label="Professional background" error={errors.background?.message}>
          <Textarea {...register("background")} rows={5} />
        </Field>
        <Field label="Design philosophy" error={errors.philosophy?.message}>
          <Textarea {...register("philosophy")} rows={3} />
        </Field>
      </Panel>

      <Panel title="Experience" description="Most recent first. Use the arrows to reorder.">
        {experience.fields.map((f, i) => (
          <div key={f.id} className="space-y-4 border border-line p-4">
            <div className="flex items-center justify-between">
              <span className="text-[12px] text-mute">{String(i + 1).padStart(2, "0")}</span>
              <RowControls index={i} count={experience.fields.length} onMove={experience.move} onRemove={() => experience.remove(i)} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Role" error={errors.experience?.[i]?.role?.message}>
                <Input {...register(`experience.${i}.role`)} />
              </Field>
              <Field label="Company">
                <Input {...register(`experience.${i}.company`)} />
              </Field>
              <Field label="Location">
                <Input {...register(`experience.${i}.location`)} />
              </Field>
              <Field label="Period">
                <Input {...register(`experience.${i}.period`)} placeholder="2024 — Present" />
              </Field>
            </div>
            <Field label="Summary">
              <Textarea {...register(`experience.${i}.summary`)} rows={2} />
            </Field>
          </div>
        ))}
        <Button variant="secondary" onClick={() => experience.append({ role: "", company: "", location: "", period: "", summary: "" })}>
          Add experience
        </Button>
      </Panel>

      <Panel title="Education">
        {education.fields.map((f, i) => (
          <div key={f.id} className="space-y-4 border border-line p-4">
            <div className="flex justify-end">
              <RowControls index={i} count={education.fields.length} onMove={education.move} onRemove={() => education.remove(i)} />
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Degree" error={errors.education?.[i]?.degree?.message}>
                <Input {...register(`education.${i}.degree`)} />
              </Field>
              <Field label="Institution">
                <Input {...register(`education.${i}.institution`)} />
              </Field>
              <Field label="Period">
                <Input {...register(`education.${i}.period`)} />
              </Field>
            </div>
          </div>
        ))}
        <Button variant="secondary" onClick={() => education.append({ degree: "", institution: "", period: "" })}>
          Add education
        </Button>
      </Panel>

      <Panel title="Skills" description="Simple lists shown on the About page.">
        <div className="grid gap-5 md:grid-cols-3">
          <Controller control={control} name="software" render={({ field }) => <LinesField label="Software" value={field.value} onChange={field.onChange} />} />
          <Controller control={control} name="skills" render={({ field }) => <LinesField label="Expertise" value={field.value} onChange={field.onChange} />} />
          <Controller control={control} name="languages" render={({ field }) => <LinesField label="Languages" value={field.value} onChange={field.onChange} />} />
        </div>
        <Controller control={control} name="cv" render={({ field }) => <PdfField label="CV (PDF)" value={field.value} onChange={field.onChange} />} />
      </Panel>

      <Panel title="Contact" description="Shown on the Contact page and in the footer. Leave a field empty to hide it.">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Email" error={errors.email?.message}>
            <Input type="email" {...register("email")} aria-invalid={!!errors.email} />
          </Field>
          <Field label="Phone" error={errors.phone?.message}>
            <Input type="tel" {...register("phone")} />
          </Field>
          <Field label="WhatsApp number" hint="With country code, e.g. +971 50 000 0000" error={errors.whatsapp?.message}>
            <Input type="tel" {...register("whatsapp")} />
          </Field>
          <Field label="Behance URL" error={errors.behance?.message}>
            <Input type="url" {...register("behance")} aria-invalid={!!errors.behance} />
          </Field>
          <Field label="LinkedIn URL" error={errors.linkedin?.message}>
            <Input type="url" {...register("linkedin")} aria-invalid={!!errors.linkedin} />
          </Field>
          <Field label="Instagram URL" error={errors.instagram?.message}>
            <Input type="url" {...register("instagram")} aria-invalid={!!errors.instagram} />
          </Field>
        </div>
      </Panel>

      <SaveBar
        message={
          message ? (
            <span className={message.tone === "error" ? "text-red-700" : "text-ink"}>{message.text}</span>
          ) : formState.isDirty ? (
            "Unsaved changes"
          ) : null
        }
      >
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save profile"}
        </Button>
      </SaveBar>
    </form>
  );
}
