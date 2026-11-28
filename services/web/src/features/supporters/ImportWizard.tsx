"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { formatDisplay } from "@sauti/phone-ke";
import { WARDS } from "@/mocks/fixtures";
import { Checkbox, Modal, Note, Stepper } from "@/components/ui";
import { n } from "@/lib/format";
import { importContacts, type ContactSource, type Mode } from "./actions";
import { parseCsv, toCsv, type ParsedCsv } from "./csv";
import { autoMap, dryRun, FIELD_LABELS, MAX_IMPORT_BYTES, REASON_LABEL, SAMPLE_CSV, type ImportField } from "./importer";

const STEPS = ["Upload", "Map", "Consent", "Preview", "Done"];
const WARD_NAMES = WARDS.map((w) => w.name);
const FIELDS = Object.keys(FIELD_LABELS) as ImportField[];

export function ImportWizard({ src, mode, onClose, onImported }: { src: ContactSource; mode: Mode; onClose: () => void; onImported: (count: number) => void }) {
  const [step, setStep] = useState(1);
  const [file, setFile] = useState<{ name: string; csv: ParsedCsv } | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [mapping, setMapping] = useState<ImportField[]>([]);
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [attest, setAttest] = useState(false);
  const [imported, setImported] = useState(0);
  const [progress, setProgress] = useState(0);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const result = useMemo(() => (file ? dryRun(file.csv.rows, mapping, src.get(), WARD_NAMES, overrides) : null), [file, mapping, overrides, src]);
  const rejected = useMemo(() => (result ? [...result.invalid, ...result.duplicates] : []), [result]);
  const rejectedHref = useMemo(() => {
    if (!file || !rejected.length) return null;
    const csv = toCsv([...file.csv.headers, "reason"], rejected.map((r) => [...r.row, REASON_LABEL[r.reason]]));
    return "data:text/csv;charset=utf-8," + encodeURIComponent(csv);
  }, [file, rejected]);

  useEffect(() => {
    if (step !== 5) return;
    const t = setInterval(() => setProgress((p) => (p >= 100 ? 100 : p + 10)), 120);
    return () => clearInterval(t);
  }, [step]);

  function load(name: string, text: string) {
    const csv = parseCsv(text);
    if (!csv.headers.length || !csv.rows.length) { setFileError("That file has no rows. Use a CSV with a header row and at least one contact."); return; }
    if (text.includes("�")) { setFileError("This file isn't UTF-8. In Excel choose Save As → CSV UTF-8, then upload again."); return; }
    setFileError(null);
    setFile({ name, csv });
    setMapping(autoMap(csv.headers));
    setOverrides({});
  }
  async function pick(f: File | undefined) {
    if (!f) return;
    if (f.size > MAX_IMPORT_BYTES) { setFileError(`${f.name} is over 50 MB. Split it into smaller files.`); return; }
    if (!/\.(csv|txt|tsv)$/i.test(f.name)) { setFileError("Choose a .csv file."); return; }
    load(f.name, await f.text());
  }

  const hasPhone = mapping.includes("phone");
  const unmatched = result ? Object.entries(result.unmatchedWards) : [];
  const nextBlock =
    step === 1 ? (!file ? "Choose a file first" : null)
    : step === 2 ? (!hasPhone ? "Map a column to phone" : null)
    : step === 3 ? (!attest ? "Confirm the attestation" : null)
    : step === 4 ? (!result?.valid.length ? "No valid contacts to import" : null)
    : null;
  const nextLabel = step === 1 ? "Upload & continue" : step === 4 ? `Import ${n(result?.valid.length ?? 0)} contacts` : step === 5 ? "Done" : "Continue";

  function next() {
    if (nextBlock) return;
    if (step === 4 && result && file) {
      const count = importContacts(src, result.valid, mode, file.name);
      setImported(count);
      onImported(count);
    }
    if (step === 5) { onClose(); return; }
    setStep(step + 1);
  }

  const cell: CSSProperties = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 11, padding: "13px 14px" };
  const sub: CSSProperties = { fontFamily: "var(--font-mono)", fontSize: 9, textTransform: "uppercase", letterSpacing: ".06em", color: "var(--faint)", marginTop: 3 };

  return (
    <Modal label="Import contacts from CSV" onClose={onClose} width={620}>
      <div style={{ padding: "20px 26px 16px", borderBottom: "1px solid var(--border)" }}>
        <div className="serif" style={{ fontWeight: 700, fontSize: 21, marginBottom: 13 }}>{mode === "constituents" ? "Import constituents from CSV" : "Import contacts from CSV"}</div>
        <Stepper labels={STEPS} step={step} />
      </div>

      <div style={{ padding: "22px 26px", minHeight: 260 }}>
        {step === 1 && (
          <>
            <div role="button" tabIndex={0} aria-label="Choose a CSV file"
              onClick={() => input.current?.click()} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") input.current?.click(); }}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); void pick(e.dataTransfer.files[0]); }}
              style={{ border: `2px dashed ${drag ? "var(--green-700)" : "#C9BFA8"}`, borderRadius: 14, padding: "38px 20px", textAlign: "center", cursor: "pointer", background: drag ? "var(--green-wash)" : "var(--input)" }}>
              <div style={{ fontSize: 30, marginBottom: 10 }} aria-hidden>⬆</div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>{file ? file.name : "Drop a CSV here or click to choose"}</div>
              <div style={{ fontSize: 12, color: "var(--faint)", marginTop: 5 }}>{file ? `Ready · ${n(file.csv.rows.length)} rows detected · ${file.csv.delimiter === "\t" ? "tab" : file.csv.delimiter === ";" ? "semicolon" : "comma"}-separated` : "UTF-8 CSV, comma, semicolon or tab separated"}</div>
              <input ref={input} type="file" accept=".csv,.tsv,.txt,text/csv" hidden onChange={(e) => void pick(e.target.files?.[0])} />
            </div>
            {fileError && <Note tone="red" icon="⚠" style={{ marginTop: 12 }}>{fileError}</Note>}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 14, gap: 12 }}>
              <div className="mono" style={{ fontSize: 11, color: "var(--faint)", lineHeight: 1.6 }}>Required column: <span style={{ color: "var(--green-700)" }}>phone</span>. Optional: first_name, last_name, ward, tags. Max 50,000 rows.</div>
              <button className="btn btn-ghost" style={{ padding: "7px 12px", fontSize: 12 }} onClick={() => load("turkana_voters_sample.csv", SAMPLE_CSV)}>Use sample file</button>
            </div>
          </>
        )}

        {step === 2 && file && (
          <>
            <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 14 }}>Detected <strong>{file.csv.headers.length}</strong> columns. Map them to Sauti fields:</div>
            {file.csv.headers.map((h, i) => (
              <div key={h + i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "9px 14px", border: "1px solid var(--border)", borderRadius: 11, marginBottom: 9, background: "var(--card)" }}>
                <span className="mono" style={{ fontSize: 12, color: "var(--muted)", flex: 1 }}>{h}<span style={{ color: "var(--fainter-deco)", marginLeft: 8 }}>{file.csv.rows[0]?.[i]}</span></span>
                <span style={{ color: "var(--fainter-deco)" }}>→</span>
                <select aria-label={`Field for ${h}`} value={mapping[i]} onChange={(e) => setMapping(mapping.map((m, j) => (j === i ? (e.target.value as ImportField) : m)))}
                  style={{ flex: 1, border: "1px solid var(--border-warm)", borderRadius: 8, padding: "7px 9px", fontSize: 12.5, fontWeight: 600, color: mapping[i] === "ignore" ? "var(--faint)" : "var(--green-700)", background: "var(--input)", fontFamily: "var(--font-sans)" }}>
                  {FIELDS.map((f) => <option key={f} value={f}>{FIELD_LABELS[f]}</option>)}
                </select>
              </div>
            ))}
            {!hasPhone && <Note tone="amber" icon="⚠">No column is mapped to <strong>phone</strong>. Every contact needs one.</Note>}
            {hasPhone && unmatched.length > 0 && (
              <div style={{ marginTop: 14 }}>
                <div className="label">Wards to review · not in Turkana County</div>
                {unmatched.map(([raw, count]) => (
                  <div key={raw} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 0", fontSize: 12.5 }}>
                    <span style={{ flex: 1 }}>“{raw}” <span className="mono" style={{ color: "var(--faint)", fontSize: 11 }}>{count} row{count === 1 ? "" : "s"}</span></span>
                    <select aria-label={`Ward for ${raw}`} value={overrides[raw] ?? ""} onChange={(e) => setOverrides({ ...overrides, [raw]: e.target.value })}
                      style={{ border: "1px solid var(--border-warm)", borderRadius: 8, padding: "6px 8px", fontSize: 12.5, background: "var(--input)", fontFamily: "var(--font-sans)" }}>
                      <option value="">Leave unassigned</option>
                      {WARD_NAMES.map((w) => <option key={w} value={w}>{w}</option>)}
                    </select>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {step === 3 && (
          <>
            <div style={{ background: "var(--amber-wash)", border: "1px solid var(--amber-border)", borderRadius: 13, padding: "18px 20px", marginBottom: 16 }}>
              <div className="serif" style={{ fontWeight: 600, fontSize: 16, color: "var(--amber-text)", marginBottom: 8 }}>⚖ Data Protection Act attestation</div>
              <div style={{ fontSize: 12.5, color: "#7A5A14", lineHeight: 1.55 }}>
                {mode === "constituents"
                  ? <>Under Kenya&apos;s DPA (2019) casework SMS needs the person&apos;s consent. Imported constituents are set to <strong>PENDING</strong> and no SMS is sent automatically; record their answer the next time you speak to them.</>
                  : <>Under Kenya&apos;s DPA (2019) you may only message contacts who have given consent. Imported contacts are set to <strong>PENDING</strong> and get one double opt-in SMS. No broadcast reaches them until consent_status = OPTED_IN.</>}
              </div>
            </div>
            <div onClick={() => setAttest(!attest)} style={{ display: "flex", alignItems: "flex-start", gap: 11, cursor: "pointer", padding: "6px 2px" }}>
              <Checkbox checked={attest} onChange={() => setAttest(!attest)} label="DPA attestation" />
              <div style={{ fontSize: 13, lineHeight: 1.45 }}>I confirm these contacts were collected lawfully and I have a legitimate basis to seek their consent to be contacted by this {mode === "constituents" ? "office" : "campaign"}.</div>
            </div>
          </>
        )}

        {step === 4 && result && (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 11, marginBottom: 16 }}>
              <div style={cell}><div style={{ fontWeight: 700, fontSize: 22, color: "var(--green-700)" }}>{n(result.valid.length)}</div><div style={sub}>Ready</div></div>
              <div style={cell}><div style={{ fontWeight: 700, fontSize: 22, color: "var(--amber)" }}>{n(result.duplicates.length)}</div><div style={sub}>Duplicates</div></div>
              <div style={cell}><div style={{ fontWeight: 700, fontSize: 22, color: "var(--brick)" }}>{n(result.invalid.length)}</div><div style={sub}>Invalid or revoked</div></div>
            </div>
            <div style={{ border: "1px solid var(--border)", borderRadius: 11, overflow: "hidden", background: "var(--card)" }}>
              <div className="thead" style={{ display: "grid", gridTemplateColumns: "1.4fr 1.3fr 1fr", padding: "9px 14px", background: "var(--input)", borderBottom: "1px solid var(--divider-head)" }}><div>Name</div><div>Phone</div><div>Ward</div></div>
              {result.valid.slice(0, 5).map((p) => (
                <div key={p.phone} style={{ display: "grid", gridTemplateColumns: "1.4fr 1.3fr 1fr", padding: "10px 14px", borderBottom: "1px solid var(--divider)", fontSize: 12 }}>
                  <div style={{ fontWeight: 600 }}>{`${p.first} ${p.last}`.trim() || "Unknown"}</div>
                  <div className="mono" style={{ fontSize: 11, color: "var(--muted)" }}>{formatDisplay(p.phone)}</div>
                  <div style={{ color: p.ward ? "var(--muted)" : "var(--amber-text)" }}>{p.ward || "Unassigned"}</div>
                </div>
              ))}
            </div>
            {rejected.length > 0 && (
              <div style={{ marginTop: 12, display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, color: "var(--faint)" }}>
                <span>{rejected.length} row{rejected.length === 1 ? "" : "s"} won&apos;t be imported ({[...new Set(rejected.map((r) => REASON_LABEL[r.reason]))].join(", ")}).</span>
                {rejectedHref && <a href={rejectedHref} download="rejected_rows.csv" style={{ color: "var(--green-700)", fontWeight: 600 }}>↓ Rejected rows CSV</a>}
              </div>
            )}
          </>
        )}

        {step === 5 && (
          <div style={{ textAlign: "center", padding: "18px 10px" }}>
            <div style={{ width: 60, height: 60, borderRadius: "50%", background: "var(--green-tint)", color: "var(--green-700)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 30, margin: "0 auto 16px" }}>{progress >= 100 ? "✓" : "⋯"}</div>
            <div className="serif" style={{ fontWeight: 700, fontSize: 22 }}>{progress >= 100 ? `${n(imported)} contacts imported` : `Importing ${n(imported)} contacts…`}</div>
            <div role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} style={{ height: 7, background: "#F1ECE2", borderRadius: 5, overflow: "hidden", margin: "16px auto 0", maxWidth: 360 }}>
              <div style={{ width: `${progress}%`, height: "100%", background: "var(--green-700)", transition: "width .12s" }} />
            </div>
            <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 12, lineHeight: 1.5 }}>
              {mode === "constituents"
                ? <>All set to <strong>PENDING</strong> consent. No SMS is sent until a constituent agrees.</>
                : <>All set to <strong>PENDING</strong> consent. A double opt-in SMS has been queued. Contacts become messageable once they reply YES.</>}
              {progress < 100 && <> You can close this window; the import keeps running.</>}
            </div>
          </div>
        )}
      </div>

      <div style={{ display: "flex", gap: 11, padding: "16px 26px 22px", borderTop: "1px solid var(--border)" }}>
        {step < 5 && <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={() => (step === 1 ? onClose() : setStep(step - 1))}>{step === 1 ? "Cancel" : "Back"}</button>}
        <button className="btn btn-confirm btn-lg" style={{ flex: 1.4 }} disabled={!!nextBlock} onClick={next}>{nextBlock ?? nextLabel}</button>
      </div>
    </Modal>
  );
}
