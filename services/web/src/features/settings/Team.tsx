"use client";
import { cols as rg, minw } from "@sauti/ui";
import { useState } from "react";
import { normalizeKenyanMobile } from "@sauti/phone-ke";
import { CAPABILITIES, ROLES, access, label, type Role } from "@sauti/rbac";
import { Avatar, Field, Menu, MenuItem, Modal, ModalFoot, ModalHead, Note } from "@/components/ui";
import { useSession } from "@/lib/session";
import { rel } from "@/lib/format";
import { useStore } from "@/mocks/store";
import { changeRole, invite, removeMember, revokeInvite } from "./actions";
import { RadioCard, ReadOnlyNote, RoleBadge, SectionHead, SubHead, roleTitle } from "./common";

const INVITE_ROLES: [Role, string][] = [
  ["MANAGER", "Full access except billing & team management"],
  ["FINANCE", "Donor ledger, M-Pesa reconciliation, exports"],
  ["COORDINATOR", "Field ops, agents, events — no messaging spend, masked phones"],
  ["VIEWER", "Read-only dashboards and reports"],
];

export function TeamSection({ toast }: { toast: (m: string) => void }) {
  const s = useSession();
  const members = useStore((st) => st.members);
  const invites = useStore((st) => st.invites);
  const manage = s.can("team.manage");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [menu, setMenu] = useState<string | null>(null);
  const [transfer, setTransfer] = useState(false);
  const [pendingTransfer, setPendingTransfer] = useState<string | null>(null);

  return (
    <>
      <SectionHead title="Team & Roles" desc="Who can access this campaign workspace, and what they can do."
        action={manage && <button className="btn btn-primary" onClick={() => setInviteOpen(true)}>＋ Invite Member</button>} />
      {!manage && <ReadOnlyNote>READ-ONLY · ONLY THE OWNER MANAGES THE TEAM</ReadOnlyNote>}
      {pendingTransfer && <Note tone="amber" icon="⏳" style={{ marginBottom: 14 }}>Ownership transfer to <strong>{pendingTransfer}</strong> is waiting for them to accept. It expires in 72 hours; you stay Owner until then.</Note>}

      <div className="card" style={{ overflow: "visible", marginBottom: 6 }}>
        <div className="thead" style={{ display: "grid", ...rg("2fr 1.3fr 1fr .8fr", { sm: "2fr 1.3fr 1fr .8fr" }), ...minw(560), padding: "12px 18px", borderBottom: "1px solid var(--divider-head)", background: "var(--input)", borderRadius: "14px 14px 0 0" }}>
          <div>Member</div><div>Role</div><div>Last active</div><div />
        </div>
        {members.map((m) => {
          const self = m.id === s.user.id;
          return (
            <div key={m.id} className="row" style={{ display: "grid", ...rg("2fr 1.3fr 1fr .8fr", { sm: "2fr 1.3fr 1fr .8fr" }), ...minw(560), padding: "13px 18px", borderBottom: "1px solid var(--divider)", alignItems: "center", cursor: "default" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                <Avatar text={m.initials} bg={m.avBg} fg={m.avFg} size={34} radius={9} />
                <div><div style={{ fontSize: 13.5, fontWeight: 600 }}>{m.name}{self && <span style={{ color: "var(--faint)", fontWeight: 400 }}> (you)</span>}</div><div className="mono" style={{ fontSize: 10.5, color: "var(--muted-deco)" }}>{m.email}</div></div>
              </div>
              <div><RoleBadge role={m.role} /></div>
              <div className="mono" style={{ fontSize: 11.5, color: "var(--faint)" }}>{m.lastActive}</div>
              <div style={{ textAlign: "right", position: "relative" }}>
                {manage && !(self && m.role === "OWNER") && (
                  <>
                    <button aria-label={`Actions for ${m.name}`} aria-haspopup="menu" onClick={() => setMenu(menu === m.id ? null : m.id)} style={{ border: "none", background: "none", color: "var(--fainter-deco)", fontFamily: "var(--font-mono)", cursor: "pointer", fontSize: 16, padding: "2px 8px" }}>⋯</button>
                    {menu === m.id && (
                      <Menu onClose={() => setMenu(null)}>
                        <div className="eyebrow" style={{ padding: "6px 10px 4px" }}>Change role</div>
                        {ROLES.filter((r) => r !== "OWNER" && r !== m.role).map((r) => (
                          <MenuItem key={r} onClick={() => { changeRole(m.id, r); setMenu(null); toast(`${m.name} is now ${roleTitle(r)} · they'll be signed in with the new role on next refresh`); }}>{roleTitle(r)}</MenuItem>
                        ))}
                        <div style={{ height: 1, background: "var(--divider)", margin: "4px 0" }} />
                        <MenuItem danger onClick={() => { removeMember(m.id); setMenu(null); toast(`${m.name} removed from the workspace`); }}>Remove from workspace</MenuItem>
                      </Menu>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
        {invites.map((i) => (
          <div key={i.id} style={{ display: "grid", ...rg("2fr 1.3fr 1fr .8fr", { sm: "2fr 1.3fr 1fr .8fr" }), ...minw(560), padding: "13px 18px", borderBottom: "1px solid var(--divider)", alignItems: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
              <Avatar text="✉" bg="var(--amber-cream)" fg="var(--amber-badge-text)" size={34} radius={9} />
              <div><div style={{ fontSize: 13.5, fontWeight: 600 }} className={i.to.startsWith("+") ? "mono" : undefined}>{i.to}</div><div className="mono" style={{ fontSize: 10.5, color: "var(--amber-badge-text)" }}>INVITE PENDING · EXPIRES IN 7 DAYS</div></div>
            </div>
            <div><RoleBadge role={i.role} /></div>
            <div className="mono" style={{ fontSize: 11.5, color: "var(--faint)" }}>sent {rel(i.sentAt)} ago</div>
            <div style={{ textAlign: "right", display: "flex", gap: 10, justifyContent: "flex-end" }}>
              {manage && <>
                <button onClick={() => toast(`Invite re-sent to ${i.to}`)} style={{ border: "none", background: "none", color: "var(--green-700)", fontWeight: 600, fontSize: 12, cursor: "pointer" }}>Resend</button>
                <button onClick={() => { revokeInvite(i.id); toast(`Invite to ${i.to} revoked`); }} style={{ border: "none", background: "none", color: "var(--brick)", fontWeight: 600, fontSize: 12, cursor: "pointer" }}>Revoke</button>
              </>}
            </div>
          </div>
        ))}
      </div>
      {manage && s.role === "OWNER" && (
        <div style={{ textAlign: "right", marginBottom: 6 }}>
          <button onClick={() => setTransfer(true)} style={{ border: "none", background: "none", color: "var(--brick)", fontWeight: 600, fontSize: 12.5, cursor: "pointer", padding: "8px 0" }}>Transfer ownership…</button>
        </div>
      )}

      <SubHead title="Role permissions" desc="Role-based access control — what each role can see and do. Generated from the access contract (rbac.v1)." />
      <PermissionMatrix />
      <div style={{ display: "flex", gap: 16, marginTop: 10, fontSize: 11.5, color: "var(--faint)" }}>
        <span><Cell a="full" /> Full</span><span><Cell a="redacted" /> Masked phones / partial</span><span><Cell a="aggregate" /> Totals only</span><span><Cell a={null} /> No access</span>
      </div>

      {inviteOpen && <InviteModal onClose={() => setInviteOpen(false)} onSent={(to, r) => { setInviteOpen(false); toast(`Invite sent to ${to} as ${roleTitle(r)}`); }} />}
      {transfer && <TransferModal onClose={() => setTransfer(false)} onSent={(name) => { setTransfer(false); setPendingTransfer(name); toast(`Ownership transfer sent to ${name}`); }} />}
    </>
  );
}

function Cell({ a }: { a: ReturnType<typeof access> }) {
  const base = { display: "inline-flex", alignItems: "center", justifyContent: "center", minWidth: 20, height: 20, borderRadius: 6, fontSize: 11, fontWeight: 700, padding: "0 5px", verticalAlign: "middle" } as const;
  if (a === "full") return <span style={{ ...base, background: "var(--green-tint)", color: "var(--green-700)" }} aria-label="Full">✓</span>;
  if (a === "redacted") return <span className="mono" style={{ ...base, background: "var(--amber-tint)", color: "var(--amber-badge-text)", fontSize: 9 }} aria-label="Masked">MASKED</span>;
  if (a === "aggregate") return <span className="mono" style={{ ...base, background: "var(--blue-tint)", color: "var(--blue)", fontSize: 9 }} aria-label="Totals only">TOTALS</span>;
  return <span style={{ ...base, background: "var(--cream)", color: "#C9BFA8", fontWeight: 400 }} aria-label="No access">·</span>;
}

function PermissionMatrix() {
  return (
    <div className="card" style={{ overflow: "hidden" }}>
      <div role="row" style={{ display: "grid", ...rg("1.8fr repeat(5,1fr)", { sm: "1.8fr repeat(5,1fr)" }), ...minw(560), background: "var(--input)", borderBottom: "1px solid var(--divider-head)" }}>
        <div className="thead" style={{ padding: "12px 18px" }}>Capability</div>
        {ROLES.map((r) => <div key={r} className="mono" style={{ padding: "12px 6px", textAlign: "center", fontSize: 9.5, letterSpacing: ".04em", textTransform: "uppercase", color: "var(--muted)", fontWeight: 600 }}>{r}</div>)}
      </div>
      {CAPABILITIES.map((c) => (
        <div key={c} role="row" style={{ display: "grid", ...rg("1.8fr repeat(5,1fr)", { sm: "1.8fr repeat(5,1fr)" }), ...minw(560), borderBottom: "1px solid var(--divider)", alignItems: "center" }}>
          <div style={{ padding: "10px 18px", fontSize: 13, fontWeight: 500 }}>{label(c)}</div>
          {ROLES.map((r) => <div key={r} style={{ padding: "10px 6px", textAlign: "center" }}><Cell a={access(r, c)} /></div>)}
        </div>
      ))}
    </div>
  );
}

function InviteModal({ onClose, onSent }: { onClose: () => void; onSent: (to: string, role: Role) => void }) {
  const [contact, setContact] = useState("");
  const [role, setRole] = useState<Role>("MANAGER");
  const c = contact.trim();
  const phone = normalizeKenyanMobile(c);
  const isEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c);
  const valid = isEmail || phone.ok;
  return (
    <Modal label="Invite to workspace" onClose={onClose} width={520}>
      <ModalHead eyebrow="New member" title="Invite to workspace" onClose={onClose} />
      <div style={{ padding: "18px 24px 0", display: "flex", flexDirection: "column", gap: 16 }}>
        <Field label="Email or phone" hint={c && !valid ? <span style={{ color: "var(--amber-badge-text)", fontWeight: 600 }}>⚠ Enter an email address or a Kenyan mobile number</span> : phone.ok ? <span style={{ color: "var(--green-700)" }}>Invite goes by SMS to {phone.display}</span> : undefined}>
          <input className="input" autoFocus value={contact} onChange={(e) => setContact(e.target.value)} placeholder="name@campaign.co.ke" />
        </Field>
        <div role="radiogroup" aria-label="Role">
          <span className="label">Role</span>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {INVITE_ROLES.map(([r, desc]) => (
              <RadioCard key={r} on={role === r} onClick={() => setRole(r)}>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>{roleTitle(r)}</div>
                <div style={{ fontSize: 11.5, color: "var(--faint)", marginTop: 3 }}>{desc}</div>
              </RadioCard>
            ))}
          </div>
        </div>
      </div>
      <ModalFoot>
        <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={onClose}>Cancel</button>
        <button className="btn btn-confirm btn-lg" style={{ flex: 1.4 }} disabled={!valid} onClick={() => { const to = phone.ok ? phone.e164 : c; invite(to, role); onSent(phone.ok ? phone.display : c, role); }}>{valid ? "Send invite" : "Enter an email"}</button>
      </ModalFoot>
    </Modal>
  );
}

function TransferModal({ onClose, onSent }: { onClose: () => void; onSent: (name: string) => void }) {
  const s = useSession();
  const members = useStore((st) => st.members).filter((m) => m.id !== s.user.id && m.role !== "VIEWER");
  const [target, setTarget] = useState<string | null>(null);
  const [step, setStep] = useState<1 | 2>(1);
  const [code, setCode] = useState("");
  const t = members.find((m) => m.id === target);
  return (
    <Modal label="Transfer ownership" onClose={onClose} width={500}>
      <ModalHead eyebrow="Transfer ownership" title={step === 1 ? "Choose the new owner" : "Confirm with 2FA"} onClose={onClose} />
      <div style={{ padding: "16px 24px 0", display: "flex", flexDirection: "column", gap: 12 }}>
        {step === 1 ? (
          <>
            <Note tone="amber" icon="⚠">The new owner controls the team, compliance settings and can remove you. You become a Manager once they accept (within 72 hours).</Note>
            <div role="radiogroup" aria-label="New owner" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {members.map((m) => (
                <RadioCard key={m.id} on={target === m.id} onClick={() => setTarget(m.id)} right={<RoleBadge role={m.role} />}>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>{m.name}</div>
                  <div className="mono" style={{ fontSize: 10.5, color: "var(--faint)" }}>{m.email}</div>
                </RadioCard>
              ))}
            </div>
          </>
        ) : (
          <Field label="Authenticator code" hint="Step-up verification is required for ownership changes.">
            <input className="input mono" autoFocus inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="123456" style={{ fontSize: 20, letterSpacing: ".3em", textAlign: "center" }} />
          </Field>
        )}
      </div>
      <ModalFoot>
        <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={() => (step === 1 ? onClose() : setStep(1))}>{step === 1 ? "Cancel" : "Back"}</button>
        {step === 1
          ? <button className="btn btn-confirm btn-lg" style={{ flex: 1.4 }} disabled={!t} onClick={() => setStep(2)}>{t ? "Continue" : "Select a member"}</button>
          : <button className="btn btn-primary btn-lg" style={{ flex: 1.4 }} disabled={code.length !== 6} onClick={() => t && onSent(t.name)}>{code.length === 6 ? `Send transfer to ${t?.name.split(" ")[0]}` : "Enter 6 digits"}</button>}
      </ModalFoot>
    </Modal>
  );
}
