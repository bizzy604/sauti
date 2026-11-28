"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AppHeader, Page } from "@/components/shell";
import { Avatar, Bar, Drawer, Field, Forbidden, Modal, ModalFoot, ModalHead, Note, Toast } from "@/components/ui";
import { kes, n, now } from "@/lib/format";
import { Gate, useSession } from "@/lib/session";
import { CONSTITUENCIES, EVENT_COLORS, WARDS, wardByName, type CampaignEvent, type EventType } from "@/mocks/fixtures";
import { useStore } from "@/mocks/store";
import { DOWS, addMonths, isMonth, monthGrid, monthLabel, shortDate, todayEAT } from "./calendar";
import {
  EVENT_TYPES, addLogistic, attendanceWindow, createEvent, fillColor, logAttendance, quoteFor, rsvpLabel, sendRsvpInvite, toggleLogistic, useEventExtra, type NewEvent,
} from "./actions";
import { useQuery } from "./query";

const DEFAULT_MONTH = "2026-07";
const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

export function EventsView() {
  const s = useSession();
  const q = useQuery();
  const events = useStore((st) => st.events);
  const [toast, setToast] = useState<string | null>(null);
  const [planning, setPlanning] = useState(false);
  const month = isMonth(q.get("month")) ? q.get("month")! : DEFAULT_MONTH;
  const today = todayEAT(now());
  const grid = useMemo(() => monthGrid(month), [month]);
  const inMonth = events.filter((e) => e.date.startsWith(month));
  const byDay = useMemo(() => {
    const m: Record<string, CampaignEvent[]> = {};
    for (const e of inMonth) (m[e.date] ??= []).push(e);
    return m;
  }, [inMonth]);
  const upcoming = events.filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 7);
  const selected = events.find((e) => e.id === q.get("event")) ?? null;
  const open = (id: string) => q.set({ event: id });

  if (!s.can("events.read")) return <><AppHeader /><Forbidden what="Events" /></>;

  const stats = [
    { label: "Planned", value: n(inMonth.length) },
    { label: "Expected RSVPs", value: n(inMonth.reduce((a, e) => a + e.expected, 0)), green: true },
    { label: "Wards covered", value: n(new Set(inMonth.map((e) => e.ward)).size) },
  ];

  return (
    <>
      <AppHeader actions={<Gate cap="events.write"><button className="btn btn-primary" onClick={() => setPlanning(true)}>＋ Plan Event</button></Gate>} />
      <Page pad="24px 32px 0">
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 20 }}>
          <div>
            <div className="mono" style={{ fontSize: 11, letterSpacing: ".14em", textTransform: "uppercase", color: "var(--brick)", marginBottom: 6 }}>Rally &amp; Event Manager</div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <button aria-label="Previous month" className="btn btn-ghost" style={{ padding: "6px 10px" }} onClick={() => q.set({ month: addMonths(month, -1), event: null })}>‹</button>
              <h1 className="h1" style={{ minWidth: 190, textAlign: "center" }} aria-live="polite">{monthLabel(month)}</h1>
              <button aria-label="Next month" className="btn btn-ghost" style={{ padding: "6px 10px" }} onClick={() => q.set({ month: addMonths(month, 1), event: null })}>›</button>
              {month !== DEFAULT_MONTH && <button className="chip chip-sm" onClick={() => q.set({ month: null })}>Jul 2026</button>}
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,auto)", gap: 26 }}>
            {stats.map((x) => (
              <div key={x.label}>
                <div style={{ fontWeight: 700, fontSize: 23, color: x.green ? "var(--green-700)" : "var(--ink)" }}>{x.value}</div>
                <div className="eyebrow" style={{ letterSpacing: ".08em" }}>{x.label}</div>
              </div>
            ))}
          </div>
        </div>
      </Page>
      <Page pad="20px 32px 40px">
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 360px", gap: 22, alignItems: "start" }}>
          <section className="card" style={{ overflow: "hidden" }} aria-label={`${monthLabel(month)} calendar`}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", borderBottom: "1px solid var(--divider-head)", background: "var(--input)" }}>
              {DOWS.map((d) => <div key={d} className="eyebrow" style={{ padding: "11px 0", textAlign: "center", letterSpacing: ".08em" }}>{d}</div>)}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)" }}>
              {grid.cells.map((c, i) => {
                const evs = c ? byDay[c.iso] ?? [] : [];
                const isToday = c?.iso === today;
                return (
                  <div key={i} onClick={() => evs[0] && open(evs[0].id)} className={evs.length ? "row" : undefined}
                    style={{ minHeight: 96, borderRight: (i + 1) % 7 ? "1px solid var(--divider)" : "none", borderBottom: "1px solid var(--divider)", padding: "7px 8px", background: c ? undefined : "var(--input)", cursor: evs.length ? "pointer" : "default" }}>
                    {c && (
                      <div className="mono" aria-current={isToday ? "date" : undefined}
                        style={isToday
                          ? { display: "inline-flex", alignItems: "center", justifyContent: "center", width: 20, height: 20, borderRadius: "50%", background: "var(--brick)", color: "#fff", fontWeight: 600, fontSize: 11, marginBottom: 5 }
                          : { fontSize: 11, color: "var(--faint)", marginBottom: 5 }}>{c.day}</div>
                    )}
                    {evs.slice(0, 2).map((e) => (
                      <button key={e.id} onClick={(ev) => { ev.stopPropagation(); open(e.id); }} title={`${e.title} · ${e.time}`}
                        style={{ display: "block", width: "100%", textAlign: "left", border: "none", cursor: "pointer", background: EVENT_COLORS[e.type], color: e.type === "Door-to-door" ? "var(--ink)" : "#F7EFE3", borderRadius: 5, padding: "3px 6px", fontSize: 10, fontWeight: 600, marginBottom: 3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontFamily: "var(--font-sans)" }}>
                        {e.title.split(" ")[0]}{e.type === "Rally" ? " ▸" : ""}
                      </button>
                    ))}
                    {evs.length > 2 && (
                      <button onClick={(ev) => { ev.stopPropagation(); open(evs[2]!.id); }} className="mono" style={{ border: "none", background: "none", padding: 0, fontSize: 10, color: "var(--muted)", cursor: "pointer" }}>+{evs.length - 2} more</button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="card" style={{ overflow: "hidden" }}>
            <div className="card-title" style={{ padding: "15px 18px 12px", borderBottom: "1px solid var(--divider-head)" }}>Upcoming Events</div>
            {upcoming.length === 0 && <div style={{ padding: 20, fontSize: 13, color: "var(--faint)" }}>Nothing planned from today. Use ＋ Plan Event.</div>}
            {upcoming.map((e) => {
              const pct = e.expected ? Math.round((e.rsvp / e.expected) * 100) : 0;
              return (
                <button key={e.id} className="row" onClick={() => q.set({ event: e.id, month: e.date.slice(0, 7) })}
                  style={{ display: "flex", gap: 13, padding: "14px 18px", width: "100%", textAlign: "left", borderTop: "none", borderLeft: "none", borderRight: "none", borderBottom: "1px solid var(--divider)", background: "transparent", fontFamily: "var(--font-sans)" }}>
                  <div style={{ width: 46, textAlign: "center", flexShrink: 0 }}>
                    <div className="mono" style={{ fontSize: 10, color: "var(--brick)" }}>{MON[Number(e.date.slice(5, 7)) - 1]}</div>
                    <div className="serif" style={{ fontWeight: 700, fontSize: 23, lineHeight: 1, color: "var(--ink)" }}>{e.date.slice(8, 10)}</div>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--ink)" }}>{e.title}</div>
                    <div style={{ fontSize: 11.5, color: "var(--faint)", marginTop: 3 }}>{e.ward} · {e.time} · {e.type}</div>
                    <div style={{ display: "flex", alignItems: "center", gap: 7, marginTop: 8 }}>
                      <Bar pct={pct} color={fillColor(pct)} height={6} />
                      <span className="mono" style={{ fontSize: 10, color: "var(--muted)" }}>{rsvpLabel(e.rsvp, e.expected)}</span>
                      <span className="mono" style={{ fontSize: 10, color: "var(--faint)" }}>{pct}%</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </section>
        </div>
      </Page>

      {selected && <EventDrawer ev={selected} today={today} onClose={() => q.set({ event: null })} onToast={setToast} />}
      {planning && (
        <PlanModal onClose={() => setPlanning(false)} onCreated={(ev) => { setPlanning(false); q.set({ month: ev.date.slice(0, 7), event: ev.id }); setToast(`${ev.title} created`); }} />
      )}
      <Toast msg={toast} onDone={() => setToast(null)} />
    </>
  );
}

function EventDrawer({ ev, today, onClose, onToast }: { ev: CampaignEvent; today: string; onClose: () => void; onToast: (m: string) => void }) {
  const s = useSession();
  const base = `/w/${s.workspace.slug}`;
  const extra = useEventExtra();
  const wallet = useStore((st) => st.walletCents);
  const [confirm, setConfirm] = useState(false);
  const [item, setItem] = useState({ label: "", owner: "" });
  const invitedId = extra.invites[ev.id];
  const canWrite = s.can("events.write");
  const canInvite = canWrite && s.can("messages.send");
  const pct = ev.expected ? Math.round((ev.rsvp / ev.expected) * 100) : 0;
  const ward = wardByName(ev.ward);
  const done = ev.logistics.filter((l) => l.done).length;
  const win = attendanceWindow(ev.date, today);
  const orgInitials = ev.organiser.split(" ").map((w) => w[0]).slice(0, 2).join("");
  void wallet; // re-render when the balance changes so the quote stays current

  return (
    <Drawer label={`Event: ${ev.title}`} onClose={onClose} width={430}>
      <div style={{ background: "var(--green-900)", padding: 24, color: "var(--cream-2)", position: "relative" }}>
        <button aria-label="Close" onClick={onClose} style={{ position: "absolute", right: 16, top: 16, border: "none", background: "rgba(255,255,255,.1)", color: "var(--cream-2)", width: 30, height: 30, borderRadius: 8, cursor: "pointer" }}>×</button>
        <div className="mono" style={{ fontSize: 10, letterSpacing: ".12em", textTransform: "uppercase", color: "var(--hero-eyebrow)" }}>{ev.type}</div>
        <div className="serif" style={{ fontWeight: 700, fontSize: 23, marginTop: 6, lineHeight: 1.2, paddingRight: 30 }}>{ev.title}</div>
        <div style={{ display: "flex", gap: 18, marginTop: 16 }}>
          {[["DATE", shortDate(ev.date)], ["TIME", ev.time], ["WARD", ev.ward]].map(([l, v]) => (
            <div key={l}><div className="mono" style={{ fontSize: 9, color: "var(--hero-muted)" }}>{l}</div><div style={{ fontWeight: 600, fontSize: 14, marginTop: 3 }}>{v}</div></div>
          ))}
        </div>
      </div>
      <div style={{ padding: "20px 24px 28px" }}>
        <div className="card" style={{ borderRadius: 13, padding: "16px 18px", marginBottom: 18 }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 10 }}>
            <div className="card-title">RSVPs</div>
            <div className="mono" style={{ fontSize: 12, color: "var(--muted)" }}>{n(ev.rsvp)} / {n(ev.expected)} · {pct}% fill</div>
          </div>
          <Bar pct={pct} color="var(--green-700)" height={9} />
          <div style={{ display: "flex", gap: 9, marginTop: 14 }}>
            {canInvite && (invitedId
              ? <Link href={`${base}/messages/${invitedId}`} className="btn btn-confirm" style={{ flex: 1, justifyContent: "center", fontSize: 12.5, borderRadius: 9 }}>✓ Invite sent · report →</Link>
              : <button className="btn btn-primary" style={{ flex: 1, justifyContent: "center", fontSize: 12.5, borderRadius: 9 }} onClick={() => setConfirm(true)}>📣 Send RSVP invite</button>)}
            <Link href={`${base}/geo${ward ? `?unit=${ward.id}` : ""}`} className="btn btn-ghost" style={{ fontSize: 12.5, borderRadius: 9, padding: "10px 14px" }}>Map</Link>
          </div>
          {extra.rsvpNotes[ev.id] && <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 10 }}>RSVP note: {extra.rsvpNotes[ev.id]}</div>}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 11 }}>
          <span className="eyebrow-lg">Logistics</span>
          <span className="mono" style={{ fontSize: 10.5, color: "var(--faint)" }}>{done}/{ev.logistics.length} done</span>
        </div>
        {ev.logistics.map((l, i) => (
          <div key={i} className={canWrite ? "row" : undefined} onClick={() => canWrite && toggleLogistic(ev.id, i)}
            style={{ display: "flex", alignItems: "center", gap: 11, padding: "10px 0", borderBottom: "1px solid var(--divider)", cursor: canWrite ? "pointer" : "default" }}>
            <span role="checkbox" aria-checked={l.done} aria-label={l.label} aria-disabled={!canWrite} tabIndex={canWrite ? 0 : -1} className="checkbox"
              onKeyDown={(e) => { if (canWrite && (e.key === " " || e.key === "Enter")) { e.preventDefault(); toggleLogistic(ev.id, i); } }}>{l.done ? "✓" : ""}</span>
            <span style={{ flex: 1, fontSize: 13, color: l.done ? "var(--muted-deco)" : "var(--ink)", textDecoration: l.done ? "line-through" : "none" }}>{l.label}</span>
            <span className="mono" style={{ fontSize: 10.5, color: "var(--muted-deco)" }}>{l.owner}</span>
          </div>
        ))}
        {canWrite && (
          <form onSubmit={(e) => { e.preventDefault(); addLogistic(ev.id, item.label, item.owner); setItem({ label: "", owner: "" }); }} style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <input className="input" aria-label="New logistics item" placeholder="Add item…" value={item.label} onChange={(e) => setItem({ ...item, label: e.target.value })} style={{ flex: 1.6, padding: "8px 11px", fontSize: 13 }} />
            <input className="input" aria-label="Owner" placeholder="Owner" value={item.owner} onChange={(e) => setItem({ ...item, owner: e.target.value })} style={{ flex: 1, padding: "8px 11px", fontSize: 13 }} />
            <button className="btn btn-ghost" disabled={!item.label.trim()} style={{ padding: "8px 12px" }}>Add</button>
          </form>
        )}

        <div className="eyebrow-lg" style={{ margin: "22px 0 11px" }}>Attendance</div>
        <AttendanceBlock ev={ev} win={win} canWrite={canWrite} note={extra.attendanceNotes[ev.id]} onToast={onToast} />

        <div className="eyebrow-lg" style={{ margin: "22px 0 11px" }}>Organiser</div>
        <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
          <Avatar text={orgInitials} bg="var(--green-tint)" fg="var(--green-700)" size={38} radius={10} />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 13.5, fontWeight: 600 }}>{ev.organiser}</div>
            {ev.orgPhone && <div className="mono" style={{ fontSize: 11, color: "var(--faint)" }}>{s.phone(ev.orgPhone, "Agent")}</div>}
          </div>
          {ev.orgPhone && s.phone(ev.orgPhone, "Agent").indexOf("•") === -1 && (
            <>
              <a className="btn btn-ghost" href={`tel:${ev.orgPhone}`} style={{ padding: "7px 11px", fontSize: 12 }}>Call</a>
              <a className="btn btn-ghost" href={`sms:${ev.orgPhone}`} style={{ padding: "7px 11px", fontSize: 12 }}>SMS</a>
            </>
          )}
        </div>
      </div>

      {confirm && <InviteConfirm ev={ev} onClose={() => setConfirm(false)} onSent={() => { setConfirm(false); onToast("RSVP invite queued"); }} />}
    </Drawer>
  );
}

