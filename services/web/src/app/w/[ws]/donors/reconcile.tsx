"use client";
import { useMemo, useState } from "react";
import { Modal, Seg } from "@/components/ui";
import { kes } from "@/lib/format";
import { useSession } from "@/lib/session";
import { useStore } from "@/mocks/store";
import { donationHistory, type LedgerRow } from "@/features/donors/ledger";
import { matchPayment } from "@/features/donors/actions";

/** Daraja payments with no ledger entry → match to a donor (03 §9.8). Payer is shown as Daraja provides it (masked). */
export function ReconcileModal({ onClose, onMatched }: { onClose: () => void; onMatched: (donor: string) => void }) {
  const s = useSession();
  const unmatched = useStore((st) => st.unmatched);
  const donations = useStore((st) => st.donations) as LedgerRow[];
  const [initial] = useState(() => unmatched);
  const [done, setDone] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [mode, setMode] = useState<"existing" | "new">("existing");
  const [pick, setPick] = useState("");
  const [newName, setNewName] = useState("");
  const [kind, setKind] = useState<"person" | "organisation">("person");
  const donors = useMemo(() => [...new Set([...donations, ...donationHistory()].map((d) => d.donor).filter((d) => d !== "Anonymous"))].sort(), [donations]);

  function confirm(id: string) {
    const donor = mode === "existing" ? pick : newName.trim();
    if (!donor) return;
    const row = matchPayment(id, donor, mode === "new" ? kind : undefined, s.user.id);
    if (!row) return;
    setDone((d) => ({ ...d, [id]: donor }));
    setOpen(null); setPick(""); setNewName("");
    onMatched(donor);
  }

  return (
    <Modal label="Reconcile M-Pesa payments" onClose={onClose} width={600}>
      <div style={{ padding: "22px 26px 16px", borderBottom: "1px solid var(--border)" }}>
        <div className="mono" style={{ display: "flex", alignItems: "center", gap: 9, fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--amber-text)", marginBottom: 7 }}><span style={{ width: 7, height: 7, borderRadius: "50%", background: "var(--amber)" }} />Daraja · {unmatched.length} unmatched</div>
        <div className="serif" style={{ fontWeight: 700, fontSize: 21 }}>Reconcile M-Pesa payments</div>
        <div style={{ fontSize: 12.5, color: "var(--faint)", marginTop: 6 }}>Inbound payments with no matching ledger entry. Match each one to a donor.</div>
      </div>
      <div style={{ padding: "6px 26px" }}>
        {initial.map((u) => {
          const matchedTo = done[u.id];
          const isOpen = open === u.id;
          return (
            <div key={u.id} style={{ padding: "13px 0", borderBottom: "1px solid var(--divider)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 13 }}>
                <div className="mono" style={{ fontSize: 11.5, color: "var(--green-700)", fontWeight: 600, width: 100 }}>{u.ref}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{kes(u.amountCents)}</div>
                  <div className="mono" style={{ fontSize: 10.5, color: "var(--muted-deco)" }}>{u.payer} · {u.date}{matchedTo ? ` · ${matchedTo}` : ""}</div>
                </div>
                {matchedTo
                  ? <span className="badge b-green" style={{ fontSize: 11, padding: "7px 12px" }}>✓ Matched</span>
                  : <button className="btn" onClick={() => { setOpen(isOpen ? null : u.id); setMode("existing"); }} style={{ background: "var(--green-900)", color: "var(--cream-2)", fontSize: 12, padding: "8px 13px", borderRadius: 8 }}>{isOpen ? "Cancel" : "Match donor"}</button>}
              </div>
              {isOpen && (
                <div style={{ marginTop: 12, padding: 12, background: "var(--cream)", borderRadius: 10, display: "flex", flexDirection: "column", gap: 10 }}>
                  <Seg label="Match to" options={[["existing", "Existing donor"], ["new", "New donor"]] as const} value={mode} onChange={setMode} />
                  {mode === "existing"
                    ? <select className="input" aria-label="Donor" value={pick} onChange={(e) => setPick(e.target.value)}><option value="">Choose a donor…</option>{donors.map((d) => <option key={d}>{d}</option>)}</select>
                    : <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <input className="input" aria-label="New donor name" placeholder="Donor name" value={newName} onChange={(e) => setNewName(e.target.value)} />
                        <Seg label="Donor type" options={[["person", "Person"], ["organisation", "Org"]] as const} value={kind} onChange={setKind} />
                      </div>}
                  <button className="btn btn-confirm" style={{ alignSelf: "flex-end" }} disabled={mode === "existing" ? !pick : !newName.trim()} onClick={() => confirm(u.id)}>Match {kes(u.amountCents)}</button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div style={{ padding: "14px 26px 22px" }}>
        <button className="btn btn-secondary btn-lg" style={{ width: "100%" }} onClick={onClose}>Done</button>
      </div>
    </Modal>
  );
}
