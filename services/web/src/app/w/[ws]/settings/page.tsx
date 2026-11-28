"use client";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { SettingsScreen } from "@/features/settings/SettingsScreen";
import { isSection } from "@/features/settings/sections";

/** /w/[ws]/settings?section=&new=1&office=1 — the switcher's "＋ New campaign" lands here with the wizard open. */
function Inner() {
  const p = useSearchParams();
  const raw = p.get("section");
  const section = raw === "campaign" ? "campaigns" : isSection(raw) ? raw : "team";
  return <SettingsScreen section={section} openWizard={p.get("new") === "1"} openOffice={p.get("office") === "1"} />;
}

export default function SettingsPage() {
  return <Suspense><Inner /></Suspense>;
}
