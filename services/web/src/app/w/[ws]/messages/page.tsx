"use client";
import { Suspense } from "react";
import { AppHeader, SmsUnitsPill } from "@/components/shell";
import { Forbidden } from "@/components/ui";
import { useSession } from "@/lib/session";
import { Composer } from "@/features/messages/Composer";
import { History } from "@/features/messages/History";

/** /w/[ws]/messages: composer with messages.send, else broadcast history (03 §9.3 gating). */
export default function MessagesPage() {
  const s = useSession();
  return (
    <>
      <AppHeader actions={<SmsUnitsPill />} />
      {!s.can("messages.read") ? <Forbidden what="Messages" /> : s.can("messages.send") ? <Suspense><Composer /></Suspense> : <History />}
    </>
  );
}
