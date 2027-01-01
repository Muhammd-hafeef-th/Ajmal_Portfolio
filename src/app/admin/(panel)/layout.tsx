import Link from "next/link";
import { ArrowUpRight } from "@/components/site/icons";
import { requireAdminPage } from "@/lib/auth-guard";
import { logout } from "@/actions/auth";
import { AdminNav } from "@/components/admin/admin-nav";
import { NavProgress } from "@/components/admin/nav-progress";

export default async function PanelLayout({ children }: LayoutProps<"/admin">) {
  const session = await requireAdminPage();
  return (
    <div className="flex min-h-svh flex-col">
      <NavProgress />
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 pt-5 md:px-10">
          <Link href="/admin" className="text-[13px] font-medium tracking-[0.12em]">
            ADMIN
          </Link>
          <div className="flex items-center gap-5 text-[13px]">
            <a href="/" target="_blank" rel="noopener noreferrer" className="hover:underline">
              View site <ArrowUpRight size={11} className="inline-block" />
            </a>
            <form action={logout}>
              <button type="submit" className="text-mute hover:text-ink" title={session.user?.email ?? undefined}>
                Sign out
              </button>
            </form>
          </div>
        </div>
        <div className="mx-auto max-w-5xl px-5 pt-3 md:px-10">
          <AdminNav />
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-8 md:px-10 md:py-12">{children}</main>
    </div>
  );
}
