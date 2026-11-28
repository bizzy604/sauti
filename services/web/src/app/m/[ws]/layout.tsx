import type { Metadata, Viewport } from "next";
import { SessionProvider } from "@/lib/session";
import { MobileShell } from "@/features/mobile/MobileKit";

export const metadata: Metadata = { title: "Sauti — Candidate", appleWebApp: { capable: true, title: "Sauti", statusBarStyle: "black-translucent" } };
export const viewport: Viewport = { themeColor: "#0A3F2A", viewportFit: "cover", width: "device-width", initialScale: 1 };

export default async function MobileLayout({ children, params }: LayoutProps<"/m/[ws]">) {
  const { ws } = await params;
  return (
    <SessionProvider slug={ws}>
      <MobileShell>{children}</MobileShell>
    </SessionProvider>
  );
}
