"use client";
import { cols as rg, minw } from "@sauti/ui";
import { useState } from "react";
import { rolesWith } from "@sauti/rbac";
import { AppHeader, Page } from "@/components/shell";
import { Avatar, Forbidden, Note, Toast } from "@/components/ui";
import { kes, n } from "@/lib/format";
import { Gate, useSession } from "@/lib/session";
import { useStore } from "@/mocks/store";
import { initialsOf, matchRate, sourceSplit, summary, topDonors, weeklyTimeline, type LedgerRow } from "@/features/donors/ledger";
import { LogDonationModal } from "./log-donation";
import { DonorDrawer } from "./donor-drawer";
import { ReconcileModal } from "./reconcile";

const AV = [["#E7F0EA", "#0E5A3B"], ["#FBEDE9", "#A23A2E"], ["#F6EFD9", "#946611"]] as const;
const SRC_BADGE: Record<string, string> = { "M-Pesa": "b-green", Cash: "b-grey", EFT: "b-amber", Cheque: "b-grey" };
const kesK = (v: number) => (v >= 1e6 ? `KES ${(v / 1e6).toFixed(2).replace(/0$/, "")}M` : v >= 1e3 ? `KES ${Math.round(v / 1e3)}K` : `KES ${v}`);

export default function DonorsPage() {
  const s = useSession();
  const ledgerRead = s.can("donors.ledger.read");
  const canLog = s.can("donors.log");
  const donations = useStore((st) => st.donations) as LedgerRow[];
  const unmatched = useStore((st) => st.unmatched);
  const [modal, setModal] = useState<null | "log" | "review">(null);
  const [donor, setDonor] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [manualMatches, setManualMatches] = useState(0);

  // D-01: the header badge lists the roles holding the ledger capability, generated from rbac.v1.json.
  const badge = `🔒 ${rolesWith("donors.ledger.read").join(" & ")} ONLY`;
  const header = (
    <AppHeader actions={<>
      <span style={{ display: "flex", alignItems: "center", gap: 7, background: "var(--red-tint)", border: "1px solid var(--red-tint-border)", borderRadius: 20, padding: "6px 13px", fontSize: 11, color: "var(--brick)", fontWeight: 600 }}>{badge}</span>
      <Gate cap="donors.log"><button className="btn btn-primary" onClick={() => setModal("log")}>＋ Log Donation</button></Gate>
    </>} />
  );

  if (!ledgerRead && !canLog) return <>{header}<Forbidden what="Donors" /></>;

  const modals = (
    <>
      {modal === "log" && <LogDonationModal onClose={() => setModal(null)} onSaved={(row) => { setModal(null); setToast(`✓ Donation recorded · ${kes(row.amountCents)} from ${row.donor}`); }} />}
      {modal === "review" && <ReconcileModal onClose={() => setModal(null)} onMatched={(d) => { setManualMatches((m) => m + 1); setToast(`✓ Matched to ${d}`); }} />}
      {donor && <DonorDrawer name={donor} onClose={() => setDonor(null)} onToast={setToast} />}
      <Toast msg={toast} onDone={() => setToast(null)} />
    </>
  );

  // Log-only view (MANAGER under D-01): only the donations this user logged, amounts visible via exceptOwn.
  if (!ledgerRead) {
    const mine = donations.filter((d) => d.createdBy === s.user.id);
    return (
      <>
        {header}
        <Page max={1100}>
          <Note tone="info" icon="🔒" style={{ marginBottom: 18 }}>
            Your role can log donations. Totals, the full ledger, top donors and reconciliation are visible to {rolesWith("donors.ledger.read").join(" & ")} only.
          </Note>
          <section className="card" style={{ overflow: "hidden" }}>
            <div style={{ padding: "16px 20px 13px", borderBottom: "1px solid var(--divider-head)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 className="card-title" style={{ margin: 0 }}>Donations you logged</h3>
              <span className="mono" style={{ fontSize: 10, color: "var(--faint)" }}>{mine.length} ALL TIME</span>
            </div>
            <LedgerHead />
            {mine.length === 0 && <div style={{ padding: 28, textAlign: "center", fontSize: 13, color: "var(--faint)" }}>You haven&apos;t logged any donations yet.</div>}
            {mine.map((d, i) => <LedgerRowView key={d.id} d={d} i={i} q="" onClick={() => {}} />)}
          </section>
        </Page>
        {modals}
      </>
    );
  }

  const sum = summary(donations);
  const weeks = weeklyTimeline(donations);
  const maxW = Math.max(...weeks.map((w) => w.kesK));
  const sources = sourceSplit(donations);
  const top = topDonors(donations);
  const rate = matchRate(unmatched.length, manualMatches);
  const query = q.trim().toUpperCase();
  const hits = query ? donations.filter((d) => d.ref && d.ref.includes(query)).length : 0;

  return (
    <>
      {header}
      <Page max={1620}>
        <div style={{ display: "grid", ...rg("1.3fr 1fr 1fr 1fr", { md: "repeat(2,1fr)", sm: "repeat(2,1fr)" }), gap: 14 }}>
          <div style={{ background: "var(--green-900)", borderRadius: 13, padding: "17px 20px", color: "var(--cream-2)" }}>
            <div className="eyebrow" style={{ color: "var(--hero-muted)" }}>Total Raised</div>
            <div style={{ fontWeight: 700, fontSize: 30, margin: "6px 0 3px", letterSpacing: "-.02em" }}>{kesK(sum.raisedKes)}</div>
            <div style={{ fontSize: 11.5, color: "var(--green-300)", fontWeight: 600 }}>▲ {kesK(sum.weekKes)} this week</div>
          </div>
          <Tile label="Donations" value={n(sum.donations)} sub="this cycle" />
          <Tile label="Avg Gift" value={`KES ${n(sum.avgGiftKes)}`} sub={`median ${n(sum.medianKes)}`} />
          <Tile label="Top Source" value={sum.topSource} sub={`${sum.topSourcePct}% of volume`} />
        </div>

        <div style={{ display: "grid", ...rg("1fr 320px", { lg: "1fr" }), gap: 22, alignItems: "start", marginTop: 20 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 20, minWidth: 0 }}>
            <div style={{ display: "grid", ...rg("1.5fr 1fr", { md: "1fr" }), gap: 20 }}>
              <section className="card" style={{ padding: "18px 20px" }}>
                <h3 className="card-title" style={{ margin: "0 0 4px" }}>Donations Timeline</h3>
                <div style={{ fontSize: 12, color: "var(--faint)", marginBottom: 18 }}>Weekly inflow · last 8 weeks</div>
                <div style={{ display: "flex", alignItems: "flex-end", gap: 10, height: 130 }} role="img" aria-label={`Weekly inflow: ${weeks.map((w) => `${w.label} KES ${w.kesK}K`).join(", ")}`}>
                  {weeks.map((w) => (
                    <div key={w.label} title={`${w.label} · KES ${w.kesK}K`} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 7, height: "100%", justifyContent: "flex-end" }}>
                      <div style={{ width: "100%", height: Math.round((w.kesK / maxW) * 110), borderRadius: "5px 5px 2px 2px", background: w.current ? "var(--brick)" : "var(--green-700)" }} />
                      <div className="mono" style={{ fontSize: 9, color: "var(--muted-deco)" }}>{w.label}</div>
                    </div>
                  ))}
                </div>
              </section>
              <section className="card" style={{ padding: "18px 20px" }}>
                <h3 className="card-title" style={{ margin: "0 0 16px" }}>By Source</h3>
                {sources.map((x) => (
                  <div key={x.name} style={{ marginBottom: 14 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, marginBottom: 5 }}><span style={{ fontWeight: 600 }}>{x.name}</span><span className="mono" style={{ color: "var(--muted)" }}>{kesK(x.kes)}</span></div>
                    <div style={{ height: 7, background: "var(--neutral-chip)", borderRadius: 4, overflow: "hidden" }}><div style={{ width: `${x.pct}%`, height: "100%", background: x.color, borderRadius: 4 }} /></div>
                  </div>
                ))}
              </section>
            </div>

            <section className="card" style={{ overflow: "hidden" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 20px 13px", borderBottom: "1px solid var(--divider-head)" }}>
                <h3 className="card-title" style={{ margin: 0 }}>Donor Ledger</h3>
                <label style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--cream)", border: "1px solid #E8E0CF", borderRadius: 7, padding: "7px 12px", width: 280, fontSize: 12 }}>
                  <span aria-hidden style={{ color: "var(--muted-deco)" }}>⌕</span>
                  <input aria-label="Verify by M-Pesa code" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Verify by M-Pesa code…" className="mono" style={{ border: "none", background: "transparent", outline: "none", flex: 1, fontSize: 12, color: "var(--ink)", textTransform: "uppercase" }} />
                </label>
              </div>
              {query && <div className="mono" role="status" style={{ padding: "8px 20px", fontSize: 10.5, color: hits ? "var(--amber-badge-text)" : "var(--faint)", background: hits ? "var(--amber-wash)" : "var(--input)", borderBottom: "1px solid var(--divider)" }}>{hits ? `${hits} LEDGER ${hits === 1 ? "ENTRY MATCHES" : "ENTRIES MATCH"} ${query}` : `NO LEDGER ENTRY WITH CODE ${query}`}</div>}
              <LedgerHead />
              {donations.map((d, i) => <LedgerRowView key={d.id} d={d} i={i} q={query} onClick={() => setDonor(d.donor)} />)}
              <Gate cap="donors.export">
                <button onClick={() => setToast(`✓ Ledger exported to CSV — ${n(sum.donations)} rows`)} style={{ display: "block", width: "100%", textAlign: "center", padding: 12, fontSize: 12, fontWeight: 600, color: "var(--green-700)", border: "none", background: "transparent", cursor: "pointer", fontFamily: "var(--font-sans)" }}>Export full ledger as CSV ↓</button>
              </Gate>
            </section>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <section className="card" style={{ overflow: "hidden" }}>
              <h3 className="card-title" style={{ margin: 0, padding: "15px 18px 12px", borderBottom: "1px solid var(--divider-head)" }}>Top Donors</h3>
              {top.map((t, i) => (
                <button key={t.name} className="row" onClick={() => setDonor(t.name)} style={{ display: "flex", width: "100%", alignItems: "center", gap: 11, padding: "12px 18px", border: "none", borderBottom: "1px solid var(--divider)", background: "transparent", textAlign: "left", fontFamily: "var(--font-sans)", color: "var(--ink)" }}>
                  <span className="mono" style={{ fontSize: 12, color: "var(--fainter-deco)", width: 14 }}>{i + 1}</span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 13, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{t.name}</span>
                    <span className="mono" style={{ fontSize: 10, color: "var(--muted-deco)" }}>{t.gifts.length} {t.gifts.length === 1 ? "gift" : "gifts"}</span>
                  </span>
                  <span className="mono" style={{ fontWeight: 600, fontSize: 13 }}>{kesK(t.lifetimeCents / 100)}</span>
                </button>
              ))}
            </section>

            <Gate cap="donors.reconcile">
              <section style={{ background: "var(--green-tint)", border: "1px solid var(--green-tint-border)", borderRadius: 14, padding: "18px 20px" }}>
                <div className="mono" style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--green-700)", marginBottom: 10 }}><span style={{ width: 7, height: 7, borderRadius: "50%", background: "#1E7A45" }} />M-Pesa Reconciliation</div>
                <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}><span style={{ fontWeight: 700, fontSize: 26, color: "var(--green-900)" }}>{rate.pct.toFixed(1)}%</span><span style={{ fontSize: 12, color: "#5E7A68" }}>matched</span></div>
                <div style={{ fontSize: 12, color: "#3F5A48", marginTop: 6, lineHeight: 1.45 }}>{rate.matched} of {rate.total} M-Pesa donations reconciled via Daraja. {unmatched.length ? `${unmatched.length} awaiting manual review.` : "Nothing awaiting review."}</div>
                <button className="btn btn-secondary" disabled={!unmatched.length} onClick={() => setModal("review")} style={{ marginTop: 13, width: "100%", justifyContent: "center", fontSize: 12.5 }}>{unmatched.length ? `Review ${unmatched.length} unmatched →` : "✓ All payments matched"}</button>
              </section>
            </Gate>
          </div>
        </div>
      </Page>
      {modals}
    </>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="card" style={{ borderRadius: 13, padding: "17px 18px" }}>
      <div className="eyebrow">{label}</div>
      <div style={{ fontWeight: 700, fontSize: 24, margin: "6px 0 3px", letterSpacing: "-.02em" }}>{value}</div>
      <div style={{ fontSize: 11.5, color: "var(--faint)" }}>{sub}</div>
    </div>
  );
}

