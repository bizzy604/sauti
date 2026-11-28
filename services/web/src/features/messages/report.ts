/**
 * Delivery report: pure view-model + deterministic per-recipient rows (stand-in for
 * GET /broadcasts/{id} and /deliveries until the messaging service exists).
 */
import type { Broadcast } from "@/mocks/store";
import { getState } from "@/mocks/store";
import { wardOptedIn } from "./logic";

/** Fields the composer adds on top of the store's Broadcast shape. */
export interface MsgBroadcast extends Broadcast {
  recipients?: number;
  waRecipients?: number;
  delivered?: number;
  failed?: number;
  segments?: number;
}

export type DeliveryStatus = "Delivered" | "Sending" | "Queued" | "Failed" | "Cancelled";

export interface ReportModel {
  status: NonNullable<Broadcast["status"]>;
  recipients: number;
  delivered: number;
  failed: number;
  pct: number;
  isWa: boolean;
  waRead: number;
  parts: number;
  segments: number;
  wards: string[];
}

/** Failure rate from the fixture's delivery-rate string ("99.3%" → 0.007). */
function failRate(rate: string): number {
  const r = parseFloat(rate);
  return Number.isFinite(r) ? Math.max(0, (100 - r) / 100) : 0.031;
}

export function reportModel(b: MsgBroadcast, smsRateCents: number): ReportModel {
  const status = b.status ?? "SENT";
  const recipients = b.recipients ?? b.sent;
  const isWa = /wa|whatsapp/i.test(b.channel);
  let failed: number, delivered: number;
  if (status === "SENT") {
    failed = b.failed ?? Math.round(recipients * failRate(b.rate));
    delivered = recipients - failed;
  } else {
    failed = b.failed ?? 0;
    delivered = Math.min(recipients - failed, b.delivered ?? 0);
  }
  const parts = b.parts ?? Math.max(1, Math.round(b.costCents / Math.max(1, recipients * smsRateCents)));
  return {
    status, recipients, delivered, failed,
    pct: status === "SCHEDULED" || !recipients ? 0 : Math.min(100, Math.round(((delivered + failed) / recipients) * 100)),
    isWa, waRead: isWa && status === "SENT" ? Math.round(delivered * 0.64) : 0,
    parts, segments: b.segments ?? recipients * parts,
    wards: b.wards?.length ? b.wards : ["Kalokol", "Lodwar Township", "Turkwel", "Kerio Delta"],
  };
}

const FIRST = ["Akiru", "Ekitela", "Nakwawi", "Joseph", "Asha", "Peter", "Grace", "Rebecca", "Lokol", "Ekal", "Napeyok", "Esekon", "Lomuria", "Achuka", "Ewoton", "Nasike", "Lotukoi", "Akai", "Ebei", "Lokwang"];
const LAST = ["Lokol", "Emaniman", "Lochoro", "Ngikatap", "Akolong", "Lokwawi", "Ewoi", "Churo", "Ekeno", "Lomongin", "Ekiru", "Nakaye", "Lopeyok", "Ebenyo", "Lotiir", "Erupe", "Nangiro"];

export interface DeliveryRow { i: number; name: string; phone: string; ward: string; status: DeliveryStatus; read: "✓✓ Read" | "✓ Sent" | "—" }

/**
 * Row i of the recipient list. The first rows are the fixture contacts (opted-in) so the table opens
 * on familiar names; the rest are generated deterministically. Exactly `failed` rows fail.
 */
export function deliveryRow(i: number, m: ReportModel): DeliveryRow {
  const optedIn = getState().contacts.filter((c) => c.consent === "OPTED_IN");
  let name: string, phone: string, ward: string;
  if (i < optedIn.length) {
    const c = optedIn[i]!;
    name = `${c.first} ${c.last}`; phone = c.phone; ward = c.ward;
  } else {
    name = `${FIRST[(i * 7) % FIRST.length]} ${LAST[(i * 11 + 3) % LAST.length]}`;
    phone = "+2547" + String(10_000_000 + ((i * 7_919_341) % 89_999_999)).padStart(8, "0");
    ward = m.wards[i % m.wards.length]!;
  }
  // permutation so failures/progress are spread through the list, not bunched at the end
  const k = m.recipients ? (i * 7919) % m.recipients : 0;
  let status: DeliveryStatus;
  if (m.status === "SCHEDULED") status = "Queued";
  else if (m.status === "SENT") status = k < m.failed ? "Failed" : "Delivered";
  else if (k < m.failed) status = "Failed";
  else if (k < m.failed + m.delivered) status = "Delivered";
  else status = m.status === "CANCELLED" ? "Cancelled" : "Sending";
  const read = status === "Delivered" && m.isWa && m.status === "SENT" ? (i % 3 !== 0 ? "✓✓ Read" : "✓ Sent") : "—";
  return { i, name, phone, ward, status, read };
}

export function deliveryRows(m: ReportModel, filter: DeliveryStatus | "All", q: string): DeliveryRow[] {
  const out: DeliveryRow[] = [];
  const needle = q.trim().toLowerCase();
  const digits = needle.replace(/\D/g, "");
  for (let i = 0; i < m.recipients; i++) {
    const r = deliveryRow(i, m);
    if (filter !== "All" && r.status !== filter) continue;
    if (needle && !r.name.toLowerCase().includes(needle) && !(digits.length >= 3 && r.phone.includes(digits))) continue;
    out.push(r);
  }
  return out;
}

/** Delivery-by-ward bars: share of each ward's messages delivered so far. */
export function wardBars(m: ReportModel): { name: string; pct: number }[] {
  const base = m.status === "SCHEDULED" ? 0 : m.pct;
  return m.wards.slice(0, 5).map((name, i) => ({ name, pct: Math.round(((96 + ((i + wardOptedIn(name)) % 3)) * base) / 100) }));
}
