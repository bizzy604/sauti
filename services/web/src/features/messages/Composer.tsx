"use client";
import { cols as rg } from "@sauti/ui";
/** Broadcast composer (03 §9.3, prototype "Sauti Messages.dc.html" compose view). */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { detectEncoding, renderMerge, replaceTypography, REPLACEMENTS } from "@sauti/sms-codec";
import { Modal, ModalHead, Note } from "@/components/ui";
import { kes, n, now, rel } from "@/lib/format";
import { useSession } from "@/lib/session";
import { TAGS, WALLET } from "@/mocks/fixtures";
import { useStore } from "@/mocks/store";
import { createBroadcast, saveSegment, useTemplates } from "./actions";
import {
  aiVariants, composerDefaults, draftEstimate, filterAudience, isSchedulable, MERGE_TAGS,
  parseAudienceParam, reviewBlocker, SCHEDULE_TIMES, scheduleDates, scheduleInstant, scheduleSummary, selectionAudience,
  wardCatalog, wardOptedIn, type Channel, type Variant,
} from "./logic";
import { fillTemplate, templateVarCount } from "./templates";
import { darkSeg, SmsBubble, SummaryRow, WaBubble } from "./ui";

const CHANNELS: [Channel, string][] = [["sms", "✉ SMS"], ["wa", "⬤ WhatsApp"], ["both", "Both"]];
const CHANNEL_LABEL: Record<Channel, string> = { sms: "SMS", wa: "WhatsApp", both: "SMS + WhatsApp" };

