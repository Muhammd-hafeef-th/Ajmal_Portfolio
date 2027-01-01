import type { Metadata, Viewport } from "next";
import { Inter_Tight } from "next/font/google";
import { connection } from "next/server";
import { getSettings, getShowcase } from "@/lib/data";
import { defaultSettings } from "@/lib/defaults";
import { siteUrl } from "@/lib/env";
import { assetUrl } from "@/lib/media";
import "./globals.css";

const interTight = Inter_Tight({
  variable: "--font-inter-tight",
  subsets: ["latin"],
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSettings().catch(() => defaultSettings);
  const favicon = settings.favicon ? assetUrl(settings.favicon.url, 64) : undefined;
  // The sharing image, or else the first showcase photograph.
  const share = settings.heroImage ?? (await getShowcase().catch(() => []))[0]?.image ?? null;
  const og = share ? assetUrl(share.url, 1200) : undefined;
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: settings.siteTitle, template: `%s — ${settings.wordmark}` },
    description: settings.seoDescription,
    icons: favicon ? { icon: favicon, apple: favicon } : { icon: "/icon.svg" },
    openGraph: {
      type: "website",
      siteName: settings.siteTitle,
      title: settings.siteTitle,
      description: settings.seoDescription,
      images: og ? [{ url: og }] : undefined,
    },
    twitter: { card: "summary_large_image" },
  };
}

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  // Lets the layout use the full iPhone screen; .frame and the footer pad for safe areas.
  viewportFit: "cover",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Content lives in the database, so every page renders at request time
  // (reads are cached and invalidated on publish). This also means the build
  // never needs a database connection.
  await connection();
  return (
    <html lang="en" className={interTight.variable}>
      <body>{children}</body>
    </html>
  );
}
