"use client";
import { useParams } from "next/navigation";
import { AppHeader, SmsUnitsPill } from "@/components/shell";
import { Forbidden } from "@/components/ui";
import { useSession } from "@/lib/session";
import { Report } from "@/features/messages/ReportView";

export default function BroadcastReportPage() {
  const s = useSession();
  const { broadcastId } = useParams<{ broadcastId: string }>();
  return (
    <>
      <AppHeader actions={<SmsUnitsPill />} />
      {s.can("messages.read") ? <Report id={broadcastId} /> : <Forbidden what="broadcast reports" />}
    </>
  );
}
