"use client";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { formatDisplay } from "@sauti/phone-ke";
import { INVITE_ERRORS, PLANS } from "@sauti/provisioning";
import { AuthCard, ErrorLine } from "@/features/auth/AuthCard";
import { SetPassword } from "@/features/auth/SetPassword";
import { setSessionCookie } from "@/features/auth/session-cookie";
import { acceptAccountInvite, checkAccountInvite, isAccountInviteToken } from "@/features/auth/account-invite";
import { Field } from "@/components/ui";
import { kes, n } from "@/lib/format";

/**
 * /invite/[token]. Two kinds of invite land here:
 * - ACCOUNT invite from Sauti staff (admin console, F-20): the invitee becomes the account owner, enrols 2FA
 *   (ACCOUNT_OWNER is in the 2FA list, 02 §7.3) and goes to /start to create the first workspace.
 * - WORKSPACE invite from a campaign owner (Settings → Team): joins that workspace with its role.
 */
export default function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const raw = decodeURIComponent(token ?? "");
  return isAccountInviteToken(raw) ? <AccountInvite token={raw} /> : <WorkspaceInvite />;
}

function AccountInvite({ token }: { token: string }) {
  const router = useRouter();
  const check = checkAccountInvite(token);
  const [name, setName] = useState(check.ok ? check.invite.ownerName : "");
  if (!check.ok) {
    return (
      <AuthCard eyebrow="Invite problem" title="This invite can't be used" sub={INVITE_ERRORS[check.reason]}>
        <ErrorLine>Sauti support: support@sauti.co.ke · +254 20 765 4321</ErrorLine>
      </AuthCard>
    );
  }
  const inv = check.invite;
  const plan = PLANS[inv.plan];
  return (
    <AuthCard eyebrow="Sauti account invite" title={`Karibu, ${inv.ownerName.split(" ")[0]}`}
      sub={<>Sauti has set up the <strong>{inv.accountName}</strong> account for you on the <span className="badge b-green">{plan.label.toUpperCase()} PLAN</span>. You&apos;ll be its owner: you create campaigns and invite your team.</>}>
      <div className="card" style={{ padding: "12px 14px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 14px", fontSize: 12.5 }}>
        <span style={{ color: "var(--faint)" }}>Supporters up to</span><span className="mono" style={{ textAlign: "right" }}>{n(plan.contacts)}</span>
        <span style={{ color: "var(--faint)" }}>Team seats per workspace</span><span className="mono" style={{ textAlign: "right" }}>{plan.seats}</span>
        <span style={{ color: "var(--faint)" }}>SMS credit loaded</span><span className="mono" style={{ textAlign: "right" }}>{kes(inv.openingCreditCents)}</span>
        <span style={{ color: "var(--faint)" }}>Sign-in</span><span className="mono" style={{ textAlign: "right", overflow: "hidden", textOverflow: "ellipsis" }}>{inv.ownerContact.startsWith("+") ? formatDisplay(inv.ownerContact) : inv.ownerContact}</span>
      </div>
      <SetPassword cta="Accept & continue" blocked={name.trim() ? null : "Add your name"}
        before={<Field label="Your full name"><input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} /></Field>}
        onDone={() => {
          const account = acceptAccountInvite(inv);
          setSessionCookie();
          router.push(`/onboarding/2fa?next=${encodeURIComponent(`/start?account=${account.id}`)}`);
        }} />
      <div style={{ fontSize: 11.5, color: "var(--faint)" }}>Invited by {inv.invitedBy} · expires {new Date(inv.expiresAt).toLocaleDateString("en-KE", { day: "2-digit", month: "short", timeZone: "Africa/Nairobi" })}</div>
    </AuthCard>
  );
}

function WorkspaceInvite() {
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