const COLS = "1.6fr 1fr 1fr 1.1fr .9fr";
function LedgerHead() {
  return <div className="thead" style={{ display: "grid", ...rg(COLS, { sm: COLS }), ...minw(600), padding: "11px 20px", borderBottom: "1px solid var(--divider-head)", background: "var(--input)" }}><div>Donor</div><div>Amount</div><div>Source</div><div>M-Pesa Ref</div><div>Date</div></div>;
}

function LedgerRowView({ d, i, q, onClick }: { d: LedgerRow; i: number; q: string; onClick: () => void }) {
  const match = !!q && !!d.ref && d.ref.includes(q);
  const [bg, fg] = AV[i % AV.length]!;
  return (
    <div role="button" tabIndex={0} className="row" onClick={onClick} onKeyDown={(e) => { if (e.key === "Enter") onClick(); }}
      style={{ display: "grid", ...rg(COLS, { sm: COLS }), ...minw(600), padding: "13px 20px", borderBottom: "1px solid var(--divider)", fontSize: 13, alignItems: "center", ...(match ? { background: "var(--amber-tint)", boxShadow: "inset 3px 0 0 var(--amber)" } : {}) }}>
      <div style={{ display: "flex", alignItems: "center", gap: 11, minWidth: 0 }}>
        <Avatar text={initialsOf(d.donor)} bg={bg} fg={fg} size={30} />
        <div style={{ fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{d.donor}</div>
      </div>
      <div className="mono" style={{ fontWeight: 600 }}>{kes(d.amountCents)}</div>
      <div><span className={`badge ${SRC_BADGE[d.source]}`}>{d.source}</span></div>
      <div className="mono" style={{ fontSize: 11.5, color: d.ref ? "var(--green-700)" : "var(--fainter-deco)" }}>{d.ref ?? "—"}</div>
      <div className="mono" style={{ fontSize: 11.5, color: "var(--faint)" }}>{d.date}</div>
    </div>
  );
}
