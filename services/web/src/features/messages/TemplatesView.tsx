"use client";
import { cols as rg, minw } from "@sauti/ui";
/** WhatsApp template manager /messages/templates (03 §10 gap; analog: Settings sender IDs). */
import Link from "next/link";
import { useState } from "react";
import { EmptyState, Field, Modal, ModalFoot, ModalHead, Note, Seg, Toast } from "@/components/ui";
import { Gate, useSession } from "@/lib/session";
import { submitTemplate, useTemplates } from "./actions";
import { templateVarCount, type WaTemplate } from "./templates";

const BADGE: Record<WaTemplate["status"], string> = { APPROVED: "b-green", PENDING: "b-amber", REJECTED: "b-red" };

export function Templates() {
  const s = useSession();
  const base = `/w/${s.workspace.slug}`;
  const templates = useTemplates();
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  return (
    <div style={{ padding: "22px 32px 40px", maxWidth: 1200, width: "100%" }}>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginBottom: 18, gap: 16 }}>
        <div>
          <Link href={`${base}/messages`} className="mono" style={{ fontSize: 11, color: "var(--faint)", textDecoration: "none" }}>← Messages</Link>
          <h1 className="h1" style={{ fontSize: 26, marginTop: 6 }}>WhatsApp templates</h1>
          <div style={{ fontSize: 13, color: "var(--faint)", marginTop: 6 }}>Meta must approve a template before it can open a WhatsApp conversation. Approval usually takes a few hours.</div>
        </div>
        <Gate cap="messages.send"><button className="btn btn-primary" onClick={() => setOpen(true)}>＋ Submit template</button></Gate>
      </div>
      <section className="card" style={{ overflow: "hidden" }}>
        <div className="thead" style={{ display: "grid", ...rg("1.3fr 2.6fr .9fr .7fr .9fr", { sm: "1.3fr 2.6fr .9fr .7fr .9fr" }), ...minw(680), padding: "12px 20px", borderBottom: "1px solid var(--divider-head)", background: "var(--input)" }}>
          <div>Name</div><div>Body</div><div>Category</div><div>Lang</div><div>Status</div>
        </div>
        {templates.map((t) => (
          <div key={t.id} style={{ display: "grid", ...rg("1.3fr 2.6fr .9fr .7fr .9fr", { sm: "1.3fr 2.6fr .9fr .7fr .9fr" }), ...minw(680), padding: "13px 20px", borderBottom: "1px solid var(--divider)", fontSize: 12.5, alignItems: "center", gap: 10 }}>
            <div><div className="mono" style={{ fontWeight: 600, fontSize: 12 }}>{t.name}</div><div className="mono" style={{ fontSize: 10, color: "var(--faint)", marginTop: 3 }}>submitted {t.submittedAt}</div></div>
            <div style={{ color: "var(--muted)", lineHeight: 1.45 }}>{t.body}{t.reason && <div style={{ color: "var(--brick)", fontSize: 11.5, marginTop: 4 }}>Rejected: {t.reason}</div>}</div>
            <div className="mono" style={{ fontSize: 11 }}>{t.category}</div>
            <div className="mono" style={{ fontSize: 11 }}>{t.language}</div>
            <div><span className={`badge ${BADGE[t.status]}`}>{t.status}</span></div>
          </div>
        ))}
        {!templates.length && <EmptyState title="No templates yet" body="Submit your first template for approval." />}
      </section>
      {open && <SubmitModal onClose={() => setOpen(false)} onDone={(name) => { setOpen(false); setToast(`${name} submitted for approval`); }} />}
      <Toast msg={toast} onDone={() => setToast(null)} />
    </div>
  );
}

function SubmitModal({ onClose, onDone }: { onClose: () => void; onDone: (name: string) => void }) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState<WaTemplate["category"]>("UTILITY");
  const [language, setLanguage] = useState("en");
  const [body, setBody] = useState("Habari {{1}}, ");
  const nameOk = /^[a-z][a-z0-9_]{2,40}$/.test(name);
  const startsWithVar = /^\s*\{\{\d+\}\}/.test(body);
  const reason = !nameOk ? "Name: lowercase_snake_case" : body.trim().length < 10 ? "Write the body" : startsWithVar ? "Body can't start with a variable" : null;
  return (
    <Modal label="Submit WhatsApp template" onClose={onClose} width={520}>
      <ModalHead eyebrow="WhatsApp" title="Submit a template" onClose={onClose} />
      <div style={{ padding: "18px 24px 0", display: "flex", flexDirection: "column", gap: 14 }}>
        <Field label="Template name" hint="lowercase_snake_case, e.g. rally_reminder">
          <input className="input mono" value={name} onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_"))} />
        </Field>
        <div style={{ display: "flex", gap: 14, alignItems: "flex-end", flexWrap: "wrap" }}>
          <div><span className="label">Category</span><Seg label="Category" options={["UTILITY", "MARKETING"] as const} value={category} onChange={setCategory} /></div>
          <Field label="Language"><select className="input" value={language} onChange={(e) => setLanguage(e.target.value)} style={{ width: 140 }}><option value="en">English</option><option value="sw_KE">Kiswahili</option></select></Field>
        </div>
        <Field label="Body" hint={`${templateVarCount(body)} variable(s). Use {{1}}, {{2}}… for merge values.`}>
          <textarea className="input" rows={4} value={body} onChange={(e) => setBody(e.target.value)} style={{ resize: "vertical" }} />
        </Field>
        <Note tone="info" icon="ℹ">Marketing templates are only sent to supporters with a WhatsApp opt-in.</Note>
      </div>
      <ModalFoot>
        <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={onClose}>Cancel</button>
        <button className="btn btn-primary btn-lg" style={{ flex: 1.4 }} disabled={!!reason} onClick={() => { submitTemplate({ name, category, language, body }); onDone(name); }}>{reason ?? "Submit for approval"}</button>
      </ModalFoot>
    </Modal>
  );
}
