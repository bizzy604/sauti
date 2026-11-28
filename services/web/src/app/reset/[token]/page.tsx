"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthCard, BackToLogin } from "@/features/auth/AuthCard";
import { SetPassword } from "@/features/auth/SetPassword";
import { Note } from "@/components/ui";

export default function ResetPage() {
  const router = useRouter();
  const [done, setDone] = useState(false);
  return (
    <AuthCard eyebrow="Reset password" title="Set a new password" sub="Every other device will be signed out once you save." foot={<BackToLogin />}>
      {done ? (
        <>
          <Note tone="green" icon="✓">Password updated. Sign in with your new password.</Note>
          <button className="btn btn-primary btn-lg" onClick={() => router.push("/login")}>Go to sign in</button>
        </>
      ) : <SetPassword cta="Save new password" onDone={() => setDone(true)} />}
    </AuthCard>
  );
}
