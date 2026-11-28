"use client";
import { useState } from "react";
import { AuthCard, BackToLogin } from "@/features/auth/AuthCard";
import { Field, Note } from "@/components/ui";

export default function ForgotPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const valid = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
  return (
    <AuthCard eyebrow="Reset password" title="Forgot your password?" sub="We'll email you a link to set a new one. The link works for 30 minutes." foot={<BackToLogin />}>
      {sent ? (
        <Note tone="green" icon="✉">If an account exists for <strong>{email.trim()}</strong>, a reset link is on its way. Check your inbox and spam folder.</Note>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); if (valid) setSent(true); }} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Field label="Email"><input className="input" type="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@campaign.co.ke" /></Field>
          <button className="btn btn-primary btn-lg" type="submit" disabled={!valid}>{valid ? "Send reset link" : "Enter an email"}</button>
        </form>
      )}
    </AuthCard>
  );
}
