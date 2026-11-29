import { BottomNav, Rail } from "@/components/shell";
import { SessionProvider } from "@/lib/session";

export default async function WorkspaceLayout({ children, params }: LayoutProps<"/w/[ws]">) {
  const { ws } = await params;
  return (
    <SessionProvider slug={ws}>
      <div style={{ minHeight: "100vh", display: "flex" }}>
        <Rail />
        <main className="app-main" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>{children}</main>
        <BottomNav />
      </div>
    </SessionProvider>
  );
}
