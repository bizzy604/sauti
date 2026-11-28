"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { AuthCard, BackToLogin, ErrorLine } from "@/features/auth/AuthCard";
import { setSessionCookie } from "@/features/auth/session-cookie";
import { safeNext } from "@/features/auth/guard";
import { Field } from "@/components/ui";

function TwoFactor() {
  const router = useRouter();
  const params = useSearchParams();
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const valid = recovery ? /^[a-z0-9]{4}-[a-z0-9]{4}$/i.test(code.trim()) : /^\d{6}$/.test(code);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid) return;
    // Mock: 000000 is the scripted wrong code so the error state can be reviewed.
    if (!recovery && code === "000000") { setErr("That code didn't match. Codes change every 30 seconds."); return; }
    setSessionCookie();
    router.push(safeNext(params.get("next")));
  }

  return (
    <AuthCard eyebrow="Two-step verification" title="Enter your code"
      sub={recovery ? "Use one of the recovery codes you saved when you set up 2FA. Each works once." : "Open your authenticator app and enter the 6-digit code for Sauti."}
      foot={<BackToLogin />}>
      <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <Field label={recovery ? "Recovery code" : "6-digit code"}>
          <input className="input mono" autoFocus inputMode={recovery ? "text" : "numeric"} autoComplete="one-time-code" maxLength={recovery ? 9 : 6} value={code}
            onChange={(e) => { setCode(recovery ? e.target.value : e.target.value.replace(/\D/g, "")); setErr(null); }}
            placeholder={recovery ? "xxxx-xxxx" : "123456"} style={{ fontSize: 20, letterSpacing: ".3em", textAlign: "center" }} />
        </Field>
        {err && <ErrorLine>{err}</ErrorLine>}
        <button className="btn btn-primary btn-lg" type="submit" disabled={!valid}>{valid ? "Verify & continue" : recovery ? "Enter a recovery code" : "Enter 6 digits"}</button>
        <button type="button" onClick={() => { setRecovery(!recovery); setCode(""); setErr(null); }} style={{ border: "none", background: "none", color: "var(--green-700)", fontWeight: 600, fontSize: 12.5, cursor: "pointer" }}>
          {recovery ? "Use authenticator code instead" : "Lost your phone? Use a recovery code"}
        </button>
      </form>
    </AuthCard>
  );
}

export default function TwoFactorPage() {
  return <Suspense><TwoFactor /></Suspense>;
}
