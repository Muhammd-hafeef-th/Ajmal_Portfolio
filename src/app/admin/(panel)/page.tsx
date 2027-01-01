import Link from "next/link";
import { Img } from "@/components/ui/img";
import { PageTitle } from "@/components/admin/page-title";
import { Notice } from "@/components/admin/ui";
import { requireAdminPage } from "@/lib/auth-guard";
import { adminProjects, adminSettings } from "@/lib/admin-data";
import { cloudinaryEnabled, localUploadsEnabled } from "@/lib/env";
import { coverOf } from "@/lib/serialize";

export default async function DashboardPage() {
  await requireAdminPage();
  const [projects, settings] = await Promise.all([adminProjects(), adminSettings()]);
  const published = projects.filter((p) => p.status === "published").length;
  const recent = [...projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5);

  const stats = [
    { label: "Published", value: published, href: "/admin/projects" },
    { label: "Drafts", value: projects.length - published, href: "/admin/projects" },
    { label: "In the showcase", value: settings.heroProjects.length || "Auto", href: "/admin/settings#hero" },
    { label: "On homepage", value: settings.featuredProjectIds.length, href: "/admin/settings#homepage" },
  ];

  return (
    <>
      <PageTitle
        title="Dashboard"
        actions={
          <Link href="/admin/projects/new" className="bg-ink px-4 py-2.5 text-[13px] text-paper hover:bg-black">
            Add project
          </Link>
        }
      />

      {!cloudinaryEnabled && (
        <div className="mb-10">
          <Notice tone={localUploadsEnabled ? "info" : "error"}>
            {localUploadsEnabled
              ? "Cloudinary is not configured — uploads are saved to this computer for development only."
              : "Uploads are disabled: add the Cloudinary environment variables to enable image uploads."}
          </Notice>
        </div>
      )}

      <dl className="grid grid-cols-2 border-y border-line md:grid-cols-4">
        {stats.map((s, i) => (
          <Link
            key={s.label}
            href={s.href}
            className={`block py-5 hover:bg-soft md:px-5 ${i % 2 ? "pl-5" : ""} ${i > 0 ? "md:border-l md:border-line" : ""} ${i % 2 ? "border-l border-line" : ""} ${i > 1 ? "border-t border-line md:border-t-0" : ""}`}
          >
            <dt className="text-[12px] text-mute">{s.label}</dt>
            <dd className="heading mt-2 text-[36px]">{s.value}</dd>
          </Link>
        ))}
      </dl>

      <section className="mt-14">
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="text-[15px] font-medium">Recently edited</h2>
          <Link href="/admin/projects" className="text-[13px] hover:underline">
            All projects
          </Link>
        </div>
        <ul className="divide-y divide-line border-y border-line">
          {recent.map((p) => {
            const cover = coverOf(p);
            return (
              <li key={p.id}>
                <Link href={`/admin/projects/${p.id}`} className="flex items-center gap-4 py-3 hover:bg-soft">
                  <span className="relative h-12 w-16 shrink-0 overflow-hidden bg-soft">
                    {cover && <Img src={cover.url} alt="" fill sizes="64px" className="object-cover" />}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{p.title}</span>
                  <span className="text-[12px] text-mute">{p.status === "published" ? "Published" : "Draft"}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mt-14 grid gap-4 sm:grid-cols-3">
        {[
          { href: "/admin/projects/new", title: "Add a project", text: "Upload images and publish a new project." },
          { href: "/admin/profile", title: "Edit profile", text: "Portrait, biography, experience and contact details." },
          { href: "/admin/settings", title: "Website settings", text: "Opening text, project showcase, SEO and footer." },
        ].map((l) => (
          <Link key={l.href} href={l.href} className="border border-line p-5 hover:border-ink">
            <span className="block text-[14px]">{l.title} →</span>
            <span className="mt-1 block text-[12px] text-mute">{l.text}</span>
          </Link>
        ))}
      </section>
    </>
  );
}
