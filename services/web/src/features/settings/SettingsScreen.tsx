"use client";
import { cols as rg } from "@sauti/ui";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { AppHeader } from "@/components/shell";
import { Toast } from "@/components/ui";
import { useSession } from "@/lib/session";
import { CampaignsSection } from "./Campaigns";
import { TeamSection } from "./Team";
import { ComplianceSection, MessagingSection } from "./MessagingCompliance";
import { EscalationSection, FieldSection, TemplatesSection } from "./FieldEscalationTemplates";
import { SECTIONS, type SectionKey } from "./sections";

/** Settings shell (03 §9.10): own header, no tab strip, left sub-nav, one panel per section. */
export function SettingsScreen({ section, openWizard = false, openOffice = false }: { section: SectionKey; openWizard?: boolean; openOffice?: boolean }) {
  const s = useSession();
  const router = useRouter();
  const [toast, setToast] = useState<string | null>(null);
  const say = useCallback((m: string) => setToast(m), []);
  const base = `/w/${s.workspace.slug}/settings`;

  return (
    <>
      <AppHeader tabs={false} title="Settings" subtitle={`${s.workspace.name.toUpperCase()} · WORKSPACE`} dotColor={s.workspace.status === "ARCHIVED" ? "#B5AC99" : "#5BBF8A"}
        actions={s.role === "OWNER" && <span style={{ display: "flex", alignItems: "center", gap: 7, background: "var(--red-tint)", border: "1px solid var(--red-tint-border)", borderRadius: 20, padding: "6px 13px", fontSize: 11, color: "var(--brick)", fontWeight: 600 }}>🔒 OWNER ACCESS</span>} />
      <div style={{ display: "grid", ...rg("210px 1fr", { md: "1fr" }), flex: 1, minHeight: 0 }}>
        <nav aria-label="Settings sections" className="set-nav" style={{ borderRight: "1px solid var(--border)", background: "var(--card)", padding: "18px 14px", display: "flex", flexDirection: "column", gap: 3 }}>
          {SECTIONS.map(([key, label]) => {
            const on = key === section;
            return (
              <Link key={key} href={`${base}/${key}`} aria-current={on ? "page" : undefined}
                style={{ padding: "10px 13px", borderRadius: 8, fontSize: 13.5, textDecoration: "none", fontWeight: on ? 600 : 400, background: on ? "var(--cream)" : "transparent", color: on ? "var(--green-900)" : "var(--muted)" }}>
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="set-body" style={{ padding: "28px 34px 44px", maxWidth: 980, width: "100%", minWidth: 0 }}>
          {section === "team" && <TeamSection toast={say} />}
          {section === "campaigns" && <CampaignsSection toast={say} openWizard={openWizard} openOffice={openOffice} onWizardClosed={() => { if (openWizard) router.replace(`${base}/campaigns`); }} />}
          {section === "messaging" && <MessagingSection toast={say} />}
          {section === "compliance" && <ComplianceSection toast={say} />}
          {section === "field" && <FieldSection toast={say} />}
          {section === "escalation" && <EscalationSection toast={say} />}
          {section === "templates" && <TemplatesSection toast={say} />}
        </div>
      </div>
      <Toast msg={toast} onDone={() => setToast(null)} />
    </>
  );
}
