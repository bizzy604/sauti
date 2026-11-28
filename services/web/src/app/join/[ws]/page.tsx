import { notFound } from "next/navigation";
import { WORKSPACES } from "@/mocks/fixtures";
import { JoinForm } from "@/features/auth/JoinForm";

/** Public opt-in form (F-19). Server page: resolves the workspace, renders the client form. */
export default async function JoinPage({ params }: PageProps<"/join/[ws]">) {
  const { ws } = await params;
  const w = WORKSPACES.find((x) => x.slug === ws && x.status === "ACTIVE");
  if (!w) notFound();
  return <JoinForm slug={w.slug} />;
}
