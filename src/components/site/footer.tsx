import type { Profile, Settings } from "@/lib/types";
import { telHref, whatsappHref } from "@/lib/format";
import { BackToTop, HideOn } from "./footer-client";
import { ArrowUpRight } from "./icons";

type Row = { label: string; value: string; href: string; external?: boolean };

const ext = { target: "_blank", rel: "noopener noreferrer" } as const;

export function Footer({ profile, settings }: { profile: Profile; settings: Settings }) {
  const socials = [
    { label: "Behance", href: profile.behance },
    { label: "LinkedIn", href: profile.linkedin },
    { label: "Instagram", href: profile.instagram },
  ].filter((s) => s.href);

  const contact = [
    profile.email && { label: "Email", value: profile.email, href: `mailto:${profile.email}` },
    profile.phone && { label: "Phone", value: profile.phone, href: telHref(profile.phone) },
    profile.whatsapp && { label: "WhatsApp", value: profile.whatsapp, href: whatsappHref(profile.whatsapp), external: true },
  ].filter(Boolean) as Row[];

  const year = new Date().getFullYear();
  const copyright = `© ${year} ${settings.copyright || profile.name}`;

  return (
    <footer className="frame mt-24 md:mt-48">
      {/* Phones: a single column with a clear contact block. */}
      <div className="border-t border-line pt-10 pb-[max(24px,env(safe-area-inset-bottom))] md:hidden">
        <HideOn path="/contact">
          <p className="heading text-[40px]">Get in touch.</p>
          {contact.length > 0 && (
            <ul className="mt-7 border-t border-line">
              {contact.map((r) => (
                <li key={r.label} className="border-b border-line">
                  <a href={r.href} {...(r.external ? ext : {})} className="flex items-center justify-between gap-5 py-4">
                    <span className="min-w-0">
                      <span className="meta block text-mute">{r.label}</span>
                      <span className="mt-0.5 block text-[17px] leading-snug tracking-[-0.01em] [overflow-wrap:anywhere]">
                        {r.value}
                      </span>
                    </span>
                    <span aria-hidden className="text-[15px] text-mute">
                      <ArrowUpRight size={12} />
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          )}
          {socials.length > 0 && (
            <ul className="mt-8">
              {socials.map((s) => (
                <li key={s.label}>
                  <a href={s.href} {...ext} className="flex min-h-11 items-center justify-between text-[15px]">
                    {s.label}
                    <span aria-hidden className="text-mute">
                      <ArrowUpRight size={12} />
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </HideOn>

        {/* On /contact the page itself lists every link, so the footer starts here. */}
        <div className="mt-8 border-t border-line pt-6 text-[15px] leading-snug first:mt-0 first:border-t-0 first:pt-0">
          <p>{profile.name}</p>
          <p className="text-mute">{profile.title}</p>
          {profile.location && <p className="mt-3 text-mute">{profile.location}</p>}
          {settings.footerNote && <p className="mt-3 max-w-[34ch] text-[14px] text-mute">{settings.footerNote}</p>}
        </div>

        <div className="meta mt-8 flex items-center justify-between gap-4 text-mute">
          <span>{copyright}</span>
          <BackToTop className="-mr-1 px-1 text-ink" />
        </div>
      </div>

      {/* Desktop: the original four-column caption row. */}
      <div className="grid-12 meta hidden border-t border-line pt-7 pb-10 md:grid md:pb-14">
        <div className="col-span-3">
          <p>{profile.name}</p>
          <p className="text-mute">{profile.title}</p>
        </div>
        <div className="col-span-3">
          {profile.email && (
            <a href={`mailto:${profile.email}`} className="link">
              {profile.email}
            </a>
          )}
          {profile.phone && (
            <p>
              <a href={telHref(profile.phone)} className="link">
                {profile.phone}
              </a>
            </p>
          )}
        </div>
        <ul className="col-span-3">
          {socials.map((s) => (
            <li key={s.label}>
              <a href={s.href} {...ext} className="link">
                {s.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="col-span-3 text-right text-mute">
          {settings.footerNote && <p>{settings.footerNote}</p>}
          <p>{copyright}</p>
        </div>
      </div>
    </footer>
  );
}
