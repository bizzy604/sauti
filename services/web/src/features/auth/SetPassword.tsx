"use client";
import { useState, type ReactNode } from "react";
import { Field } from "@/components/ui";
import { passwordProblem } from "./password";

/** New password + confirm with the shared rule; the button label states what's missing (03 §8). */
export function SetPassword({ cta, onDone, before, blocked }: { cta: string; onDone: () => void; before?: ReactNode; blocked?: string | null }) {
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const problem = blocked ?? passwordProblem(pw, confirm);
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!problem) onDone(); }} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {before}
      <Field label="New password" hint="At least 12 characters, letters plus numbers or symbols."><input className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
      <Field label="Confirm password"><input className="input" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></Field>
      <button className="btn btn-primary btn-lg" type="submit" disabled={!!problem}>{problem ?? cta}</button>
    </form>
  );
}
