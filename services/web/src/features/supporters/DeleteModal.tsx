"use client";
import { useState } from "react";
import { Modal, Note } from "@/components/ui";

/**
 * Delete splits into Remove (soft, undo, 30-day restore) and Erase (DPA data-subject request, ≤ 24 h) per D-02.
 * Bulk erase requires typing the count. `initial` picks the starting tab (overflow menu opens either directly).
 */
export function DeleteModal({ count, name, initial, canRemove, canErase, onClose, onRemove, onErase }: {
  count: number; name?: string; initial: "remove" | "erase"; canRemove: boolean; canErase: boolean;
  onClose: () => void; onRemove: () => void; onErase: () => void;
}) {
  const [kind, setKind] = useState<"remove" | "erase">(canErase ? initial : "remove");
  const [typed, setTyped] = useState("");
  const who = count === 1 && name ? name : `${count} contact${count === 1 ? "" : "s"}`;
  const eraseBlocked = count > 1 && typed.trim() !== String(count);
  return (
    <Modal label={kind === "erase" ? "Erase contacts" : "Remove contacts"} onClose={onClose} width={480}>
      <div style={{ padding: "22px 26px 14px" }}>
        <div style={{ width: 44, height: 44, borderRadius: 11, background: "var(--red-tint)", color: "var(--brick)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20, marginBottom: 13 }} aria-hidden>🗑</div>
        <div className="serif" style={{ fontWeight: 700, fontSize: 21 }}>{kind === "erase" ? `Erase ${who}?` : `Remove ${who}?`}</div>
        {canRemove && canErase && (
          <div className="seg" role="group" aria-label="Delete type" style={{ marginTop: 14 }}>
            <button type="button" aria-pressed={kind === "remove"} onClick={() => setKind("remove")}>Remove · recoverable</button>
            <button type="button" aria-pressed={kind === "erase"} onClick={() => setKind("erase")}>Erase · DPA request</button>
          </div>
        )}
        <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 12, lineHeight: 1.5 }}>
          {kind === "remove"
            ? <>{count === 1 ? "This contact leaves" : "These contacts leave"} the list and every audience now. You can restore {count === 1 ? "it" : "them"} from <strong>Recently removed</strong> for 30 days.</>
            : <>Use this when the person asked to be deleted. {count === 1 ? "The record" : "Each record"} and all message history are erased.</>}
        </div>
      </div>
      {kind === "erase" && (
        <div style={{ padding: "0 26px" }}>
          <Note tone="red" icon="⚖">This is a <strong>DPA hard-delete</strong> (data subject request). The record and all message history are erased within 24 hours and cannot be recovered. The phone stays on the suppression list so it is never re-imported.</Note>
          {count > 1 && (
            <label style={{ display: "block", marginTop: 14 }}>
              <span className="label">Type {count} to confirm</span>
              <input className="input mono" inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value)} aria-label={`Type ${count} to confirm`} />
            </label>
          )}
        </div>
      )}
      <div style={{ display: "flex", gap: 11, padding: "18px 26px 22px" }}>
        <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={onClose}>Keep</button>
        {kind === "remove"
          ? <button className="btn btn-primary btn-lg" style={{ flex: 1.4 }} onClick={onRemove}>{count === 1 ? "Remove contact" : `Remove ${count}`}</button>
          : <button className="btn btn-primary btn-lg" style={{ flex: 1.4 }} disabled={eraseBlocked} onClick={onErase}>{eraseBlocked ? `Type ${count} to confirm` : count === 1 ? "Erase permanently" : `Erase ${count} permanently`}</button>}
      </div>
    </Modal>
  );
}
