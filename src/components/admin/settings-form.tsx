"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { changePassword, saveSettings } from "@/actions/site";
import { passwordSchema, settingsSchema, type SettingsInput } from "@/lib/validation";
import { SingleImageField } from "./media-fields";
import { Button, Field, Input, Panel, SaveBar, Textarea } from "./ui";

export function SettingsForm({ settings }: { settings: SettingsInput }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const form = useForm<SettingsInput>({ resolver: zodResolver(settingsSchema), defaultValues: settings });
  const { register, control, handleSubmit, formState } = form;
  const errors = formState.errors;

  const onSubmit = handleSubmit(
    (values) => {
      setMessage(null);
      start(async () => {
        const res = await saveSettings(values);
        if (!res.ok) return setMessage({ tone: "error", text: res.error });
        form.reset(values);
        setMessage({ tone: "success", text: "Settings saved and published." });
        router.refresh();
      });
    },
    () => setMessage({ tone: "error", text: "Please check the highlighted fields." }),
  );

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-10">
      <Panel title="Showcase introduction" description="The short text that opens the project showcase, and the image used when the site is shared.">
        <Field
          label="Introduction"
          hint="A sentence or two, shown beside the Selected work heading below the opening."
          error={errors.heroIntro?.message}
        >
          <Textarea {...register("heroIntro")} rows={3} />
        </Field>
        <Controller
          control={control}
          name="heroImage"
          render={({ field }) => (
            <SingleImageField
              label="Sharing image (optional)"
              ratio="16 / 9"
              value={field.value}
              onChange={field.onChange}
              hint="Shown when the site is shared on social media. Without one, the first showcase photograph is used."
            />
          )}
        />
      </Panel>

      <Panel title="Identity" description="Wordmark, logo and browser icon.">
        <Field label="Wordmark" hint="Shown at the top left when no logo is uploaded." error={errors.wordmark?.message}>
          <Input {...register("wordmark")} aria-invalid={!!errors.wordmark} />
        </Field>
        <div className="grid gap-6 sm:grid-cols-2">
          <Controller
            control={control}
            name="logo"
            render={({ field }) => (
              <SingleImageField label="Logo (optional)" ratio="3 / 1" contain value={field.value} onChange={field.onChange} hint="A dark logo on a transparent background (PNG)." />
            )}
          />
          <Controller
            control={control}
            name="favicon"
            render={({ field }) => (
              <SingleImageField label="Favicon" ratio="1 / 1" contain value={field.value} onChange={field.onChange} hint="A square image, 512×512px." />
            )}
          />
        </div>
      </Panel>

      <Panel title="Search & sharing" description="How the website appears in Google and when shared.">
        <Field label="Website title" error={errors.siteTitle?.message}>
          <Input {...register("siteTitle")} aria-invalid={!!errors.siteTitle} />
        </Field>
        <Field label="SEO description" hint="Around 150 characters." error={errors.seoDescription?.message}>
          <Textarea {...register("seoDescription")} rows={3} />
        </Field>
      </Panel>

      <Panel title="Footer">
        <Field label="Footer note" error={errors.footerNote?.message}>
          <Input {...register("footerNote")} />
        </Field>
        <Field label="Copyright name" hint="Shown as © year name." error={errors.copyright?.message}>
          <Input {...register("copyright")} />
        </Field>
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
          {pending ? "Saving…" : "Save settings"}
        </Button>
      </SaveBar>
    </form>
  );
}

export function PasswordForm() {
  const [values, setValues] = useState({ current: "", next: "", confirm: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();

  const set = (k: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setValues((v) => ({ ...v, [k]: e.target.value }));

  return (
    <form
      noValidate
      className="max-w-md space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        setMessage("");
        const parsed = passwordSchema.safeParse(values);
        if (!parsed.success) {
          setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
          return;
        }
        setErrors({});
        start(async () => {
          const res = await changePassword(values);
          if (!res.ok) {
            setErrors(res.fieldErrors ?? {});
            setMessage(res.error);
            return;
          }
          setValues({ current: "", next: "", confirm: "" });
          setMessage("Password changed.");
        });
      }}
    >
      <Field label="Current password" error={errors.current}>
        <Input type="password" autoComplete="current-password" value={values.current} onChange={set("current")} />
      </Field>
      <Field label="New password" hint="At least 10 characters." error={errors.next}>
        <Input type="password" autoComplete="new-password" value={values.next} onChange={set("next")} />
      </Field>
      <Field label="Confirm new password" error={errors.confirm}>
        <Input type="password" autoComplete="new-password" value={values.confirm} onChange={set("confirm")} />
      </Field>
      <div className="flex items-center gap-4">
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Saving…" : "Change password"}
        </Button>
        <span className="text-[13px] text-mute" role="status">
          {message}
        </span>
      </div>
    </form>
  );
}
