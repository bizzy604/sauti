"use client";
import { Drawer, Note } from "@/components/ui";
import { kes } from "@/lib/format";
import { useStore } from "@/mocks/store";
import { complianceNote, donorProfile, initialsOf, type LedgerRow } from "@/features/donors/ledger";

export function DonorDrawer({ name, onClose, onToast }: { name: string; onClose: () => void; onToast: (m: string) => void }) {
  const donations = useStore((st) => st.donations) as LedgerRow[];
  const contacts = useStore((st) => st.contacts);
  const p = donorProfile(name, donations);
  const note = complianceNote(p);
  // Thank-you SMS is a consent-gated broadcast of one: only for a donor linked to an OPTED_IN supporter.
  const supporter = contacts.find((c) => `${c.first} ${c.last}` === name && !c.deletedAt);
  const messageable = supporter?.consent === "OPTED_IN";

  return (
    <Drawer label={`Donor ${name}`} onClose={onClose}>
      <div style={{ background: "var(--green-900)", padding: "24px 24px 20px", color: "var(--cream-2)", position: "relative" }}>
        <button aria-label="Close" onClick={onClose} style={{ position: "absolute", right: 16, top: 16, border: "none", background: "rgba(255,255,255,.1)", color: "var(--cream-2)", width: 30, height: 30, borderRadius: 8, cursor: "pointer" }}>×</button>
        <div style={{ display: "flex", alignItems: "center", gap: 13 }}>
          <div style={{ width: 50, height: 50, borderRadius: 13, background: "var(--brick)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 17 }}>{initialsOf(name)}</div>
          <div>
            <div className="serif" style={{ fontWeight: 700, fontSize: 21, lineHeight: 1.1 }}>{name}</div>
            <div className="mono" style={{ fontSize: 11, color: "var(--hero-muted)", marginTop: 4 }}>{p.gifts.length} {p.gifts.length === 1 ? "gift" : "gifts"} · since {p.since}{p.kind === "organisation" ? " · ORGANISATION" : ""}</div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 11, marginTop: 18 }}>
          <Stat label="LIFETIME" value={kes(p.lifetimeCents)} />
          <Stat label="AVG GIFT" value={kes(p.avgCents)} />
        </div>
      </div>
      <div style={{ padding: "20px 24px" }}>
        <Note tone={note.tone} icon={note.icon} style={{ marginBottom: 16 }}>{note.text}</Note>
        <div className="eyebrow-lg" style={{ marginBottom: 6 }}>Contribution history</div>
        {p.gifts.map((g) => {
          const verified = g.source === "M-Pesa" && !!g.ref;
          return (
            <div key={g.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "11px 0", borderBottom: "1px solid var(--divider)" }}>
              <span style={{ width: 8, height: 8, borderRadius: "50%", background: verified ? "var(--green-700)" : "var(--amber)", flexShrink: 0 }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{kes(g.amountCents)}</div>
                <div className="mono" style={{ fontSize: 10.5, color: "var(--muted-deco)" }}>{g.source} · {g.date}{g.ref ? ` · ${g.ref}` : ""}</div>
              </div>
              <span className={`badge ${verified ? "b-green" : "b-grey"}`}>{verified ? "Verified" : "Manual"}</span>
            </div>
          );
        })}
        <div style={{ display: "flex", gap: 9, marginTop: 18, alignItems: "stretch" }}>
          {messageable
            ? <button className="btn btn-confirm" style={{ flex: 1, justifyContent: "center" }} onClick={() => { onToast(`✓ Thank-you SMS queued to ${name}`); onClose(); }}>Thank donor →</button>
            : <div style={{ flex: 1, fontSize: 12, color: "var(--faint)", background: "var(--cream)", borderRadius: 9, padding: "10px 12px", lineHeight: 1.4 }}>Not messageable: not an opted-in supporter</div>}
          <button className="btn btn-ghost" onClick={onClose}>Close</button>
        </div>
      </div>
    </Drawer>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ flex: 1, background: "rgba(242,235,220,.1)", borderRadius: 11, padding: "12px 14px" }}>
      <div className="mono" style={{ fontSize: 9, letterSpacing: ".06em", color: "var(--hero-muted)" }}>{label}</div>
      <div style={{ fontWeight: 700, fontSize: 19, marginTop: 4 }}>{value}</div>
    </div>
  );
}