function AttendanceBlock({ ev, win, canWrite, note, onToast }: { ev: CampaignEvent; win: "not_yet" | "open" | "locked"; canWrite: boolean; note?: string; onToast: (m: string) => void }) {
  const [count, setCount] = useState(ev.attendance !== undefined ? String(ev.attendance) : "");
  const [notes, setNotes] = useState(note ?? "");
  const rate = ev.attendance !== undefined && ev.expected ? Math.round((ev.attendance / ev.expected) * 100) : null;
  const badge = rate === null ? null : <span className={`badge ${rate >= 90 ? "b-green" : rate >= 60 ? "b-amber" : "b-red"}`}>ATTENDANCE {rate}% OF EXPECTED</span>;
  if (win === "not_yet") return <div style={{ fontSize: 12.5, color: "var(--faint)" }}>Attendance logging opens on {shortDate(ev.date)}. RSVP fill above is not attendance.</div>;
  if (win === "locked" || !canWrite) {
    return (
      <div style={{ fontSize: 12.5, color: "var(--faint)", display: "flex", flexDirection: "column", gap: 8 }}>
        {ev.attendance !== undefined ? <div><strong style={{ color: "var(--ink)" }}>{n(ev.attendance)}</strong> attended {badge}</div> : <div>No attendance logged.</div>}
        {note && <div>“{note}”</div>}
        {win === "locked" && <div>Locked: attendance can be logged within 48 h of the event.</div>}
      </div>
    );
  }
  const valid = /^\d{1,6}$/.test(count);
  return (
    <div className="card" style={{ borderRadius: 13, padding: "14px 16px" }}>
      {badge && <div style={{ marginBottom: 10 }}>{badge}</div>}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 10 }}>
        <Field label="Actual count"><input className="input mono" inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value.replace(/\D/g, ""))} placeholder="0" /></Field>
        <Field label="Notes"><input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Crowd, weather, issues…" /></Field>
      </div>
      <button className="btn btn-confirm" disabled={!valid} style={{ marginTop: 12 }} onClick={() => { logAttendance(ev.id, Number(count), notes.trim()); onToast("Attendance logged"); }}>
        {valid ? "Save attendance" : "Enter the count"}
      </button>
    </div>
  );
}

