import type { Metadata, Viewport } from "next";
import { SessionProvider } from "@/lib/session";
import { MobileShell } from "@/features/mobile/MobileKit";
import { PwaRuntime } from "@/features/mobile/PwaKit";

/** PWA (03 §9.11, D-06): manifest scoped to /m/ (static file, so the workspace app never gets an install prompt). */
export const metadata: Metadata = {
  title: "Sauti — Candidate",
  manifest: "/m/manifest.webmanifest",
  icons: { icon: [{ url: "/m/icons/icon-192.png", sizes: "192x192", type: "image/png" }], apple: [{ url: "/m/icons/apple-touch-icon.png", sizes: "180x180" }] },
  appleWebApp: { capable: true, title: "Sauti", statusBarStyle: "black-translucent" },
};
export const viewport: Viewport = { themeColor: "#0A3F2A", viewportFit: "cover", width: "device-width", initialScale: 1 };

export default async function MobileLayout({ children, params }: LayoutProps<"/m/[ws]">) {
  const { ws } = await params;
  return (
    <SessionProvider slug={ws}>
      <PwaRuntime />
      <MobileShell>{children}</MobileShell>
    </SessionProvider>
  );
}
