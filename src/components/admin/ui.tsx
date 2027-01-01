"use client";

import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

export const inputCls =
  "w-full border border-line bg-paper px-3 py-2.5 text-[15px] leading-snug outline-none transition-colors placeholder:text-mute/60 focus:border-ink md:text-[14px] aria-[invalid=true]:border-red-700";

export function Field({
  label,
  hint,
  error,
  children,
  className = "",
}: {
  label: string;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-[12px] text-mute">{label}</span>
      {children}
      {error ? (
        <span className="mt-1 block text-[12px] text-red-700">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-[12px] text-mute">{hint}</span>
      ) : null}
    </label>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className = "", ...props },
  ref,
) {
  return <input ref={ref} className={`${inputCls} ${className}`} {...props} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className = "", rows = 4, ...props }, ref) {
    return <textarea ref={ref} rows={rows} className={`${inputCls} resize-y ${className}`} {...props} />;
  },
);

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className = "", children, ...props },
  ref,
) {
  return (
    <select ref={ref} className={`${inputCls} appearance-none bg-[length:10px] bg-[right_12px_center] bg-no-repeat pr-8 ${className}`} style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%23111' stroke-width='1.2'/%3E%3C/svg%3E\")" }} {...props}>
      {children}
    </select>
  );
});

type Variant = "primary" | "secondary" | "ghost" | "danger";
const variants: Record<Variant, string> = {
  primary: "bg-ink text-paper hover:bg-black disabled:bg-mute",
  secondary: "border border-line bg-paper text-ink hover:border-ink",
  ghost: "text-ink hover:underline underline-offset-4",
  danger: "text-red-700 hover:underline underline-offset-4",
};

export function Button({
  variant = "primary",
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const pad = variant === "ghost" || variant === "danger" ? "px-1 py-2" : "px-4 py-2.5";
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 text-[13px] leading-none transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${pad} ${variants[variant]} ${className}`}
      {...props}
    />
  );
}

export function Panel({
  title,
  description,
  children,
  aside,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <section className="grid gap-6 border-t border-line pt-6 md:grid-cols-[220px_1fr] md:gap-10">
      <div>
        <h2 className="text-[15px] font-medium tracking-[-0.01em]">{title}</h2>
        {description && <p className="mt-1 text-[13px] leading-relaxed text-mute">{description}</p>}
        {aside}
      </div>
      <div className="min-w-0 space-y-5">{children}</div>
    </section>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "error" | "success"; children: ReactNode }) {
  const cls =
    tone === "error"
      ? "border-red-200 bg-red-50 text-red-800"
      : tone === "success"
        ? "border-line bg-soft text-ink"
        : "border-line bg-soft text-mute";
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`border px-4 py-3 text-[13px] ${cls}`}>
      {children}
    </div>
  );
}

export function Progress({ value }: { value: number }) {
  return (
    <div className="h-[2px] w-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
      <div className="h-full bg-ink transition-[width] duration-200" style={{ width: `${Math.round(value * 100)}%` }} />
    </div>
  );
}

/** Sticky save bar for long forms (useful on phones). */
export function SaveBar({ children, message }: { children: ReactNode; message?: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-20 -mx-5 mt-10 flex flex-wrap items-center justify-end gap-3 border-t border-line bg-paper/95 px-5 py-3 backdrop-blur md:-mx-10 md:px-10">
      <div className="mr-auto text-[13px] text-mute">{message}</div>
      {children}
    </div>
  );
}