function InviteConfirm({ ev, onClose, onSent }: { ev: CampaignEvent; onClose: () => void; onSent: () => void }) {
  const q = quoteFor(ev);
  const [err, setErr] = useState<string | null>(null);
  const rows: [string, string][] = [
    ["Audience", `${ev.ward} · opted-in supporters only`],
    ["Recipients", n(q.recipients)],
    ["Parts", `${q.parts} SMS part each`],
    ["Cost", kes(q.costCents)],
    ["Balance after", kes(Math.max(0, q.balanceAfterCents))],
  ];
  return (
    <Modal label="Send RSVP invite" onClose={onClose} width={460}>
      <ModalHead eyebrow="RSVP invite" title={ev.title} onClose={onClose} />
      <div style={{ padding: "16px 24px 0" }}>
        <div className="card" style={{ borderRadius: 12, overflow: "hidden" }}>
          {rows.map(([l, v]) => (
            <div key={l} style={{ display: "flex", justifyContent: "space-between", padding: "10px 14px", borderBottom: "1px solid var(--divider)", fontSize: 13 }}>
              <span style={{ color: "var(--faint)" }}>{l}</span><strong className={l === "Cost" || l === "Balance after" ? "mono" : undefined}>{v}</strong>
            </div>
          ))}
        </div>
        <Note tone="green" icon="🔒" style={{ marginTop: 12 }}>Only supporters who opted in receive this. The STOP line is added automatically.</Note>
        {(q.blocked || err) && <Note tone="red" style={{ marginTop: 10 }}>{err ?? q.blocked}</Note>}
      </div>
      <ModalFoot>
        <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={onClose}>Cancel</button>
        <button className="btn btn-primary btn-lg" style={{ flex: 1.4 }} disabled={!!q.blocked}
          onClick={() => { const r = sendRsvpInvite(ev); if (r.ok) onSent(); else setErr(r.reason); }}>
          {q.blocked ?? `Send to ${n(q.recipients)}`}
        </button>
      </ModalFoot>
    </Modal>
  );
}

