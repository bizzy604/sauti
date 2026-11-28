"use client";
import { useRef } from "react";
import { hexPoints, step, type ArrowDir, type Label, type Placed } from "./layout";
import type { Evaluated } from "./layers";

const ARROWS: Record<string, ArrowDir> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };

/**
 * SVG hex cartogram (03 §9.7). Layout is data (axial q, r); layer changes only recolour fills.
 * Keyboard: roving tabindex, arrows move to the neighbour in that direction, Enter/Space activates.
 */
export function HexMap({ placed, labels, viewBox, size, values, selectedId, focusId, onActivate, describe }: {
  placed: Placed[]; labels: Label[]; viewBox: string; size: number;
  values: Map<string, Evaluated>; selectedId: string | null; focusId: string | null;
  onActivate: (u: Placed) => void; describe: (u: Placed, v: Evaluated) => string;
}) {
  const refs = useRef(new Map<string, SVGGElement>());
  const rovingId = placed.some((p) => p.id === focusId) ? focusId : placed[0]?.id;
  const k = size / 48; // font scale relative to the prototype's ward tile

  return (
    <svg viewBox={viewBox} role="group" aria-label="Hex map" style={{ width: "100%", height: "100%", maxWidth: 760, maxHeight: 600, overflow: "visible" }}>
      <style>{`
        .geo-hex { cursor: pointer; transition: transform .12s ease, filter .12s ease; transform-box: fill-box; transform-origin: center; outline: none; }
        .geo-hex:hover, .geo-hex:focus-visible { transform: scale(1.06); filter: brightness(1.07); }
        .geo-hex:focus-visible .geo-focus { stroke: #F2EBDC; stroke-dasharray: 4 3; }
        @media (prefers-reduced-motion: reduce) { .geo-hex { transition: none; } }
      `}</style>
      {labels.map((l) => (
        <text key={l.text} x={l.x} y={l.y} textAnchor="middle" fontFamily="var(--font-mono)" fontSize={9 * Math.min(k, 1.3)} letterSpacing=".04em" fill="#7FA890">{l.text}</text>
      ))}
      {placed.map((u) => (
        <Hex key={u.id} u={u} size={size} k={k} v={values.get(u.id)!} selected={u.id === selectedId} tabbable={u.id === rovingId}
          label={describe(u, values.get(u.id)!)}
          setRef={(el) => { if (el) refs.current.set(u.id, el); else refs.current.delete(u.id); }}
          onActivate={() => onActivate(u)}
          onArrow={(dir) => { const n = step(placed, u.id, dir); if (n) refs.current.get(n)?.focus(); }} />
      ))}
    </svg>
  );
}

function Hex({ u, size, k, v, selected, tabbable, label, setRef, onActivate, onArrow }: {
  u: Placed; size: number; k: number; v: Evaluated; selected: boolean; tabbable: boolean; label: string;
  setRef: (el: SVGGElement | null) => void; onActivate: () => void; onArrow: (d: ArrowDir) => void;
}) {
  const inner = size - 2.5; // hairline gap between tiles, as in the prototype
  return (
    <g ref={setRef} className="geo-hex" role="button" tabIndex={tabbable ? 0 : -1} aria-label={label} aria-pressed={selected}
      onClick={onActivate}
      onKeyDown={(e) => {
        const d = ARROWS[e.key];
        if (d) { e.preventDefault(); onArrow(d); }
        else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onActivate(); }
      }}>
      <title>{label}</title>
      <polygon points={hexPoints(u.x, u.y, inner)} fill={v.fill} />
      {selected && <polygon points={hexPoints(u.x, u.y, inner - 1.5)} fill="none" stroke="#F2EBDC" strokeWidth={3} />}
      <polygon className="geo-focus" points={hexPoints(u.x, u.y, inner - 5)} fill="none" stroke="none" strokeWidth={1.5} />
      <text x={u.x} y={u.y - 3 * k} textAnchor="middle" fontFamily="var(--font-mono)" fontWeight={600} fontSize={9 * k} letterSpacing=".02em" fill={v.text} style={{ pointerEvents: "none" }}>{u.abbr}</text>
      <text x={u.x} y={u.y + 11 * k} textAnchor="middle" fontFamily="var(--font-sans)" fontWeight={700} fontSize={12 * k} fill={v.text} style={{ pointerEvents: "none" }}>{v.display}</text>
    </g>
  );
}
