"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { AuthCard, ErrorLine } from "@/features/auth/AuthCard";
import { safeNext } from "@/features/auth/guard";
import { RECOVERY_CODES, TOTP_SECRET, formatSecret } from "@/features/auth/totp";
import { Field } from "@/components/ui";

/**
 * Forced TOTP enrolment (03 §5 `/onboarding/2fa`, 02 §7.3) for roles in the 2FA list: OWNER, FINANCE,
 * ACCOUNT_OWNER, ACCOUNT_ADMIN. Scan → confirm a code → save recovery codes → continue.
 */
function Enrol() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"), "/start");
  const [step, setStep] = useState<"scan" | "codes">("scan");
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function confirm(e: FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) return;
    // Mock: 000000 is the scripted wrong code so the error state can be reviewed.
    if (code === "000000") { setErr("That code didn't match. Check the time on your phone and try the next code."); return; }
    setStep("codes");
  }

  if (step === "codes") {
    return (
      <AuthCard eyebrow="Two-step verification · 2 of 2" title="Save your recovery codes"
        sub="If you lose your phone, each code signs you in once. Store them somewhere safe, away from your phone. Sauti staff cannot see them.">
        <div className="card mono" style={{ padding: "14px 16px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 18px", fontSize: 14, letterSpacing: ".06em" }}>
          {RECOVERY_CODES.map((c) => <span key={c}>{c}</span>)}
        </div>
        <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 13, color: "var(--muted)", cursor: "pointer" }}>
          <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} style={{ marginTop: 2 }} />
          I&apos;ve saved these codes somewhere safe.
        </label>
        <button className="btn btn-primary btn-lg" disabled={!saved} onClick={() => router.push(next)}>{saved ? "Finish set-up" : "Confirm you saved the codes"}</button>
      </AuthCard>
    );
  }

  return (
    <AuthCard eyebrow="Two-step verification · 1 of 2" title="Protect your account"
      sub="Account owners must use an authenticator app (Google Authenticator, Microsoft Authenticator, Authy). Scan the code, then enter the 6 digits it shows.">
      <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
        <QrPlaceholder seed={TOTP_SECRET} />
        <div style={{ fontSize: 12.5, color: "var(--muted)", lineHeight: 1.5 }}>
          Can&apos;t scan? Enter this key:
          <div className="mono" style={{ marginTop: 6, fontSize: 13, color: "var(--ink)", letterSpacing: ".08em", wordBreak: "break-all" }}>{formatSecret(TOTP_SECRET)}</div>
        </div>
      </div>
      <form onSubmit={confirm} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <Field label="6-digit code">
          <input className="input mono" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
            onChange={(e) => { setCode(e.target.value.replace(/\D/g, "")); setErr(null); }} placeholder="123456"
            style={{ fontSize: 20, letterSpacing: ".3em", textAlign: "center" }} />
        </Field>
        {err && <ErrorLine>{err}</ErrorLine>}
        <button className="btn btn-primary btn-lg" type="submit" disabled={code.length !== 6}>{code.length === 6 ? "Verify" : "Enter 6 digits"}</button>
      </form>
    </AuthCard>
  );
}

/** Deterministic QR-like grid (mock; the real page renders the otpauth:// URI as a QR code). */
function QrPlaceholder({ seed }: { seed: string }) {
  const cells = Array.from({ length: 21 * 21 }, (_, i) => {
    const r = Math.floor(i / 21), c = i % 21;
    const finder = (r < 7 && c < 7) || (r < 7 && c > 13) || (r > 13 && c < 7);
    if (finder) return r % 6 === 0 || c % 6 === 0 || (r > 13 && (r - 14) % 6 === 0) || (c > 13 && (c - 14) % 6 === 0) || ((r % 7) > 1 && (r % 7) < 5 && (c % 7) > 1 && (c % 7) < 5);
    return (seed.charCodeAt(i % seed.length) * (i + 7)) % 3 === 0;
  });
  return (
    <div aria-label="QR code for your authenticator app" role="img" style={{ display: "grid", gridTemplateColumns: "repeat(21, 5px)", padding: 8, background: "#fff", border: "1px solid var(--border)", borderRadius: 8, flexShrink: 0 }}>
      {cells.map((on, i) => <span key={i} style={{ width: 5, height: 5, background: on ? "var(--ink)" : "transparent" }} />)}
    </div>
  );
}

export default function EnrolPage() {
  return <Suspense><Enrol /></Suspense>;
}