function PlanModal({ onClose, onCreated }: { onClose: () => void; onCreated: (ev: CampaignEvent) => void }) {
  const agents = useStore((st) => st.agents);
  const [f, setF] = useState<NewEvent>({ type: "Rally", title: "", date: "", time: "", expected: "", ward: "Lodwar Township", organiserId: agents[0]?.id ?? "", rsvpNote: "" });
  const set = (p: Partial<NewEvent>) => setF((x) => ({ ...x, ...p }));
  const ok = !!f.title.trim() && /^\d{4}-\d{2}-\d{2}$/.test(f.date);
  return (
    <Modal label="Plan an event" onClose={onClose} width={560}>
      <ModalHead eyebrow="New event" title="Plan an event" onClose={onClose} />
      <form onSubmit={(e) => { e.preventDefault(); if (ok) onCreated(createEvent(f)); }} style={{ padding: "18px 24px 0", display: "flex", flexDirection: "column", gap: 16 }}>
        <div>
          <span className="label">Type</span>
          <div role="group" aria-label="Event type" style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
            {EVENT_TYPES.map((t: EventType) => <button type="button" key={t} className="chip chip-sm" aria-pressed={f.type === t} onClick={() => set({ type: t })}>{t}</button>)}
          </div>
        </div>
        <Field label="Event name"><input className="input" autoFocus value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Lodwar Stadium Rally" /></Field>
        <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr 1fr", gap: 12 }}>
          <Field label="Date"><input className="input mono" type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} /></Field>
          <Field label="Time"><input className="input mono" value={f.time} onChange={(e) => set({ time: e.target.value })} placeholder="10:00am" /></Field>
          <Field label="Expected"><input className="input mono" inputMode="numeric" value={f.expected} onChange={(e) => set({ expected: e.target.value.replace(/\D/g, "") })} placeholder="2000" /></Field>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <Field label="Ward">
            <select className="input" value={f.ward} onChange={(e) => set({ ward: e.target.value })}>
              {CONSTITUENCIES.map((c) => (
                <optgroup key={c} label={c}>{WARDS.filter((w) => w.constituency === c).map((w) => <option key={w.id} value={w.name}>{w.name}</option>)}</optgroup>
              ))}
            </select>
          </Field>
          <Field label="Organiser">
            <select className="input" value={f.organiserId} onChange={(e) => set({ organiserId: e.target.value })}>
              {agents.map((a) => <option key={a.id} value={a.id}>{a.name} · {a.ward}</option>)}
            </select>
          </Field>
        </div>
        <Field label="RSVP note (optional)"><input className="input" value={f.rsvpNote} onChange={(e) => set({ rsvpNote: e.target.value })} placeholder="e.g. Bring your ID for the voter desk" /></Field>
        <Note tone="green" icon="📣">An RSVP invite SMS will be offered to opted-in supporters in this ward after you create the event.</Note>
        <ModalFoot>
          <button type="button" className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-confirm btn-lg" style={{ flex: 1.4 }} disabled={!ok}>{ok ? "Create event" : "Add name & date"}</button>
        </ModalFoot>
      </form>
    </Modal>
  );
}
