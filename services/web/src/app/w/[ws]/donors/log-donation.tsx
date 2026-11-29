"use client";
import { cols as rg } from "@sauti/ui";
import { useEffect, useMemo, useState } from "react";
import { Field, Modal, ModalFoot, ModalHead, Note, Seg, Toggle } from "@/components/ui";
import { kes, now } from "@/lib/format";
import { useSession } from "@/lib/session";
import type { Source } from "@/mocks/fixtures";
import { useStore } from "@/mocks/store";
import { COMPLIANCE, donationHistory, shortDate, type LedgerRow } from "@/features/donors/ledger";
import { PENDING_RECHECK_MS, recordDonation, verifyMpesaCode } from "@/features/donors/actions";
import { isValidCode, verifyMessage, type VerifyState } from "@/features/donors/verify";

type VerifyView = { state: VerifyState; c2bAmountCents?: number; linkedTo?: string };
const SOURCES: Source[] = ["M-Pesa", "Cash", "EFT", "Cheque"];
const TONE = { muted: "var(--faint)", green: "var(--green-700)", amber: "var(--amber-badge-text)", red: "var(--brick)" };

export function LogDonationModal({ onClose, onSaved }: { onClose: () => void; onSaved: (row: LedgerRow) => void }) {
  const s = useSession();
  const donations = useStore((st) => st.donations) as LedgerRow[];
  const contacts = useStore((st) => st.contacts);
  const today = now().toLocaleDateString("en-CA", { timeZone: "Africa/Nairobi" }); // yyyy-mm-dd in EAT

  const [name, setName] = useState("");
  const [isNew, setIsNew] = useState(false);
  const [kind, setKind] = useState<"person" | "organisation">("person");
  const [suggest, setSuggest] = useState(false);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today);
  const [source, setSource] = useState<Source>("M-Pesa");
  const [anonymous, setAnonymous] = useState(false);
  const [ref, setRef] = useState("");
  const [verify, setVerify] = useState<VerifyView>({ state: "idle" });
  const [pendingAt, setPendingAt] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(0);

  const known = useMemo(() => [...new Set([...donations, ...donationHistory()].map((d) => d.donor).filter((d) => d !== "Anonymous"))].sort(), [donations]);
  const matches = name.trim() ? known.filter((k) => k.toLowerCase().includes(name.trim().toLowerCase())) : known;
  const exact = known.some((k) => k.toLowerCase() === name.trim().toLowerCase());
  const supporter = s.can("contacts.lookup") ? contacts.find((c) => `${c.first} ${c.last}`.toLowerCase() === name.trim().toLowerCase()) : undefined;

  const amountCents = Number(amount || 0) * 100;
  const isMpesa = source === "M-Pesa";
  const anon = source === "Cash" && anonymous;
  const anonOverLimit = anon && Number(amount || 0) > COMPLIANCE.anonymousLimitKes;

  // pending → "Check again" unlocks after the recheck window
  useEffect(() => {
    if (pendingAt === null) return;
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [pendingAt]);
  const waitLeft = pendingAt === null ? 0 : Math.max(0, Math.ceil((pendingAt + PENDING_RECHECK_MS - Math.max(nowMs, pendingAt)) / 1000));

  const resetVerify = () => { setVerify({ state: "idle" }); setPendingAt(null); };
  async function runVerify() {
    if (!isValidCode(ref)) { setVerify({ state: "format_invalid" }); return; }
    setVerify({ state: "checking" });
    const r = await verifyMpesaCode(ref, amountCents);
    setVerify(r);
    const at = Date.now();
    setNowMs(at);
    setPendingAt(r.state === "pending" ? at : null);
  }

  const missing = !anon && !name.trim() ? "Add donor name" : !amountCents ? "Add amount" : !date ? "Add date" : anonOverLimit ? `Anonymous limit KES ${COMPLIANCE.anonymousLimitKes.toLocaleString("en-KE")}` : isMpesa && verify.state !== "matched" ? "Verify M-Pesa first" : null;
  const vm = verifyMessage(verify, kes);
  const verifyLabel = verify.state === "checking" ? "Checking…" : verify.state === "matched" ? "✓ Verified" : verify.state === "pending" ? (waitLeft ? `Check again · ${waitLeft}s` : "Check again") : verify.state === "idle" ? "Verify" : "Retry";
  const verifyDisabled = verify.state === "checking" || verify.state === "matched" || !ref.trim() || !amountCents || (verify.state === "pending" && waitLeft > 0);

  function save() {
    if (missing) return;
    const row = recordDonation({
      donor: anon ? "Anonymous" : name.trim(), amountCents, source, ref: isMpesa ? ref : null, date: shortDate(date), createdBy: s.user.id,
      ...(isNew && !anon ? { kind } : {}),
    });
    onSaved(row);
  }

  return (
    <Modal label="Log a donation" onClose={onClose}>
      <ModalHead eyebrow="New contribution" title="Log a donation" onClose={onClose} />
      <div style={{ padding: "18px 24px 4px", display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ position: "relative" }}>
          <Field label="Donor name">
            <input className="input" value={anon ? "Anonymous" : name} disabled={anon} placeholder="Search donors or type a new name" role="combobox" aria-controls="donor-suggestions" aria-expanded={suggest} aria-autocomplete="list"
              onFocus={() => setSuggest(true)} onBlur={() => setTimeout(() => setSuggest(false), 150)}
              onChange={(e) => { setName(e.target.value); setIsNew(false); setSuggest(true); }} />
          </Field>
          {suggest && !anon && (
            <div id="donor-suggestions" role="listbox" style={{ position: "absolute", left: 0, right: 0, top: "100%", marginTop: 4, background: "var(--card)", border: "1px solid var(--border)", borderRadius: 10, boxShadow: "var(--shadow-modal)", zIndex: 5, maxHeight: 220, overflowY: "auto", padding: 5 }}>
              {matches.slice(0, 6).map((m) => (
                <button key={m} role="option" aria-selected={m === name} className="row" onMouseDown={(e) => e.preventDefault()} onClick={() => { setName(m); setIsNew(false); setSuggest(false); }}
                  style={{ display: "block", width: "100%", textAlign: "left", border: "none", background: "transparent", padding: "8px 10px", borderRadius: 7, fontSize: 13, fontFamily: "var(--font-sans)", color: "var(--ink)" }}>{m}</button>
              ))}
              {name.trim() && !exact && (
                <button role="option" aria-selected={false} className="row" onMouseDown={(e) => e.preventDefault()} onClick={() => { setIsNew(true); setSuggest(false); }}
                  style={{ display: "block", width: "100%", textAlign: "left", border: "none", background: "transparent", padding: "8px 10px", borderRadius: 7, fontSize: 13, fontWeight: 600, color: "var(--green-700)", fontFamily: "var(--font-sans)" }}>＋ New donor “{name.trim()}”</button>
              )}
              {!matches.length && !name.trim() && <div style={{ padding: 10, fontSize: 12.5, color: "var(--faint)" }}>No donors yet.</div>}
            </div>
          )}
          {isNew && !anon && (
            <div style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 10, fontSize: 12.5, color: "var(--muted)" }}>
              New donor:
              <Seg label="Donor type" options={[["person", "Person"], ["organisation", "Organisation"]] as const} value={kind} onChange={setKind} />
            </div>
          )}
          {supporter && !anon && <div style={{ marginTop: 8, fontSize: 11.5, color: "var(--green-700)" }}>Linked to supporter {supporter.first} {supporter.last} · {supporter.ward}</div>}
        </div>

        <div style={{ display: "grid", ...rg("1fr 1fr"), gap: 12 }}>
          <Field label="Amount (KES)">
            <input className="input mono" inputMode="numeric" value={amount} placeholder="5000" onChange={(e) => { setAmount(e.target.value.replace(/\D/g, "").replace(/^0+/, "")); if (verify.state !== "idle") resetVerify(); }} />
          </Field>
          <Field label="Date">
            <input className="input mono" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>

        <div>
          <span className="label">Source</span>
          <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
            {SOURCES.map((o) => <button key={o} type="button" className="chip" aria-pressed={source === o} onClick={() => { setSource(o); resetVerify(); if (o !== "Cash") setAnonymous(false); }}>{o}</button>)}
          </div>
        </div>

        {isMpesa && (
          <div>
            <span className="label">M-Pesa transaction code</span>
            <div style={{ display: "flex", gap: 9 }}>
              <input className="input mono" aria-label="M-Pesa transaction code" value={ref} placeholder="e.g. SI47KL2901" style={{ flex: 1, textTransform: "uppercase" }}
                onChange={(e) => { setRef(e.target.value.toUpperCase()); resetVerify(); }} onKeyDown={(e) => { if (e.key === "Enter" && !verifyDisabled) runVerify(); }} />
              <button className="btn" disabled={verifyDisabled} onClick={runVerify} style={{ background: verify.state === "matched" ? "var(--green-700)" : "var(--green-900)", color: "var(--cream-2)", padding: "0 18px", borderRadius: 9 }}>{verifyLabel}</button>
            </div>
            <div role="status" style={{ marginTop: 9, fontSize: 12, color: TONE[vm.tone] }}>{!amountCents && verify.state === "idle" ? "Enter the amount first, then verify the code." : vm.text}</div>
          </div>
        )}

        {source === "Cash" && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "10px 13px", background: "var(--cream)", borderRadius: 10 }}>
            <div style={{ fontSize: 12.5 }}><strong>Anonymous gift</strong><div style={{ fontSize: 11.5, color: "var(--faint)", marginTop: 2 }}>Allowed for cash up to KES {COMPLIANCE.anonymousLimitKes.toLocaleString("en-KE")}.</div></div>
            <Toggle on={anonymous} onChange={setAnonymous} label="Anonymous gift" />
          </div>
        )}
        {anonOverLimit && <Note tone="red" icon="⚠">Anonymous cash above KES {COMPLIANCE.anonymousLimitKes.toLocaleString("en-KE")} must be attributed to a named donor.</Note>}
      </div>
      <ModalFoot>
        <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={onClose}>Cancel</button>
        <button className="btn btn-confirm btn-lg" style={{ flex: 1.4 }} disabled={!!missing} onClick={save}>{missing ?? "Record donation"}</button>
      </ModalFoot>
    </Modal>
  );
}
