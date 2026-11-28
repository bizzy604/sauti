"use client";
import { Suspense } from "react";
import { Forbidden } from "@/components/ui";
import { AgentsScreen } from "@/features/agents/AgentsScreen";
import { useSession } from "@/lib/session";

export default function AgentsPage() {
  const s = useSession();
  if (!s.can("fieldops.read")) return <Forbidden what="Agents" />;
  return <Suspense fallback={null}><AgentsScreen /></Suspense>;
}
