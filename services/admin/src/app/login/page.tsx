"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { Field } from "@sauti/ui";

/**
 * Staff sign-in: email + password, then TOTP (PLATFORM_ADMIN is in the 2FA list, 02 §7.3). Mock: any
 * @sauti.co.ke address and any password; code 000000 is the scripted wrong code.
 */
function Login() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [step, setStep] = useState<"creds" | "code">("creds");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  // visiting the sign-in page signs the console out
  useEffect(() => { document.cookie = "sauti_admin=; path=/; max-age=0"; }, []);

  const staffEmail = /^[^\s@]+@sauti\.co\.ke$/i.test(email.trim());
  function creds(e: FormEvent) {
    e.preventDefault();
    if (!staffEmail) { setErr("Use your @sauti.co.ke staff address. Candidates sign in at the campaign app."); return; }
    if (!pw) return;
    setErr(null); setStep("code");
  }
  function verify(e: FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) return;
    if (code === "000000") { setErr("That code didn't match. Codes change every 30 seconds."); return; }
    document.cookie = "sauti_admin=1; path=/; samesite=lax";
    router.push(next && next.startsWith("/") && !next.startsWith("//") ? next : "/accounts");
  }

  return (
    <div style={{ minHeight: "100vh", background: "var(--dark-bg)", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <div style={{ width: 420, maxWidth: "100%" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18, color: "var(--dark-text)" }}>
          <span className="serif" style={{ width: 42, height: 42, borderRadius: 10, background: "var(--green-900)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 23, color: "var(--cream-2)" }}>S</span>
          <span className="mono" style={{ fontSize: 10.5, letterSpacing: ".14em", color: "var(--dark-muted)" }}>SAUTI PLATFORM CONSOLE · STAFF ONLY</span>
        </div>
        <div className="card" style={{ padding: "26px 26px 22px", borderRadius: 16 }}>
          <div className="eyebrow-lg" style={{ color: "var(--brick)" }}>{step === "creds" ? "Staff sign-in" : "Two-step verification"}</div>
          <h1 className="serif" style={{ fontWeight: 700, fontSize: 24, margin: "4px 0 0" }}>{step === "creds" ? "Sign in" : "Enter your code"}</h1>
          <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 6, lineHeight: 1.5 }}>
            {step === "creds" ? "Every action in the console is audited against your name." : "Open your authenticator app and enter the 6-digit code for the Sauti console."}
          </div>
          {step === "creds" ? (
            <form onSubmit={creds} style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 18 }}>
              <Field label="Staff email"><input className="input" type="email" autoFocus autoComplete="username" value={email} onChange={(e) => { setEmail(e.target.value); setErr(null); }} placeholder="name@sauti.co.ke" /></Field>
              <Field label="Password"><input className="input" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
              {err && <div role="alert" style={{ fontSize: 12.5, color: "var(--brick)", fontWeight: 600 }}>{err}</div>}
              <button className="btn btn-primary btn-lg" type="submit" disabled={!email || !pw}>{!email || !pw ? "Enter email & password" : "Continue"}</button>
            </form>
          ) : (
            <form onSubmit={verify} style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 18 }}>
              <Field label="6-digit code">
                <input className="input mono" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, "")); setErr(null); }}
                  placeholder="123456" style={{ fontSize: 20, letterSpacing: ".3em", textAlign: "center" }} />
              </Field>
              {err && <div role="alert" style={{ fontSize: 12.5, color: "var(--brick)", fontWeight: 600 }}>{err}</div>}
              <button className="btn btn-primary btn-lg" type="submit" disabled={code.length !== 6}>{code.length === 6 ? "Verify & open console" : "Enter 6 digits"}</button>
              <button type="button" onClick={() => { setStep("creds"); setCode(""); setErr(null); }} style={{ border: "none", background: "none", color: "var(--green-700)", fontWeight: 600, fontSize: 12.5, cursor: "pointer" }}>← Back</button>
            </form>
          )}
        </div>
        <div className="mono" style={{ marginTop: 14, fontSize: 10, color: "var(--dark-meta)", textAlign: "center" }}>DEV MOCK · ANY @SAUTI.CO.KE ADDRESS · ANY PASSWORD · ANY 6 DIGITS</div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return <Suspense><Login /></Suspense>;
}
