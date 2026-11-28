import { redirect } from "next/navigation";
import { WORKSPACES } from "@/mocks/fixtures";

export default async function WorkspaceHome({ params }: PageProps<"/w/[ws]">) {
  const { ws } = await params;
  const w = WORKSPACES.find((x) => x.slug === ws);
  redirect(`/w/${ws}/${w?.kind === "OFFICE" ? "crm" : "overview"}`);
}
