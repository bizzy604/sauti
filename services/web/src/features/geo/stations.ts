/**
 * Polling stations for a ward (fixture generator). Deterministic from the ward's own numbers so the
 * same ward always lists the same stations; the first four match the prototype's formula.
 */
import type { Ward } from "@/mocks/fixtures";

export interface Station { id: string; code: string; name: string; voters: number; reach: number; ward: string }

const NAMES = ["Primary School", "Chief's Camp", "Dispensary", "Community Hall", "Trading Centre", "D.O. Office", "Polytechnic", "Catholic Mission"];

export function stationsFor(w: Ward): Station[] {
  return Array.from({ length: w.stations }, (_, i) => {
    const offset = i < 4 ? i * 7 - 9 : ((i * 11) % 31) - 15;
    const reach = Math.max(8, Math.min(99, w.coverage + offset));
    const voters = 380 + ((w.contacts * (i + 3)) % 720);
    const code = String(i + 1).padStart(2, "0");
    const name = `${w.name} ${NAMES[i % NAMES.length]}${i >= NAMES.length ? " II" : ""}`;
    return { id: `st_${w.id.slice(3)}_${code}`, code, name, voters, reach, ward: w.name };
  });
}

/** Lowest reach first (the panel lists the 4 that need the most work, then "+ N more"). */
export function byLowestReach(st: Station[]): Station[] {
  return [...st].sort((a, b) => a.reach - b.reach || a.code.localeCompare(b.code));
}

export function reachTone(reach: number): { color: string; bg: string; fg: string } {
  return reach >= 70 ? { color: "#0E5A3B", bg: "#E7F0EA", fg: "#0E5A3B" } : reach >= 38 ? { color: "#9A6A12", bg: "#F6EFD9", fg: "#946611" } : { color: "#A23A2E", bg: "#FBEDE9", fg: "#A23A2E" };
}
