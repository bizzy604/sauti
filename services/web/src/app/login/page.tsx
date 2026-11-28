"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { AuthCard, ErrorLine } from "@/features/auth/AuthCard";
import { clearSessionCookie, setSessionCookie } from "@/features/auth/session-cookie";
import { safeNext } from "@/features/auth/guard";
import { Field } from "@/components/ui";

function Login() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Visiting /login means signed out (the account menu's Sign out links here).
  useEffect(() => { clearSessionCookie(); }, []);
  const next = safeNext(params.get("next"));
  const ready = email.trim().length > 3 && password.length > 0;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready) return;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { setErr("Enter a valid email address."); return; }
    setBusy(true);
    // Mock BFF: roles in the 2FA list are stepped up (02 §7.3); "2fa" in the email simulates that here.
    if (email.includes("2fa")) { router.push(`/login/2fa?next=${encodeURIComponent(next)}`); return; }
    setSessionCookie();
    router.push(next);
  }

  return (
    <AuthCard eyebrow="Sign in" title="Karibu tena." sub="Sign in to your campaign workspace."
      foot={<>No account yet? Ask your campaign owner for an invite.</>}>
      <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <Field label="Email"><input className="input" type="email" autoComplete="email" autoFocus value={email} onChange={(e) => { setEmail(e.target.value); setErr(null); }} placeholder="name@campaign.co.ke" /></Field>
        <Field label="Password"><input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {err && <ErrorLine>{err}</ErrorLine>}
        <button className="btn btn-primary btn-lg" type="submit" disabled={!ready || busy}>{ready ? (busy ? "Signing in…" : "Sign in") : "Enter email & password"}</button>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5 }}>
          <Link href="/forgot" style={{ color: "var(--green-700)", fontWeight: 600, textDecoration: "none" }}>Forgot password?</Link>
          <span className="mono" style={{ fontSize: 10, color: "var(--faint)" }}>DEV MOCK · ANY PASSWORD</span>
        </div>
      </form>
    </AuthCard>
  );
}

export default function LoginPage() {
  return <Suspense><Login /></Suspense>;
}
