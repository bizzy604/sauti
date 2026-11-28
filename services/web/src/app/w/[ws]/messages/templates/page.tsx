"use client";
import { AppHeader, SmsUnitsPill } from "@/components/shell";
import { Forbidden } from "@/components/ui";
import { useSession } from "@/lib/session";
import { Templates } from "@/features/messages/TemplatesView";

export default function TemplatesPage() {
  const s = useSession();
  return (
    <>
      <AppHeader actions={<SmsUnitsPill />} />
      {s.can("messages.read") ? <Templates /> : <Forbidden what="WhatsApp templates" />}
    </>
  );
}
