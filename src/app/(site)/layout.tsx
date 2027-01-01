import { MotionConfig } from "motion/react";
import { Header } from "@/components/site/header";
import { Footer } from "@/components/site/footer";
import { getProfile, getSettings } from "@/lib/data";

export default async function SiteLayout({ children }: LayoutProps<"/">) {
  const [settings, profile] = await Promise.all([getSettings(), getProfile()]);
  return (
    <MotionConfig reducedMotion="user">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-paper focus:px-3 focus:py-2 focus:text-[13px]"
      >
        Skip to content
      </a>
      <div id="top" tabIndex={-1} className="outline-none" />
      <Header
        wordmark={settings.wordmark}
        logo={settings.logo}
        email={profile.email}
        phone={profile.phone}
        location={profile.location}
      />
      <main id="content">{children}</main>
      <Footer profile={profile} settings={settings} />
    </MotionConfig>
  );
}
