"use client";
import Link from "next/link";
import { AuthCard } from "@/features/auth/AuthCard";

/** /start: signed-in user with no workspaces (Flow 8.1). The wizard itself lives in Settings → Campaigns. */
export default function StartPage() {
  return (
    <AuthCard eyebrow="Welcome to Sauti" title="Set up your first campaign"
      sub="You're not a member of any workspace yet. Create a campaign for the seat you're contesting, or an office workspace if you already hold one.">
      <Link href="/w/ekusi-senate-2027/settings?section=campaigns&new=1" className="btn btn-primary btn-lg">＋ Set up a campaign</Link>
      <Link href="/w/ekusi-senate-2027/settings?section=campaigns&office=1" className="btn btn-secondary btn-lg">Set up an office workspace</Link>
      <div style={{ fontSize: 12, color: "var(--faint)", lineHeight: 1.5 }}>Office workspaces are for sitting officials: casework (Constituent CRM) between elections. An official campaigning for re-election can have both.</div>
    </AuthCard>
  );
}
