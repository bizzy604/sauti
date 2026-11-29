"use client";
/**
 * Global search (03 §4, §10 gap: popover grouped by type, keyboard navigable; analog: Supporters list rows).
 * The header field shows on Overview; Ctrl/⌘+K opens the same popover from any screen with an AppHeader.
 */
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useSession } from "@/lib/session";
import { useStore } from "@/mocks/store";
import { sourceFor } from "@/features/supporters/actions";
import { GROUP_LABEL, MIN_QUERY, flatten, groupsFor, placeholderFor, search, type Hit } from "./search";

export function GlobalSearch({ showField }: { showField: boolean }) {
  const s = useSession();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const office = s.workspace.kind === "OFFICE";
  const placeholder = placeholderFor(groupsFor({ office, can: s.can }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen(true); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const close = () => { setOpen(false); trigger.current?.focus(); };

  return (
    <>
      {showField && (
        <button ref={trigger} type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`${placeholder} (Ctrl K)`}
          style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--cream)", borderRadius: 7, padding: "9px 13px", width: 270, color: "var(--faint)", fontSize: 13, border: "none", cursor: "text", fontFamily: "var(--font-sans)", textAlign: "left" }}>
          <span aria-hidden>⌕</span>
          <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{placeholder}</span>
          <kbd className="mono" style={{ fontSize: 9.5, color: "var(--faint)", border: "1px solid var(--border-warm)", borderRadius: 4, padding: "1px 5px", background: "var(--card)" }}>Ctrl K</kbd>
        </button>
      )}
      {open && <SearchDialog placeholder={placeholder} onClose={close} onGo={(href) => { setOpen(false); router.push(`/w/${s.workspace.slug}${href}`); }} />}
    </>
  );
}

function SearchDialog({ placeholder, onClose, onGo }: { placeholder: string; onClose: () => void; onGo: (href: string) => void }) {
  const s = useSession();
  const contacts = useStore((st) => st.contacts);
  const agents = useStore((st) => st.agents);
  const events = useStore((st) => st.events);
  const issues = useStore((st) => st.issues);
  const wards = useStore((st) => st.profile.wards);
  const constituents = sourceFor("constituents").use();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const office = s.workspace.kind === "OFFICE";

  const groups = useMemo(
    () => search(q, { contacts, constituents, issues, agents, wards, events }, { office, can: s.can, phone: s.phone }),
    [q, contacts, constituents, issues, agents, wards, events, office, s.can, s.phone],
  );
  const flat = flatten(groups);
  const current = flat[Math.min(active, flat.length - 1)];
  const optId = (h: Hit) => `${listId}-${h.group}-${h.id}`;

  useEffect(() => { input.current?.focus(); }, []);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") { e.preventDefault(); onClose(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => (flat.length ? (i + 1) % flat.length : 0)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => (flat.length ? (i - 1 + flat.length) % flat.length : 0)); }
    else if (e.key === "Enter") { e.preventDefault(); if (current?.href) onGo(current.href); }
    else if (e.key === "Tab") { e.preventDefault(); input.current?.focus(); } // focus stays in the dialog
  }

  return (
    <div className="overlay" onClick={onClose} style={{ alignItems: "flex-start", paddingTop: "12vh" }}>
      <div role="dialog" aria-modal="true" aria-label="Search" onClick={(e) => e.stopPropagation()} onKeyDown={onKeyDown}
        style={{ width: 600, maxWidth: "100%", background: "var(--paper)", borderRadius: 16, boxShadow: "var(--shadow-modal)", overflow: "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 18px", borderBottom: "1px solid var(--border)", background: "var(--card)" }}>
          <span aria-hidden style={{ color: "var(--faint)", fontSize: 16 }}>⌕</span>
          <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setActive(0); }} placeholder={placeholder}
            role="combobox" aria-expanded={flat.length > 0} aria-controls={listId} aria-autocomplete="list" aria-activedescendant={current ? optId(current) : undefined} aria-label="Search everything"
            style={{ flex: 1, border: "none", outline: "none", background: "transparent", fontSize: 15, color: "var(--ink)", fontFamily: "var(--font-sans)" }} />
          <kbd className="mono" style={{ fontSize: 10, color: "var(--faint)", border: "1px solid var(--border-warm)", borderRadius: 4, padding: "1px 6px" }}>Esc</kbd>
        </div>
        <div id={listId} role="listbox" aria-label="Results" style={{ maxHeight: "56vh", overflowY: "auto", padding: groups.length ? "6px 0 10px" : 0 }}>
          {q.trim().length < MIN_QUERY ? (
            <div style={{ padding: "22px 18px", fontSize: 13, color: "var(--faint)" }}>Type at least {MIN_QUERY} characters. Names, phone numbers (07…, +254…) and wards all work.</div>
          ) : groups.length === 0 ? (
            <div style={{ padding: "22px 18px", fontSize: 13, color: "var(--faint)" }}>Nothing matches “{q.trim()}”.</div>
          ) : groups.map((g) => (
            <div key={g.group} role="group" aria-label={GROUP_LABEL[g.group]}>
              <div className="eyebrow" style={{ padding: "10px 18px 5px" }}>{GROUP_LABEL[g.group]}</div>
              {g.hits.map((h) => {
                const isActive = current === h;
                return (
                  <div key={h.id} id={optId(h)} role="option" aria-selected={isActive} aria-disabled={!h.href}
                    onMouseEnter={() => setActive(flat.indexOf(h))} onClick={() => h.href && onGo(h.href)}
                    style={{ display: "flex", alignItems: "center", gap: 12, padding: "9px 18px", cursor: h.href ? "pointer" : "default", background: isActive ? "var(--cream)" : "transparent", boxShadow: isActive ? "inset 3px 0 0 var(--brick)" : "none" }}>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: "block", fontSize: 13.5, fontWeight: 600, color: "var(--ink)" }}>{h.title}</span>
                      <span className="mono" style={{ display: "block", fontSize: 10.5, color: "var(--faint)", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{h.sub}</span>
                    </span>
                    {h.href && isActive && <span className="mono" style={{ fontSize: 10, color: "var(--faint)" }}>↵</span>}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <div className="mono" style={{ display: "flex", gap: 16, padding: "9px 18px", borderTop: "1px solid var(--border)", fontSize: 10, color: "var(--faint)", background: "var(--card)" }}>
          <span>↑↓ move</span><span>↵ open</span><span>Esc close</span>
        </div>
      </div>
    </div>
  );
}
