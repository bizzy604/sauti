"use client";
import { cols as rg, minw } from "@sauti/ui";
/** Delivery report /messages/[id] (03 §9.3, prototype report view). */
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { EmptyState, Toast } from "@/components/ui";
import { kes, n, now } from "@/lib/format";
import { Gate, useSession } from "@/lib/session";
import { WALLET } from "@/mocks/fixtures";
import { useStore } from "@/mocks/store";
import { cancelScheduled, stopRemaining, tickBroadcast } from "./actions";
import { cancelWindowOpen, dayLabel, eatDate } from "./logic";
import { deliveryRows, reportModel, wardBars, type DeliveryStatus, type MsgBroadcast } from "./report";
import { DELIVERY_BADGE, STATUS_META } from "./ui";

const PAGE = 20;
const FILTERS: (DeliveryStatus | "All")[] = ["All", "Delivered", "Sending", "Queued", "Failed", "Cancelled"];

export function Report({ id }: { id: string }) {
  const s = useSession();
  const base = `/w/${s.workspace.slug}`;
  const b = useStore((st) => st.broadcasts.find((x) => x.id === id)) as MsgBroadcast | undefined;
  const walletCents = useStore((st) => st.walletCents);
  const [filter, setFilter] = useState<DeliveryStatus | "All">("All");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const status = b?.status;

  // simulated gateway hand-off (SSE stand-in): ~28 ticks over ~8 s
  useEffect(() => {
    if (status !== "SENDING") return;
    const t = setInterval(() => { if (!tickBroadcast(id)) clearInterval(t); }, 280);
    return () => clearInterval(t);
  }, [id, status]);

  const m = b ? reportModel(b, WALLET.smsRateCents) : null;
  const rows = useMemo(() => (m ? deliveryRows(m, filter, q) : []), [m?.status, m?.delivered, m?.failed, m?.recipients, filter, q]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!b || !m) {
    return <div style={{ padding: 32 }}><div className="card"><EmptyState title="Broadcast not found" body="It may belong to another workspace or was never created." action={<Link href={`${base}/messages`} className="btn btn-secondary">Back to Messages</Link>} /></div></div>;
  }

  const meta = STATUS_META[m.status];
  const aggregate = s.access("messages.read") === "aggregate";
  const when = b.scheduledFor ? new Date(b.scheduledFor) : null;
  const sendTime = when ? new Date(when.getTime() + 3 * 3_600_000).toISOString().slice(11, 16) : "";
  const sendDay = when ? (eatDate(when) === eatDate(now()) ? "Today" : dayLabel(eatDate(when))) : "";
  const canCancel = !!b.scheduledFor && cancelWindowOpen(b.scheduledFor, now());
  const minsLeft = when ? Math.max(0, Math.ceil((when.getTime() - now().getTime()) / 60_000)) : 0;
  const success = m.recipients ? ((m.delivered / m.recipients) * 100).toFixed(1) : "0";
  const titleText = { SCHEDULED: "Broadcast scheduled", SENDING: "Dispatching your broadcast", SENT: "Broadcast delivered", CANCELLED: "Broadcast cancelled" }[m.status];
  const subtitle = {
    SCHEDULED: `Queued for ${sendDay} at ${sendTime} EAT · cancellable up to 5 min before dispatch.`,
    SENDING: `Handing ${n(m.recipients)} messages to Africa's Talking gateway…`,
    SENT: `${n(m.delivered)} delivered · ${n(m.failed)} failed · ${success}% success`,
    CANCELLED: b.scheduledFor && m.delivered + m.failed === 0 ? "Cancelled before dispatch. Nothing was sent or billed." : `Stopped after ${n(m.delivered + m.failed)} of ${n(m.recipients)}. Already-sent messages cannot be recalled.`,
  }[m.status];
  const progressLabel = { SCHEDULED: "Queued — not yet sent", SENDING: "Handoff to Africa's Talking gateway", SENT: "All messages dispatched", CANCELLED: "Remaining deliveries stopped" }[m.status];

  const tiles = m.status === "SCHEDULED"
    ? [
        { label: "Recipients", value: n(m.recipients), sub: "opted-in, queued", color: "var(--ink)" },
        { label: "Send time", value: sendTime, sub: sendDay, color: "var(--amber-text)" },
        { label: "Est. cost", value: kes(b.costCents), sub: `${m.parts} part${m.parts === 1 ? "" : "s"} each`, color: "var(--ink)" },
      ]
    : [
        { label: "Recipients", value: n(m.recipients), sub: "opted-in", color: "var(--ink)" },
        { label: "Delivered", value: n(m.delivered), sub: `${m.pct}% complete`, color: "var(--green-700)" },
        { label: "Failed", value: n(m.failed), sub: m.failed ? "invalid / unreachable" : "none yet", color: "var(--brick)" },
        ...(m.isWa ? [{ label: "WhatsApp read", value: n(m.waRead), sub: m.delivered && m.status === "SENT" ? `${Math.round((m.waRead / m.delivered) * 100)}% read` : "awaiting", color: "var(--blue)" }] : []),
      ];
  const pageRows = rows.slice(page * PAGE, page * PAGE + PAGE);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));

  return (
    <div style={{ padding: "22px 32px 44px", maxWidth: 1620, width: "100%" }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 20, gap: 16 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 7 }}>
            <span className={m.status === "SENDING" ? "pulse" : undefined} style={{ width: 9, height: 9, borderRadius: "50%", background: meta.dot }} />
            <span className="mono" style={{ fontSize: 11, letterSpacing: ".14em", color: meta.color }}>{meta.text}</span>
          </div>
          <h1 className="h1" style={{ fontSize: 26 }}>{titleText}</h1>
          <div style={{ fontSize: 13, color: "var(--faint)", marginTop: 7 }}><strong style={{ color: "var(--ink)" }}>{b.title}</strong> · {subtitle}</div>
        </div>
        <div style={{ display: "flex", gap: 9, alignItems: "center", flexShrink: 0 }}>
          <Gate cap="messages.send"><Link href={`${base}/messages`} className="btn btn-secondary">＋ New message</Link></Gate>
          {m.status === "SENDING" && (
            <Gate cap="messages.send"><button className="btn btn-primary" onClick={() => { stopRemaining(id); setToast("Remaining deliveries stopped; unused credit released"); }}>Stop remaining</button></Gate>
          )}
          {m.status === "SCHEDULED" && (
            <Gate cap="messages.send">
              <button className="btn btn-primary" disabled={!canCancel} title={canCancel ? undefined : "Inside the 5-minute dispatch window"}
                onClick={() => { cancelScheduled(id); setToast("Scheduled broadcast cancelled"); }}>
                {canCancel ? "Cancel" : `Locked · dispatches in ${minsLeft} min`}
              </button>
            </Gate>
          )}
        </div>
      </div>

      <section className="card" style={{ padding: "20px 22px", marginBottom: 18 }}>
        <div className="mono" style={{ display: "flex", justifyContent: "space-between", marginBottom: 11, fontSize: 11 }}>
          <span style={{ color: "var(--muted)" }}>{progressLabel}</span><span style={{ color: "var(--faint)" }}>{m.pct}%</span>
        </div>
        <div role="progressbar" aria-valuenow={m.pct} aria-valuemin={0} aria-valuemax={100} aria-label="Dispatch progress" style={{ height: 10, background: "var(--neutral-chip)", borderRadius: 6, overflow: "hidden" }}>
          <div style={{ width: `${m.pct}%`, height: "100%", background: "linear-gradient(90deg,#0E5A3B,#5BBF8A)", borderRadius: 6, transition: "width .3s ease" }} />
        </div>
      </section>

      <div style={{ display: "grid", ...rg(`repeat(${tiles.length},1fr)`, { md: "repeat(2,1fr)", sm: "repeat(2,1fr)" }), gap: 14, marginBottom: 18 }}>
        {tiles.map((t) => (
          <div key={t.label} className="card" style={{ borderRadius: 12, padding: "16px 18px" }}>
            <div className="eyebrow">{t.label}</div>
            <div style={{ fontWeight: 700, fontSize: 27, margin: "7px 0 3px", letterSpacing: "-.02em", color: t.color }}>{t.value}</div>
            <div style={{ fontSize: 11, color: "var(--faint)" }}>{t.sub}</div>
          </div>
        ))}
      </div>

      <div style={{ display: "grid", ...rg(aggregate ? "1fr" : "minmax(0,1.4fr) minmax(280px,1fr)", { lg: "1fr" }), gap: 18, alignItems: "start" }}>
        {!aggregate && (
          <section className="card" style={{ overflow: "hidden" }}>
            <div style={{ padding: "15px 20px 12px", borderBottom: "1px solid var(--divider-head)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <h2 className="card-title" style={{ margin: 0 }}>Per-recipient status</h2>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <select aria-label="Filter by status" value={filter} onChange={(e) => { setFilter(e.target.value as DeliveryStatus | "All"); setPage(0); }} className="input" style={{ width: "auto", padding: "6px 9px", fontSize: 12 }}>
                  {FILTERS.map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
                <input aria-label="Search recipients" placeholder="Search name or phone" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} className="input" style={{ width: 180, padding: "6px 9px", fontSize: 12 }} />
              </div>
            </div>
            <div className="thead" style={{ display: "grid", ...rg("1.5fr 1.2fr 1fr 1fr", { sm: "1.5fr 1.2fr 1fr 1fr" }), ...minw(520), padding: "11px 20px", borderBottom: "1px solid var(--divider-head)", background: "var(--input)" }}>
              <div>Contact</div><div>Phone</div><div>Status</div><div>{m.isWa ? "Read" : "Ward"}</div>
            </div>
            {pageRows.map((r) => (
              <div key={r.i} style={{ display: "grid", ...rg("1.5fr 1.2fr 1fr 1fr", { sm: "1.5fr 1.2fr 1fr 1fr" }), ...minw(520), padding: "12px 20px", borderBottom: "1px solid var(--divider)", fontSize: 12.5, alignItems: "center" }}>
                <div style={{ fontWeight: 600 }}>{r.name}</div>
                <div className="mono" style={{ fontSize: 11.5, color: "var(--muted)" }}>{s.phone(r.phone)}</div>
                <div><span className={`badge ${DELIVERY_BADGE[r.status]}`}>{r.status}</span></div>
                <div className="mono" style={{ fontSize: 11, color: m.isWa ? (r.read === "✓✓ Read" ? "var(--blue)" : "var(--muted-deco)") : "var(--faint)" }}>{m.isWa ? r.read : r.ward}</div>
              </div>
            ))}
            {!rows.length && <EmptyState title="No recipients match" body="Try another status or search." />}
            <div className="mono" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 20px", fontSize: 11, color: "var(--faint)" }}>
              <span>{n(rows.length)} of {n(m.recipients)} recipients</span>
              <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <button className="btn btn-ghost" style={{ padding: "4px 10px", fontSize: 11 }} disabled={page === 0} onClick={() => setPage(page - 1)}>‹ Prev</button>
                {page + 1} / {pages}
                <button className="btn btn-ghost" style={{ padding: "4px 10px", fontSize: 11 }} disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next ›</button>
              </span>
            </div>
          </section>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <section className="card" style={{ padding: "16px 18px" }}>
            <h2 className="card-title" style={{ margin: "0 0 13px" }}>Delivery by ward</h2>
            {wardBars(m).map((w) => (
              <div key={w.name} style={{ display: "flex", alignItems: "center", gap: 11, marginBottom: 11 }}>
                <div style={{ width: 110, fontSize: 12, fontWeight: 600, flexShrink: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{w.name}</div>
                <div style={{ flex: 1, height: 8, background: "var(--neutral-chip)", borderRadius: 5, overflow: "hidden" }}><div style={{ width: `${w.pct}%`, height: "100%", background: "var(--green-700)", borderRadius: 5, transition: "width .3s ease" }} /></div>
                <div className="mono" style={{ width: 38, textAlign: "right", fontSize: 11, color: "var(--muted)" }}>{w.pct}%</div>
              </div>
            ))}
          </section>
          <section style={{ background: "var(--green-900)", borderRadius: 14, padding: "18px 20px", color: "var(--cream-2)" }}>
            <div className="mono" style={{ fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--hero-eyebrow)", marginBottom: 9 }}>{m.status === "SCHEDULED" ? "Estimated" : "Billed"}</div>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
              <span style={{ fontWeight: 700, fontSize: 26 }}>{m.status === "CANCELLED" && b.scheduledFor && !m.delivered ? "KES 0" : kes(b.costCents)}</span>
              <span style={{ fontSize: 12, color: "var(--hero-muted)" }}>{n(m.segments)} segments</span>
            </div>
            <div style={{ fontSize: 11.5, color: "var(--hero-eyebrow)", marginTop: 8 }}>Wallet balance · {n(Math.floor(walletCents / WALLET.smsRateCents))} SMS units</div>
            {b.audienceLabel && <div className="mono" style={{ fontSize: 10.5, color: "var(--hero-muted)", marginTop: 6 }}>Audience · {b.audienceLabel}{b.sender ? ` · ${b.sender}` : ""}</div>}
          </section>
        </div>
      </div>
      <Toast msg={toast} onDone={() => setToast(null)} />
    </div>
  );
}
