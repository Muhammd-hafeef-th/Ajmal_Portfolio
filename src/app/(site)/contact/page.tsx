import type { Metadata } from "next";
import { LabelRow } from "@/components/site/bits";
import { ArrowUpRight } from "@/components/site/icons";
import { getProfile } from "@/lib/data";
import { displayUrl, telHref, whatsappHref } from "@/lib/format";

export const metadata: Metadata = {
  title: "Contact",
  description: "Get in touch about interior design and 3D visualisation projects.",
  alternates: { canonical: "/contact" },
};

export default async function ContactPage() {
  const p = await getProfile();

  const rows = [
    p.email && { label: "Email", value: p.email, href: `mailto:${p.email}` },
    p.phone && { label: "Phone", value: p.phone, href: telHref(p.phone) },
    p.whatsapp && { label: "WhatsApp", value: p.whatsapp, href: whatsappHref(p.whatsapp), external: true },
    p.location && {
      label: "Studio",
      value: p.location,
      href: `https://maps.google.com/?q=${encodeURIComponent(p.location)}`,
      external: true,
    },
    p.behance && { label: "Behance", value: displayUrl(p.behance), href: p.behance, external: true },
    p.linkedin && { label: "LinkedIn", value: p.name, href: p.linkedin, external: true },
    p.instagram && { label: "Instagram", value: displayUrl(p.instagram), href: p.instagram, external: true },
  ].filter(Boolean) as { label: string; value: string; href: string; external?: boolean }[];

  return (
    <section className="frame pt-3 md:pt-8">
      <LabelRow left="Contact" right={p.location} className="animate-[fade_0.9s_var(--ease-calm)_both]" />
      <h1 className="display mt-3 animate-[rise_1.1s_var(--ease-calm)_both] text-[clamp(52px,17vw,96px)] md:mt-6 md:text-[10.4vw] min-[1680px]:text-[174px]">
        Get in touch.
      </h1>

      <div className="grid-12 mt-10 md:mt-28">
        <p className="lead col-span-12 mb-9 max-w-[26ch] md:col-span-4 md:mb-0">
          For new projects, collaborations or visualisation work.
        </p>
        <ul className="col-span-12 animate-[fade_1.2s_var(--ease-calm)_0.2s_both] md:col-span-7 md:col-start-6 lg:col-span-6 lg:col-start-7">
          {rows.map((r) => (
            <li key={r.label} className="border-t border-line last:border-b">
              <a
                href={r.href}
                {...(r.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                className="group flex items-center justify-between gap-5 py-4 md:items-baseline md:gap-6 md:py-5"
              >
                {/* Phones: label above value, so long addresses can wrap. */}
                <span className="meta hidden w-24 shrink-0 text-mute md:block">{r.label}</span>
                <span className="min-w-0 flex-1 md:truncate md:text-right">
                  <span className="meta block text-mute md:hidden">{r.label}</span>
                  <span className="mt-0.5 block text-[17px] leading-snug tracking-[-0.01em] [overflow-wrap:anywhere] md:mt-0 md:inline md:text-[20px]">
                    <span className="link">{r.value}</span>
                  </span>
                </span>
                <span aria-hidden className="text-[15px] text-mute transition-colors group-hover:text-ink md:text-[14px]">
                  <ArrowUpRight size={12} />
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
