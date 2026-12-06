import { isDayKey } from './dates';
import type { Client, Payment } from './types';

/**
 * Réponse de get_receipt, relue champ par champ : on n'affiche que des valeurs
 * du bon type (texte borné, montants entiers, dates « AAAA-MM-JJ »).
 */

export interface ReceiptCollector {
  full_name: string;
  phone: string | null;
  business_name: string | null;
  whatsapp: string | null;
  momo_number: string | null;
  city: string | null;
  area: string | null;
  address: string | null;
  collection_hours: string | null;
  receipt_note: string | null;
}

export interface ReceiptData {
  today: string;
  collector: ReceiptCollector;
  client: Client;
  payments: Payment[];
  payment: { amount: number; paid_on: string } | null;
  payouts: { amount: number; commission: number; paid_on: string }[];
}

const RID = 'recu';

const text = (v: unknown, max = 200): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const int = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : null;
};
const day = (v: unknown): string | null => (typeof v === 'string' && isDayKey(v.slice(0, 10)) ? v.slice(0, 10) : null);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v.slice(0, 2000) : []);

export function parseReceipt(raw: unknown): ReceiptData | null {
  const r = obj(raw);
  if (r.ok !== true) return null;
  const c = obj(r.client);
  const today = day(r.today);
  const daily = int(c.daily_amount);
  const cycleDays = int(c.cycle_days);
  const cycleStart = day(c.cycle_start);
  const clientName = text(c.full_name, 80);
  if (!today || !daily || !cycleDays || !cycleStart || !clientName) return null;

  const client: Client = {
    id: RID,
    collector_id: RID,
    full_name: clientName,
    phone: null,
    daily_amount: daily,
    cycle_days: Math.min(cycleDays, 366),
    cycle_start: cycleStart,
    note: '',
    created_at: '',
    updated_at: '',
    deleted_at: null,
  };

  const payments: Payment[] = [];
  for (const p of arr(r.payments).map(obj)) {
    const amount = int(p.amount);
    const paidOn = day(p.paid_on);
    if (!amount || !paidOn) continue;
    payments.push({ id: `${payments.length}`, collector_id: RID, client_id: RID, amount, paid_on: paidOn, note: '', created_at: '', updated_at: '', deleted_at: null });
  }

  const pay = obj(r.payment);
  const payAmount = int(pay.amount);
  const payDay = day(pay.paid_on);

  const payouts = arr(r.payouts)
    .map(obj)
    .map((o) => ({ amount: int(o.amount), commission: int(o.commission) ?? 0, paid_on: day(o.paid_on) }))
    .filter((o): o is { amount: number; commission: number; paid_on: string } => !!o.amount && !!o.paid_on)
    .slice(0, 5);

  const k = obj(r.collector);
  return {
    today,
    client,
    payments,
    payment: payAmount && payDay ? { amount: payAmount, paid_on: payDay } : null,
    payouts,
    collector: {
      full_name: text(k.full_name, 80) ?? '',
      phone: text(k.phone, 24),
      business_name: text(k.business_name, 80),
      whatsapp: text(k.whatsapp, 24),
      momo_number: text(k.momo_number, 24),
      city: text(k.city, 60),
      area: text(k.area, 80),
      address: text(k.address, 160),
      collection_hours: text(k.collection_hours, 80),
      receipt_note: text(k.receipt_note, 200),
    },
  };
}