export function Composer() {
  const s = useSession();
  const router = useRouter();
  const params = useSearchParams();
  const base = `/w/${s.workspace.slug}`;
  const candidate = s.workspace.candidateName;
  const contacts = useStore((st) => st.contacts);
  const senderIds = useStore((st) => st.senderIds);
  const segments = useStore((st) => st.segments);
  const events = useStore((st) => st.events);
  const broadcasts = useStore((st) => st.broadcasts);
  const walletCents = useStore((st) => st.walletCents);
  const optOutLine = useStore((st) => st.settings.optOutLine);
  const templates = useTemplates().filter((t) => t.status === "APPROVED");

  // ---- deep links: ?audience=contact:<id>|selection:<ids>, ?ward=<name> ----
  const deepIds = parseAudienceParam(params.get("audience"));
  const deepWard = params.get("ward");
  const [selectionIds, setSelectionIds] = useState<string[] | null>(deepIds);
  const [defaults] = useState(() => composerDefaults(candidate));
  const [wards, setWards] = useState<string[]>(deepWard ? [deepWard] : deepIds ? [] : defaults.wards);
  const [tags, setTags] = useState<string[]>(deepWard || deepIds ? [] : defaults.tags);
  const [segmentId, setSegmentId] = useState("");

  const [body, setBody] = useState(defaults.body);
  const [channel, setChannel] = useState<Channel>("sms");
  const approved = senderIds.filter((x) => x.status === "APPROVED");
  const [sender, setSender] = useState(approved[0]?.value ?? "");
  const [templateId, setTemplateId] = useState("");
  const [vars, setVars] = useState<string[]>([]);
  const [dispatch, setDispatch] = useState<"now" | "later">("now");
  const dates = useMemo(() => scheduleDates(now(), events.map((e) => e.date)), [events]);
  const [sched, setSched] = useState<{ ymd: string; time: string }>({ ymd: dates[1]!.ymd, time: SCHEDULE_TIMES[2]! });
  const [modal, setModal] = useState<null | "review" | "schedule">(null);
  const [ai, setAi] = useState<{ loading: boolean; variants: Variant[] | null }>({ loading: false, variants: null });
  const [undo, setUndo] = useState<string | null>(null);
  const [segName, setSegName] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const ta = useRef<HTMLTextAreaElement>(null);

  // draft persistence per workspace (03 §6.4); after mount to keep SSR markup stable
  const draftKey = `sauti:draft:${s.workspace.slug}`;
  const loaded = useRef(false);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(draftKey);
      // Restoring after mount keeps SSR markup stable (sessionStorage is client-only), so setState here is intended.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (raw) { const d = JSON.parse(raw) as { body?: string; channel?: Channel }; if (typeof d.body === "string") setBody(d.body); if (d.channel) setChannel(d.channel); }
    } catch { /* storage unavailable */ }
    loaded.current = true;
  }, [draftKey]);
  useEffect(() => {
    if (!loaded.current) return;
    try { sessionStorage.setItem(draftKey, JSON.stringify({ body, channel })); } catch { /* ignore */ }
  }, [draftKey, body, channel]);

  const selected = selectionIds ? contacts.filter((c) => selectionIds.includes(c.id)) : null;
  const audience = selected ? selectionAudience(selected, candidate) : filterAudience(wards, tags, candidate);
  const template = templates.find((t) => t.id === templateId);
  const draft = { body: channel === "wa" ? "" : body, channel, optOutLine, audience, smsRateCents: WALLET.smsRateCents, waRateCents: WALLET.waRateCents, templateChosen: !!template };
  const est = draftEstimate(draft);
  const blocker = reviewBlocker(draft, est, walletCents);
  const insufficient = blocker === "Top up required";
  const totalRecipients = est.smsRecipients + est.waRecipients;

  const sampleContact = selected?.find((c) => c.consent === "OPTED_IN");
  const sample = { first_name: sampleContact?.first ?? "Akiru", ward: sampleContact?.ward ?? audience.wards[0] ?? "Kalokol", candidate };
  const previewSms = renderMerge(body, sample) + optOutLine;
  const previewWa = template ? renderMerge(fillTemplate(template.body, vars), sample) : "";
  const rawEnc = detectEncoding(body);
  const replaceable = rawEnc.offendingChars.some((c) => REPLACEMENTS[c]);
  const schedOk = isSchedulable(sched.ymd, sched.time, now());
  const schedText = scheduleSummary(sched.ymd, sched.time, now());

  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const insert = (tok: string) => {
    const el = ta.current;
    if (!el) { setBody((b) => (b + " " + tok).trim()); return; }
    const a = el.selectionStart ?? body.length, z = el.selectionEnd ?? body.length;
    const next = body.slice(0, a) + tok + body.slice(z);
    setBody(next);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + tok.length, a + tok.length); });
  };
  const runAi = () => {
    setAi({ loading: true, variants: null });
    setTimeout(() => setAi({ loading: false, variants: aiVariants(body, optOutLine, candidate) }), 650);
  };
  const pickTemplate = (id: string) => {
    setTemplateId(id);
    const t = templates.find((x) => x.id === id);
    setVars(t ? Array.from({ length: templateVarCount(t.body) }, (_, i) => t.defaults[i] ?? "") : []);
  };
  const applySegment = (id: string) => {
    setSegmentId(id);
    const seg = segments.find((x) => x.id === id);
    if (seg) { setWards(seg.wards); setTags(seg.tags); }
  };
  const defaultTitle = (template && channel === "wa" ? template.name.replace(/_/g, " ") : body.replace(/\{[a-z_]+\}/g, "").replace(/^[^A-Za-z]*(Hujambo|Habari)!?\s*/i, "").split(/[.!?]/)[0] ?? "").trim().slice(0, 48) || "Untitled broadcast";
  const openReview = () => { setTitle(defaultTitle); setModal("review"); };
  const confirm = () => {
    const id = createBroadcast({
      title: title.trim() || defaultTitle, body: channel === "wa" ? previewWa : body,
      channel: channel === "sms" ? "SMS" : channel === "wa" ? "WhatsApp" : "SMS + WA", sender,
      recipients: est.smsRecipients, waRecipients: est.waRecipients, parts: est.parts, segments: est.segments, costCents: est.costCents,
      audienceLabel: audience.label, wards: audience.wards,
      scheduledFor: dispatch === "later" ? scheduleInstant(sched.ymd, sched.time).toISOString() : undefined,
    });
    try { sessionStorage.removeItem(draftKey); } catch { /* ignore */ }
    router.push(`${base}/messages/${id}`);
  };

  const wardList = wardCatalog();
  const catalog = [...wardList, ...wards.filter((w) => !wardList.includes(w))];
  const allActive = !selected && !wards.length && !tags.length && !segmentId;
  const counterColor = est.counter.parts > 1 ? "var(--brick)" : est.counter.remainingInPart < 20 ? "var(--amber-text)" : "var(--green-700)";

  return (
    <>
      <div style={{ padding: "22px 32px 0", display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
        <div>
          <div className="eyebrow-lg" style={{ fontSize: 11, letterSpacing: ".14em", color: "var(--brick)", marginBottom: 6 }}>New Broadcast</div>
          <h1 className="h1" style={{ fontSize: 26, letterSpacing: "-.01em" }}>Compose a message</h1>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <Link href={`${base}/messages/templates`} style={{ fontSize: 12, fontWeight: 600, color: "var(--green-700)", textDecoration: "none" }}>WhatsApp templates →</Link>
          <div aria-label="Steps" className="mono" style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11, color: "var(--faint)" }}>
            <span style={{ color: "var(--green-700)" }}>●</span> Compose <span style={{ color: "var(--border-btn)" }}>→</span> Audience <span style={{ color: "var(--border-btn)" }}>→</span> Review
          </div>
        </div>
      </div>

      <div style={{ padding: "20px 32px 40px", display: "grid", ...rg("minmax(0,1.5fr) minmax(320px,1fr)", { lg: "1fr" }), gap: 22, alignItems: "start", maxWidth: 1620, width: "100%" }}>
        {/* LEFT */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20, minWidth: 0 }}>
          <section className="card" style={{ padding: "20px 22px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
              <div className="eyebrow-lg">Channel</div>
              <div className="seg" role="group" aria-label="Channel">
                {CHANNELS.map(([v, l]) => <button key={v} type="button" aria-pressed={channel === v} onClick={() => setChannel(v)}>{l}</button>)}
              </div>
            </div>

            {channel !== "wa" && (
              <>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8, gap: 12 }}>
                  <label className="eyebrow-lg" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    Sender ID ·
                    <select aria-label="Sender ID" value={sender} onChange={(e) => setSender(e.target.value)} className="mono"
                      style={{ border: "1px solid var(--border-warm)", borderRadius: 6, background: "var(--input)", color: "var(--green-700)", fontWeight: 600, fontSize: 11, padding: "3px 6px" }}>
                      {senderIds.map((x) => (
                        <option key={x.value} value={x.value} disabled={x.status !== "APPROVED"}>{x.value}{x.status !== "APPROVED" ? " · pending CA approval" : ""}</option>
                      ))}
                    </select>
                  </label>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, position: "relative" }}>
                    {undo !== null && <button type="button" onClick={() => { setBody(undo); setUndo(null); }} style={{ border: "none", background: "none", color: "var(--green-700)", fontSize: 11.5, fontWeight: 600, textDecoration: "underline", cursor: "pointer" }}>Undo AI rewrite</button>}
                    <button type="button" className="btn btn-secondary" onClick={runAi} disabled={ai.loading || !body.trim()} aria-expanded={!!ai.variants} style={{ fontSize: 11.5, padding: "6px 12px" }}>
                      {ai.loading ? <span className="pulse">✦ Drafting…</span> : "✦ AI assist"}
                    </button>
                    {ai.variants && (
                      <div role="dialog" aria-label="AI variants" style={{ position: "absolute", top: "100%", right: 0, marginTop: 8, width: 380, background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12, boxShadow: "var(--shadow-modal)", padding: 10, zIndex: 30 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "2px 4px 8px" }}>
                          <span className="eyebrow">Rewrites · your draft is untouched</span>
                          <button aria-label="Close" onClick={() => setAi({ loading: false, variants: null })} style={{ border: "none", background: "none", cursor: "pointer", color: "var(--faint)" }}>×</button>
                        </div>
                        {ai.variants.length === 0 && <div style={{ fontSize: 12.5, color: "var(--faint)", padding: 6 }}>AI unavailable right now.</div>}
                        {ai.variants.map((v, i) => (
                          <div key={i} style={{ borderTop: i ? "1px solid var(--divider)" : "none", padding: "9px 4px" }}>
                            <div style={{ fontSize: 12.5, lineHeight: 1.45 }}>{v.text}</div>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
                              <span className="mono" style={{ fontSize: 10.5, color: v.analysis.parts > 1 ? "var(--brick)" : "var(--faint)" }}>{v.analysis.parts} part{v.analysis.parts === 1 ? "" : "s"} · {v.analysis.encoding}</span>
                              <button className="btn btn-confirm" style={{ fontSize: 11.5, padding: "5px 11px" }} onClick={() => { setUndo(body); setBody(v.text); setAi({ loading: false, variants: null }); }}>Use this</button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <textarea ref={ta} aria-label="Message body" value={body} onChange={(e) => setBody(e.target.value)}
                  style={{ width: "100%", minHeight: 120, resize: "vertical", border: "1px solid var(--border-warm)", borderRadius: 10, padding: "14px 15px", fontSize: 14, lineHeight: 1.5, color: "var(--ink)", background: "var(--input)", fontFamily: "var(--font-sans)", outline: "none" }} />

                <div className="mono" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 11, fontSize: 11, color: "var(--faint)", gap: 12, flexWrap: "wrap" }}>
                  <div aria-live="polite" style={{ display: "flex", gap: 14 }}>
                    <span><span style={{ color: counterColor, fontWeight: 600 }}>{est.counter.units}</span> {est.counter.encoding === "GSM-7" ? "chars" : "units"} incl. opt-out</span>
                    <span>{est.approx ? "up to " : ""}{est.counter.parts} SMS part{est.counter.parts === 1 ? "" : "s"}</span>
                    <span>{est.counter.encoding}</span>
                  </div>
                  <span style={{ color: "var(--brick)" }}>STOP line auto-appended</span>
                </div>

                {rawEnc.encoding === "UCS-2" && (
                  <Note tone="amber" icon="⚠" style={{ marginTop: 12 }}>
                    These characters switch the message to UCS-2 (70 chars per part): <span className="mono" style={{ fontWeight: 700 }}>{rawEnc.offendingChars.join(" ")}</span>
                    <span style={{ display: "inline-flex", gap: 8, marginLeft: 10 }}>
                      {replaceable && <button className="btn btn-ghost" style={{ fontSize: 11.5, padding: "4px 10px" }} onClick={() => setBody(replaceTypography(body))}>Replace</button>}
                      <button className="btn btn-ghost" style={{ fontSize: 11.5, padding: "4px 10px" }} onClick={() => setBody(Array.from(replaceTypography(body)).filter((c) => !detectEncoding(c).offendingChars.length).join(""))}>Remove the rest</button>
                    </span>
                  </Note>
                )}
                {audience.mergeStats.ucs2Recipients > 0 && rawEnc.encoding === "GSM-7" && (
                  <div className="mono" style={{ fontSize: 11, color: "var(--amber-text)", marginTop: 8 }}>
                    up to {est.parts} parts · {audience.mergeStats.ucs2Recipients} recipients UCS-2 (names with ï, ë)
                  </div>
                )}

                <div style={{ display: "flex", gap: 7, marginTop: 14, flexWrap: "wrap", alignItems: "center" }}>
                  <span className="mono" style={{ fontSize: 10, color: "var(--faint)", letterSpacing: ".06em" }}>QUICK FIELDS</span>
                  {MERGE_TAGS.map((m) => (
                    <button key={m} type="button" onClick={() => insert(m)} className="mono" style={{ background: "var(--cream)", color: "var(--muted)", border: "1px solid #E8E0CF", borderRadius: 6, padding: "5px 10px", fontSize: 11, cursor: "pointer" }}>{m}</button>
                  ))}
                </div>
              </>
            )}

            {channel !== "sms" && (
              <div style={{ marginTop: channel === "both" ? 20 : 0, paddingTop: channel === "both" ? 18 : 0, borderTop: channel === "both" ? "1px solid var(--divider-head)" : "none" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <div className="eyebrow-lg">WhatsApp template · approved only</div>
                  <Link href={`${base}/messages/templates`} style={{ fontSize: 11.5, color: "var(--green-700)", fontWeight: 600, textDecoration: "none" }}>Manage →</Link>
                </div>
                <select aria-label="WhatsApp template" className="input" value={templateId} onChange={(e) => pickTemplate(e.target.value)}>
                  <option value="">Choose a template…</option>
                  {templates.map((t) => <option key={t.id} value={t.id}>{t.name} · {t.category.toLowerCase()} · {t.language}</option>)}
                </select>
                {template && (
                  <div style={{ marginTop: 12 }}>
                    <div style={{ fontSize: 12.5, color: "var(--muted)", background: "var(--cream)", borderRadius: 8, padding: "10px 12px", lineHeight: 1.5 }} className="mono">{template.body}</div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(180px,1fr))", gap: 10, marginTop: 10 }}>
                      {vars.map((v, i) => (
                        <label key={i} style={{ display: "block" }}>
                          <span className="label">{`{{${i + 1}}}`} maps to</span>
                          <input className="input mono" style={{ fontSize: 12.5, padding: "8px 10px" }} value={v} onChange={(e) => setVars(vars.map((x, j) => (j === i ? e.target.value : x)))} list="merge-tags" />
                        </label>
                      ))}
                    </div>
                    <datalist id="merge-tags">{MERGE_TAGS.map((m) => <option key={m} value={m} />)}</datalist>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* audience */}
          <section className="card" style={{ padding: "20px 22px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16, gap: 10, flexWrap: "wrap" }}>
              <h2 className="card-title" style={{ margin: 0 }}>Audience</h2>
              <div style={{ display: "flex", alignItems: "center", gap: 7, background: "var(--green-tint)", border: "1px solid var(--green-tint-border)", borderRadius: 20, padding: "5px 11px", fontSize: 11, color: "var(--green-700)", fontWeight: 600 }}>🔒 OPTED-IN ONLY · DPA enforced</div>
            </div>

            {selected ? (
              <div style={{ background: "var(--cream)", borderRadius: 10, padding: "14px 16px" }}>
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>{audience.label}</div>
                <div className="mono" style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 6 }}>
                  {n(audience.selected ?? 0)} selected · <span style={{ color: "var(--green-700)", fontWeight: 600 }}>{n(audience.recipients)} opted-in will receive</span> · <span style={{ color: (audience.skipped ?? 0) ? "var(--brick)" : "var(--faint)" }}>{n(audience.skipped ?? 0)} skipped (pending/revoked)</span>
                </div>
                <button type="button" onClick={() => { setSelectionIds(null); setWards(defaults.wards); setTags(defaults.tags); router.replace(`${base}/messages`); }} style={{ marginTop: 10, border: "none", background: "none", padding: 0, color: "var(--green-700)", fontWeight: 600, fontSize: 12, cursor: "pointer", textDecoration: "underline" }}>Use ward & tag filters instead</button>
              </div>
            ) : (
              <>
                <div style={{ marginBottom: 14 }}>
                  <button type="button" className="chip" aria-pressed={allActive} onClick={() => { setWards([]); setTags([]); setSegmentId(""); }}>
                    All opted-in supporters <span className="mono" style={{ opacity: .6, fontSize: 10 }}>{n(filterAudience([], [], candidate).recipients)}</span>
                  </button>
                </div>
                <div className="eyebrow-lg" style={{ marginBottom: 9 }}>Wards <span style={{ color: "var(--fainter-deco)" }}>· tap to include</span></div>
                <div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginBottom: 18 }}>
                  {catalog.map((w) => (
                    <button key={w} type="button" className="chip" aria-pressed={wards.includes(w)} onClick={() => { setWards(toggle(wards, w)); setSegmentId(""); }}>
                      {w} <span className="mono" style={{ opacity: .6, fontSize: 10 }}>{n(wardOptedIn(w))}</span>
                    </button>
                  ))}
                </div>
                <div className="eyebrow-lg" style={{ marginBottom: 9 }}>Tags</div>
                <div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginBottom: 18 }}>
                  {TAGS.map((t) => (
                    <button key={t} type="button" className="chip" aria-pressed={tags.includes(t)} onClick={() => { setTags(toggle(tags, t)); setSegmentId(""); }}>#{t}</button>
                  ))}
                </div>
                <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", borderTop: "1px solid var(--divider)", paddingTop: 14 }}>
                  <select aria-label="Segment" value={segmentId} onChange={(e) => applySegment(e.target.value)} className="input" style={{ width: "auto", minWidth: 210, padding: "8px 11px", fontSize: 13 }}>
                    <option value="">Segment…</option>
                    {segments.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </select>
                  {segName === null ? (
                    <button type="button" className="btn btn-ghost" style={{ fontSize: 12, padding: "8px 12px" }} disabled={!wards.length && !tags.length} onClick={() => setSegName("")}>Save as segment</button>
                  ) : (
                    <form onSubmit={(e) => { e.preventDefault(); if (segName.trim()) { setSegmentId(saveSegment(segName, wards, tags)); setSegName(null); } }} style={{ display: "flex", gap: 6 }}>
                      <input autoFocus aria-label="Segment name" className="input" style={{ width: 200, padding: "8px 11px", fontSize: 13 }} placeholder="Segment name" value={segName} onChange={(e) => setSegName(e.target.value)} />
                      <button className="btn btn-confirm" style={{ fontSize: 12, padding: "8px 12px" }} disabled={!segName.trim()}>Save</button>
                      <button type="button" className="btn btn-ghost" style={{ fontSize: 12, padding: "8px 12px" }} onClick={() => setSegName(null)}>Cancel</button>
                    </form>
                  )}
                </div>
              </>
            )}
            <div className="mono" style={{ display: "flex", gap: 16, marginTop: 14, fontSize: 11, color: "var(--muted)" }}>
              <span><strong style={{ color: "var(--ink)" }}>{n(audience.recipients)}</strong> SMS-eligible</span>
              <span><strong style={{ color: "var(--ink)" }}>{n(audience.waEligible)}</strong> WhatsApp-eligible</span>
            </div>
          </section>
        </div>

        {/* RIGHT */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20, minWidth: 0 }}>
          <section aria-label="Estimate" style={{ background: insufficient ? "#5A1F18" : "var(--green-900)", borderRadius: 16, padding: "22px 24px", color: "var(--cream-2)", position: "sticky", top: 96, zIndex: 2 }}>
            <div className="mono" style={{ fontSize: 10, letterSpacing: ".14em", textTransform: "uppercase", color: "var(--hero-eyebrow)" }}>Estimate</div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 8 }}>
              <span style={{ fontWeight: 700, fontSize: 40, letterSpacing: "-.02em" }}>{n(totalRecipients)}</span>
              <span style={{ fontSize: 13, color: "var(--hero-muted)" }}>recipients</span>
            </div>
            {channel === "both" && <div className="mono" style={{ fontSize: 11, color: "var(--hero-muted)" }}>{n(est.smsRecipients)} SMS · {n(est.waRecipients)} WhatsApp</div>}
            <div style={{ height: 1, background: "rgba(255,255,255,.1)", margin: "16px 0" }} />
            <div style={{ display: "flex", flexDirection: "column", gap: 11, fontSize: 13 }}>
              <Row k="Channel" v={CHANNEL_LABEL[channel]} />
              {channel !== "wa" && <Row k="SMS parts each" v={`${est.approx ? "up to " : ""}${est.parts}`} />}
              <Row k="Total segments" v={n(est.segments)} mono />
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", paddingTop: 11, borderTop: "1px solid rgba(255,255,255,.1)" }}>
                <span style={{ color: "var(--hero-muted)" }}>Estimated cost</span>
                <span style={{ fontWeight: 700, fontSize: 22, color: insufficient ? "#F2B8AD" : undefined }}>{kes(est.costCents)}</span>
              </div>
              {insufficient && (
                <div style={{ fontSize: 12, color: "#F2D3CC" }}>
                  Balance {kes(walletCents)}. {s.canAccount("billing.manage") ? <Link href={`${base}/settings/messaging`} style={{ color: "var(--cream-2)", fontWeight: 700 }}>Top up via M-Pesa →</Link> : "Ask the account owner to top up."}
                </div>
              )}
            </div>
            <div style={{ marginTop: 18 }}>
              <div className="mono" style={{ fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--hero-eyebrow)", marginBottom: 9 }}>Dispatch</div>
              <div role="group" aria-label="Dispatch" style={{ display: "flex", gap: 6, background: "rgba(255,255,255,.06)", padding: 4, borderRadius: 9 }}>
                <button type="button" aria-pressed={dispatch === "now"} style={darkSeg(dispatch === "now")} onClick={() => setDispatch("now")}>Send now</button>
                <button type="button" aria-pressed={dispatch === "later"} style={darkSeg(dispatch === "later")} onClick={() => { setDispatch("later"); setModal("schedule"); }}>Schedule</button>
              </div>
              {dispatch === "later" && (
                <div className="mono" style={{ fontSize: 11, color: "var(--cream-2)", marginTop: 8 }}>
                  {schedText} · EAT <button onClick={() => setModal("schedule")} style={{ border: "none", background: "none", color: "var(--hero-eyebrow)", textDecoration: "underline", cursor: "pointer", fontSize: 11 }}>Change</button>
                </div>
              )}
            </div>
            <button type="button" className="btn btn-primary btn-lg" disabled={!!blocker || (dispatch === "later" && !schedOk)} onClick={openReview}
              style={{ width: "100%", marginTop: 18, borderRadius: 10, padding: 14, boxShadow: blocker ? "none" : "0 2px 8px rgba(162,58,46,.3)" }}>
              {blocker ?? (dispatch === "later" && !schedOk ? "Pick a future time" : "Review & Send →")}
            </button>
            <div style={{ textAlign: "center", marginTop: 10, fontSize: 11, color: "var(--hero-eyebrow)" }}>Scheduled sends are cancellable up to 5 min before dispatch</div>
          </section>

          <section className="card" style={{ padding: "18px 20px" }}>
            <div className="eyebrow-lg" style={{ marginBottom: 13 }}>Preview · {sample.first_name}, {sample.ward}</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {channel !== "wa" && <SmsBubble sender={sender || "SENDER"} when="now" text={previewSms} />}
              {channel !== "sms" && (template ? <WaBubble name={template.name} text={previewWa} /> : <div style={{ fontSize: 12.5, color: "var(--faint)" }}>Choose a WhatsApp template to preview it.</div>)}
            </div>
          </section>

          <section className="card" style={{ overflow: "hidden" }}>
            <div className="card-title" style={{ padding: "15px 20px 12px", borderBottom: "1px solid var(--divider-head)" }}>Recent Broadcasts</div>
            {broadcasts.slice(0, 3).map((r) => (
              <Link key={r.id} href={`${base}/messages/${r.id}`} className="row" style={{ display: "block", padding: "13px 20px", borderBottom: "1px solid var(--divider)", color: "var(--ink)", textDecoration: "none" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{r.title}</div>
                  <span className="mono" style={{ fontSize: 10, color: "var(--muted-deco)", whiteSpace: "nowrap" }}>{r.status && r.status !== "SENT" ? r.status : `${rel(r.at)} ago`}</span>
                </div>
                <div className="mono" style={{ display: "flex", gap: 12, marginTop: 5, fontSize: 11, color: "var(--faint)" }}>
                  <span>{n(r.sent)} sent</span><span style={{ color: "var(--green-700)" }}>{r.rate} delivered</span><span>{r.channel}</span>
                </div>
              </Link>
            ))}
          </section>
        </div>
      </div>

      {modal === "schedule" && (
        <Modal label="Schedule dispatch" width={460} onClose={() => { setModal(null); if (!schedOk) setDispatch("now"); }}>
          <ModalHead eyebrow="Dispatch" title="Schedule dispatch" onClose={() => { setModal(null); if (!schedOk) setDispatch("now"); }} />
          <div style={{ padding: "6px 24px 0", fontSize: 12.5, color: "var(--faint)" }}>Cancellable up to 5 minutes before send.</div>
          <div style={{ padding: "18px 24px 0" }}>
            <div className="eyebrow-lg" style={{ marginBottom: 9 }}>Date</div>
            <div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginBottom: 20 }}>
              {dates.map((d) => <button key={d.ymd} type="button" className="chip" aria-pressed={sched.ymd === d.ymd} onClick={() => setSched({ ...sched, ymd: d.ymd })}>{d.label}</button>)}
            </div>
            <div className="eyebrow-lg" style={{ marginBottom: 9 }}>Time</div>
            <div style={{ display: "flex", gap: 7, flexWrap: "wrap", alignItems: "center" }}>
              {SCHEDULE_TIMES.map((t) => {
                const ok = isSchedulable(sched.ymd, t, now());
                return <button key={t} type="button" className="chip" disabled={!ok} title={ok ? undefined : "Already past"} aria-pressed={sched.time === t} onClick={() => setSched({ ...sched, time: t })} style={ok ? undefined : { opacity: .45, cursor: "not-allowed" }}>{t}</button>;
              })}
              <label className="mono" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, color: "var(--faint)" }}>
                Custom <input type="time" aria-label="Custom time" value={sched.time} onChange={(e) => setSched({ ...sched, time: e.target.value })} className="input" style={{ width: 120, padding: "6px 9px", fontSize: 13 }} />
              </label>
            </div>
            <div style={{ background: schedOk ? "var(--green-tint)" : "var(--red-tint)", border: `1px solid ${schedOk ? "var(--green-tint-border)" : "var(--red-tint-border)"}`, borderRadius: 11, padding: "12px 14px", marginTop: 20, fontSize: 13, color: schedOk ? "var(--green-700)" : "var(--brick)" }}>
              {schedOk ? <>Will send <strong>{schedText}</strong> · EAT (GMT+3)</> : <>That time is in the past or less than 5 minutes away.</>}
            </div>
          </div>
          <div style={{ display: "flex", gap: 11, padding: "18px 24px 22px" }}>
            <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={() => { setModal(null); if (!schedOk) setDispatch("now"); }}>Cancel</button>
            <button className="btn btn-lg" style={{ flex: 1.4, background: "var(--green-900)", color: "var(--cream-2)" }} disabled={!schedOk}
              onClick={() => { setDispatch("later"); if (blocker) setModal(null); else openReview(); }}>Set schedule</button>
          </div>
        </Modal>
      )}

      {modal === "review" && (
        <Modal label="Confirm before sending" width={560} onClose={() => setModal(null)}>
          <ModalHead eyebrow="Step 3 · Review" title="Confirm before sending" onClose={() => setModal(null)} />
          <div style={{ padding: "18px 24px 0" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 16 }}>
              {channel !== "wa" && <SmsBubble sender={sender} when={dispatch === "later" ? schedText : "now"} text={previewSms} />}
              {channel !== "sms" && template && <WaBubble name={template.name} text={previewWa} />}
            </div>
            <label style={{ display: "block", marginBottom: 14 }}>
              <span className="label">Broadcast name (for reports)</span>
              <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12, overflow: "hidden" }}>
              <SummaryRow k="Channel">{CHANNEL_LABEL[channel]}</SummaryRow>
              {channel !== "wa" && <SummaryRow k="Sender ID"><span className="mono">{sender}</span></SummaryRow>}
              <SummaryRow k="Recipients">{n(est.smsRecipients)} opted-in{channel === "both" ? ` + ${n(est.waRecipients)} WhatsApp` : ""}{channel === "wa" ? `${n(est.waRecipients)} WhatsApp opted-in` : ""}</SummaryRow>
              {channel !== "wa" && <SummaryRow k="SMS parts each">{est.approx ? "up to " : ""}{est.parts} · {est.counter.encoding}</SummaryRow>}
              <SummaryRow k="Dispatch">
                {dispatch === "later" ? `Scheduled · ${schedText}` : "Send immediately"}
                <button onClick={() => setModal("schedule")} style={{ border: "none", background: "none", color: "var(--green-700)", textDecoration: "underline", cursor: "pointer", marginLeft: 6, fontSize: 11.5 }}>Edit</button>
              </SummaryRow>
              <SummaryRow k="Estimated cost" last><span style={{ fontSize: 16, fontWeight: 700 }}>{kes(est.costCents)}</span></SummaryRow>
            </div>
            <Note tone="green" icon="🔒" style={{ marginTop: 14 }}>
              All {n(totalRecipients)} recipients have <strong>consent_status = OPTED_IN</strong>{channel !== "sms" ? " (and WhatsApp opt-in for WhatsApp)" : ""}. Revoked and pending contacts are automatically excluded.{channel !== "wa" && <> The opt-out line <span className="mono">&ldquo;{optOutLine.trim()}&rdquo;</span> is appended.</>}
            </Note>
          </div>
          <div style={{ display: "flex", gap: 11, padding: "18px 24px 22px" }}>
            <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={() => setModal(null)}>Back to edit</button>
            <button className="btn btn-confirm btn-lg" style={{ flex: 1.4 }} disabled={!!blocker || (dispatch === "later" && !schedOk)} onClick={confirm}>
              {dispatch === "later" ? "Schedule send" : `Send to ${n(totalRecipients)}`}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

function Row({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between" }}>
      <span style={{ color: "var(--hero-muted)" }}>{k}</span>
      <span className={mono ? "mono" : undefined} style={{ fontWeight: 600 }}>{v}</span>
    </div>
  );
}
