import {
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  parseISO,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { ptBR } from "date-fns/locale";

export type TxType = "income" | "expense" | "saving";

export const brl = (n: number) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const toISODate = (d: Date) => format(d, "yyyy-MM-dd");
export const fmtDate = (iso: string) => format(parseISO(iso), "dd/MM/yyyy");
export const monthLabel = (d: Date) => format(d, "MMM", { locale: ptBR });

export function weekRange(ref: Date) {
  return { start: startOfWeek(ref, { weekStartsOn: 1 }), end: endOfWeek(ref, { weekStartsOn: 1 }) };
}
export function monthRange(ref: Date) {
  return { start: startOfMonth(ref), end: endOfMonth(ref) };
}

/** Splits a total into N installments in cents; any leftover cent goes to the first one. */
export function splitInstallments(total: number, n: number): number[] {
  const cents = Math.round(total * 100);
  const base = Math.floor(cents / n);
  const rest = cents - base * n;
  return Array.from({ length: n }, (_, i) => (base + (i === 0 ? rest : 0)) / 100);
}

/** Builds the dated amounts for a purchase in installments or a monthly repetition. */
export function buildSchedule(
  firstDate: string,
  amount: number,
  count: number,
  mode: "installments" | "repeat",
): { date: string; amount: number; number: number }[] {
  const n = Math.max(1, Math.floor(count));
  const parts = mode === "installments" ? splitInstallments(amount, n) : Array(n).fill(amount);
  const start = parseISO(firstDate);
  return parts.map((a: number, i) => ({ date: toISODate(addMonths(start, i)), amount: a, number: i + 1 }));
}

/** Month (yyyy-MM) of the card bill a purchase falls in: after the closing day it goes to the next bill. */
export function invoiceMonth(dateISO: string, closingDay: number): string {
  const d = parseISO(dateISO);
  const ref = d.getDate() > closingDay ? addMonths(d, 1) : d;
  return format(ref, "yyyy-MM");
}

/** Due date of the bill that closes in invoiceMonth; when due day <= closing day it is paid the month after. */
export function invoiceDueDate(month: string, closingDay: number, dueDay: number): Date {
  const base = parseISO(`${month}-01`);
  const dueMonth = dueDay <= closingDay ? addMonths(base, 1) : base;
  const last = endOfMonth(dueMonth).getDate();
  return new Date(dueMonth.getFullYear(), dueMonth.getMonth(), Math.min(dueDay, last));
}

export interface CompoundInput {
  initial: number;
  monthly: number;
  annualRate: number; // percent
  months: number;
}
export interface CompoundRow {
  month: number;
  invested: number;
  interest: number;
  total: number;
}

/** Monthly compounding with the annual rate converted to its equivalent monthly rate; deposits at month end. */
export function compound({ initial, monthly, annualRate, months }: CompoundInput): CompoundRow[] {
  const r = Math.pow(1 + annualRate / 100, 1 / 12) - 1;
  let total = initial;
  let invested = initial;
  const rows: CompoundRow[] = [];
  for (let m = 1; m <= months; m++) {
    total = total * (1 + r) + monthly;
    invested += monthly;
    rows.push({ month: m, invested, interest: total - invested, total });
  }
  return rows;
}

/** Monthly amount needed to reach a goal by a deadline. */
export function monthlyNeeded(target: number, current: number, monthsLeft: number): number {
  const remaining = Math.max(0, target - current);
  if (remaining === 0) return 0;
  return remaining / Math.max(1, monthsLeft);
}
