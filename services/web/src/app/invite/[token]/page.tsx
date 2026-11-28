"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthCard } from "@/features/auth/AuthCard";
import { SetPassword } from "@/features/auth/SetPassword";
import { setSessionCookie } from "@/features/auth/session-cookie";
import { Field } from "@/components/ui";

export default function InvitePage() {
  const router = useRouter();
  const [name, setName] = useState("");
  return (
    <AuthCard eyebrow="You're invited" title="Join Ekusi Lore — Senate 2027"
      sub={<>Akiru Lokol invited you as <span className="badge b-green">MANAGER</span>. Set your name and a password to accept. The invite expires 7 days after it was sent.</>}>
      <SetPassword cta="Accept invite" blocked={name.trim() ? null : "Add your name"}
        before={<Field label="Your full name"><input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Joyce Madara" /></Field>}
        onDone={() => { setSessionCookie(); router.push("/w/ekusi-senate-2027/overview"); }} />
    </AuthCard>
  );
}
