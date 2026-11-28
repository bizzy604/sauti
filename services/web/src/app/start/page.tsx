"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { PLANS } from "@sauti/provisioning";
import { AuthCard } from "@/features/auth/AuthCard";
import { CreateWizard, OfficeModal } from "@/features/settings/Campaigns";
import { useStore } from "@/mocks/store";

/**
 * /start (Flow 8.1): an account the user owns that has no workspace yet. Runs the Create Campaign wizard
 * (or office set-up) for THAT account, so a freshly provisioned candidate never borrows another account.
 */
function Start() {
  const router = useRouter();
  const wanted = useSearchParams().get("account");
  const accounts = useStore((st) => st.accounts).filter((a) => a.accountRole === "ACCOUNT_OWNER" || a.accountRole === "ACCOUNT_ADMIN");
  const workspaces = useStore((st) => st.workspaces);
  const account = accounts.find((a) => a.id === wanted) ?? accounts.find((a) => !workspaces.some((w) => w.accountId === a.id)) ?? accounts[0];
  const [mode, setMode] = useState<"campaign" | "office" | null>(null);

  if (!account) {
    return (
      <AuthCard eyebrow="Welcome to Sauti" title="No account yet"
        sub="Sauti accounts are set up by the Sauti team. If you were invited, open the link in your invite email or SMS. To join someone's campaign, ask its owner to invite you.">
        <Link href="/login" className="btn btn-secondary btn-lg">Back to sign in</Link>
      </AuthCard>
    );
  }
  const own = workspaces.filter((w) => w.accountId === account.id);
  const ref = { id: account.id, candidateName: account.name };
  return (
    <AuthCard eyebrow={`${account.name} · ${PLANS[account.plan].label} plan`} title={own.length ? "Add another workspace" : "Set up your first campaign"}
      sub="Create a campaign for the seat you're contesting, or an office workspace if you already hold one. Each workspace is isolated: its supporters, money and field data never mix with another.">
      {PLANS[account.plan].campaigns > 0 && <button className="btn btn-primary btn-lg" onClick={() => setMode("campaign")}>＋ Set up a campaign</button>}
      <button className="btn btn-secondary btn-lg" onClick={() => setMode("office")}>Set up an office workspace</button>
      {own.length > 0 && (
        <div style={{ fontSize: 12.5 }}>
          <div className="eyebrow" style={{ marginBottom: 6 }}>Your workspaces</div>
          {own.map((w) => <Link key={w.id} href={`/w/${w.slug}/${w.kind === "OFFICE" ? "crm" : "overview"}`} style={{ display: "block", padding: "4px 0", color: "var(--green-700)", fontWeight: 600, textDecoration: "none" }}>{w.name} →</Link>)}
        </div>
      )}
      <div style={{ fontSize: 12, color: "var(--faint)", lineHeight: 1.5 }}>Office workspaces are for sitting officials: casework (Constituent CRM) between elections. An official campaigning for re-election can have both.</div>
      {mode === "campaign" && <CreateWizard account={ref} onClose={() => setMode(null)} />}
      {mode === "office" && <OfficeModal account={ref} onClose={() => setMode(null)} onCreated={(w) => router.push(`/w/${w.slug}/crm`)} />}
    </AuthCard>
  );
}

export default function StartPage() {
  return <Suspense><Start /></Suspense>;
}
