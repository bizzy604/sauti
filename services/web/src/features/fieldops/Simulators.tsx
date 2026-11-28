"use client";
import { useEffect, useRef, useState } from "react";
import type { Agent } from "@/mocks/fixtures";
import { now } from "@/lib/format";
import { recordFieldLog } from "./actions";
import { USSD_SPEC, start, step, type UssdContext, type UssdResult } from "./ussd";
import { WA_INITIAL, waExpectsText, waReduce, waReplies, waTranscript, type WaAction, type WaState } from "./wa";

const clock = () => new Date(now().getTime() + 3 * 3_600_000).toISOString().slice(11, 16); // EAT

const KEYS: [string, string][] = [["1", ""], ["2", "ABC"], ["3", "DEF"], ["4", "GHI"], ["5", "JKL"], ["6", "MNO"], ["7", "PQRS"], ["8", "TUV"], ["9", "WXYZ"], ["*", ""], ["0", "+"], ["#", ""]];

/** Nokia-style USSD phone: a thin renderer over the menu interpreter (Training mode, writes sandbox logs). */
export function UssdPhone({ code, agent, ctx, onLogged }: { code: string; agent: Agent | undefined; ctx: UssdContext; onLogged: (msg: string) => void }) {
  const [buffer, setBuffer] = useState("");
  const [r, setR] = useState<UssdResult | null>(null);
  const [dialError, setDialError] = useState<string | null>(null);
  const [lastEmitted, setLastEmitted] = useState(false);

  const reset = () => { setR(null); setBuffer(""); setDialError(null); setLastEmitted(false); };
  const send = (input: string) => {
    if (!r) return;
    const next = step(USSD_SPEC, r.session, input, ctx);
    setR(next);
    setBuffer("");
    if (next.emit && agent) {
      recordFieldLog(agent, "USSD", next.emit);
      setLastEmitted(true);
      onLogged(next.emit.kind === "incident" ? "Incident reported via USSD" : "USSD log received");
    }
  };
  const press = (k: string) => {
    if (!r) { setDialError(null); setBuffer((b) => (b + k).slice(0, 16)); return; }
    if (r.screen.end) return;
    if (r.screen.expects === "choice") { send(k); return; }
    setBuffer((b) => (b + k).slice(0, 8));
  };
  const call = () => {
    if (!r) {
      const dialed = buffer || code;
      if (dialed !== code) { setDialError(`Unknown service.\nDial ${code} for Sauti.`); setBuffer(""); return; }
      setR(start(USSD_SPEC, ctx)); setBuffer(""); return;
    }
    if (r.screen.end) { reset(); return; }
    if (r.screen.expects === "digits") send(buffer);
  };
  const clear = () => setBuffer((b) => b.slice(0, -1));

  let screenText: string, inputLine: string, softLeft = "", softRight = "", hint: string, callLabel = "Call", endLabel = "End";
  if (!r) {
    screenText = dialError ?? "Enter number to dial the Sauti field shortcode.";
    inputLine = buffer || code; softLeft = "Clear"; softRight = "Call"; hint = `Type ${code} then press Call`;
  } else if (r.screen.end) {
    screenText = r.screen.text; inputLine = "Session ended"; softRight = "Exit"; callLabel = "Replay"; endLabel = "Done";
    hint = lastEmitted ? "✓ Manager sees this within 5 seconds" : "Session ended · nothing logged";
  } else if (r.screen.expects === "choice") {
    screenText = r.screen.text; inputLine = `Press ${r.screen.options[0]}–${r.screen.options.at(-1)}`; softLeft = "Back"; softRight = "Select"; callLabel = "OK";
    hint = r.session.screen === "campaign" ? "Two assignments, so the campaign step shows" : `Pick an option (${r.screen.options[0]}–${r.screen.options.at(-1)})`;
  } else {
    screenText = r.screen.text; inputLine = r.screen.mask ? "•".repeat(buffer.length) || "_" : buffer || "_"; softLeft = "Clear"; softRight = "OK"; callLabel = "OK";
    hint = r.screen.mask ? "Training mode: any 6 digits, then OK" : "Type a number, then OK";
  }

  return (
    <div>
      <div tabIndex={0} role="application" aria-label="USSD phone simulator. Type digits, Enter to send, Escape to end."
        onKeyDown={(e) => {
          if (/^[0-9*#]$/.test(e.key)) { e.preventDefault(); press(e.key); }
          else if (e.key === "Enter") { e.preventDefault(); call(); }
          else if (e.key === "Backspace") { e.preventDefault(); clear(); }
          else if (e.key === "Escape") { e.preventDefault(); reset(); }
        }}
        style={{ width: 280, margin: "0 auto", background: "#1C1C1C", borderRadius: 30, padding: "16px 16px 22px", boxShadow: "0 18px 40px rgba(0,0,0,.28)", border: "1px solid #2A2A2A", outlineOffset: 4 }}>
        <div className="mono" style={{ textAlign: "center", color: "#8A8A8A", fontSize: 9, letterSpacing: ".2em", marginBottom: 10 }}>SAUTI · NOKIA · TRAINING</div>
        <div style={{ background: "#C3D9C0", borderRadius: 6, padding: "14px 13px", minHeight: 178, display: "flex", flexDirection: "column", boxShadow: "inset 0 2px 6px rgba(0,0,0,.25)" }}>
          <div className="mono" style={{ display: "flex", justifyContent: "space-between", fontSize: 8.5, color: "#3C5238", marginBottom: 9 }}><span>▮▮▮ Safaricom</span><span>{clock()}</span></div>
          <div className="mono" aria-live="polite" style={{ flex: 1, fontSize: 12, lineHeight: 1.5, color: "#1E3019", whiteSpace: "pre-wrap" }}>{screenText}</div>
          <div className="mono" style={{ fontSize: 12, color: "#1E3019", borderTop: "1px dashed #8FA98B", paddingTop: 7, marginTop: 7, minHeight: 20 }}>{inputLine}</div>
          <div className="mono" style={{ display: "flex", justifyContent: "space-between", fontSize: 9, color: "#3C5238", marginTop: 8 }}>
            <button onClick={clear} disabled={!softLeft} style={softBtn}>{softLeft}</button>
            <button onClick={call} disabled={!softRight} style={softBtn}>{softRight}</button>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 7, marginTop: 14 }}>
          {KEYS.map(([main, sub]) => (
            <button key={main} aria-label={`Key ${main}`} onClick={() => press(main)} className="btn" style={{ display: "block", background: "#2E2E2E", borderRadius: 9, padding: "9px 0", textAlign: "center", color: "#EDEDED" }}>
              <span style={{ display: "block", fontSize: 16, fontWeight: 600, lineHeight: 1 }}>{main}</span>
              <span style={{ display: "block", fontSize: 7.5, color: "#8A8A8A", letterSpacing: ".08em", height: 9 }}>{sub}</span>
            </button>
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 11 }}>
          <button onClick={call} className="btn" style={{ justifyContent: "center", background: "#1E7A45", borderRadius: 9, padding: "11px 0", color: "#EAFBEF", fontSize: 12 }}>{callLabel}</button>
          <button onClick={reset} className="btn" style={{ justifyContent: "center", background: "var(--brick)", borderRadius: 9, padding: "11px 0", color: "#FBEAE6", fontSize: 12 }}>{endLabel}</button>
        </div>
      </div>
      <div className="mono" style={{ textAlign: "center", marginTop: 14, fontSize: 10.5, color: "var(--faint)" }}>{hint}</div>
      <div className="mono" style={{ textAlign: "center", marginTop: 4, fontSize: 9.5, color: "var(--faint)" }}>Agent: {agent?.name ?? "training agent"} · {ctx.ward}</div>
    </div>
  );
}
const softBtn = { border: "none", background: "none", padding: 0, color: "inherit", font: "inherit", cursor: "pointer" } as const;

/** WhatsApp bot simulator (dark chat, quick replies, typed number/note). */
export function WaPhone({ agent, ward, onLogged }: { agent: Agent | undefined; ward: string; onLogged: (msg: string) => void }) {
  const [s, setS] = useState<WaState>(WA_INITIAL);
  const [text, setText] = useState("");
  const chatRef = useRef<HTMLDivElement>(null);
  const msgs = waTranscript(s);
  useEffect(() => { chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight }); }, [msgs.length]);

  const act = (a: WaAction) => {
    const next = waReduce(s, a, { ward });
    setS(next);
    if (next.step === "done" && s.step !== "done" && agent && next.type) {
      const emit = next.type === "Incident"
        ? { kind: "incident" as const, incidentKind: next.incidentKind ?? "Other", ward: next.ward ?? ward }
        : { kind: "log" as const, type: next.type, count: next.count, sentiment: next.sentiment, ward: next.ward ?? ward };
      recordFieldLog(agent, "WHATSAPP", emit, next.note);
      onLogged(next.type === "Incident" ? "Incident reported via WhatsApp" : "WhatsApp log received");
    }
  };
  const replies = waReplies(s);
  const t = clock();

  return (
    <div>
      <div style={{ width: 280, margin: "0 auto", background: "#0B141A", borderRadius: 30, padding: "14px 12px 18px", boxShadow: "0 18px 40px rgba(0,0,0,.28)", border: "1px solid #20303A" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 9, padding: "6px 8px 12px", borderBottom: "1px solid #20303A" }}>
          <div className="serif" style={{ width: 32, height: 32, borderRadius: "50%", background: "var(--green-700)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 15, color: "var(--cream-2)" }}>S</div>
          <div style={{ flex: 1 }}><div style={{ fontSize: 13, fontWeight: 600, color: "#E9EDEF" }}>Sauti Field Bot</div><div className="mono" style={{ fontSize: 9, color: "var(--green-300)" }}>online · training</div></div>
          <span style={{ color: "#8696A0", fontSize: 15 }}>⋮</span>
        </div>
        <div ref={chatRef} aria-live="polite" style={{ height: 300, overflowY: "auto", display: "flex", flexDirection: "column", gap: 8, padding: "12px 6px" }}>
          {msgs.map((m, i) => (
            <div key={i} style={{ display: "flex", justifyContent: m.from === "me" ? "flex-end" : "flex-start" }}>
              <div style={{ maxWidth: m.from === "me" ? "80%" : "82%", background: m.from === "me" ? "#005C4B" : "#1F2C33", color: "#E9EDEF", borderRadius: m.from === "me" ? "10px 10px 2px 10px" : "10px 10px 10px 2px", padding: "8px 11px", fontSize: 12.5, lineHeight: 1.4 }}>
                {m.text}
                <span className="mono" style={{ display: "block", fontSize: 8, textAlign: "right", marginTop: 3, opacity: 0.6 }}>{t}</span>
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", padding: "8px 6px 4px" }}>
          {replies.map((q) => (
            <button key={q.value} onClick={() => act(q.value === "reset" ? { kind: "reset" } : { kind: "reply", value: q.value })}
              style={{ background: "#1F2C33", color: "#8BD0F0", border: "1px solid #2A3942", borderRadius: 16, padding: "7px 12px", fontSize: 11.5, fontWeight: 500, cursor: "pointer", fontFamily: "var(--font-sans)" }}>{q.label}</button>
          ))}
        </div>
        {waExpectsText(s) && (
          <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) { act({ kind: "text", value: text }); setText(""); } }} style={{ display: "flex", gap: 6, padding: "6px 6px 0" }}>
            <input aria-label={s.step === "count" ? "Number reached" : "Note"} value={text} onChange={(e) => setText(e.target.value)} inputMode={s.step === "count" ? "numeric" : "text"}
              placeholder={s.step === "count" ? "Type a number…" : "Type a note…"} autoFocus
              style={{ flex: 1, background: "#1F2C33", border: "1px solid #2A3942", borderRadius: 18, padding: "8px 12px", color: "#E9EDEF", fontSize: 12.5, outline: "none", fontFamily: "var(--font-sans)" }} />
            <button aria-label="Send" style={{ width: 34, height: 34, borderRadius: "50%", border: "none", background: "#00A884", color: "#0B141A", fontWeight: 700, cursor: "pointer" }}>➤</button>
          </form>
        )}
      </div>
      <div className="mono" style={{ textAlign: "center", marginTop: 14, fontSize: 10.5, color: "var(--faint)" }}>
        {s.step === "done" ? "✓ Same log, richer data: GPS sets the ward automatically" : "Tap a reply. The bot guides the agent; numbers are typed"}
      </div>
      <div className="mono" style={{ textAlign: "center", marginTop: 4, fontSize: 9.5, color: "var(--faint)" }}>Agent: {agent?.name ?? "training agent"} · {ward}</div>
    </div>
  );
}
