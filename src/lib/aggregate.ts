import { addDays, addMonths, format, isWithinInterval, parseISO, startOfWeek, subWeeks, subYears } from "date-fns";
import { ptBR } from "date-fns/locale";
import type { Category, Tx } from "./data";

export function inRange(t: Tx, start: Date, end: Date) {
  return isWithinInterval(parseISO(t.date), { start, end });
}

export function sums(list: Tx[]) {
  let income = 0, expense = 0, saving = 0;
  for (const t of list) {
    if (t.type === "income") income += t.amount;
    else if (t.type === "expense") expense += t.amount;
    else saving += t.amount;
  }
  return { income, expense, saving, net: income - expense - saving };
}

export type FlowPoint = { label: string; income: number; expense: number; saving: number; net: number };

export function cashflow(list: Tx[], period: "week" | "month" | "year", ref = new Date()): FlowPoint[] {
  const buckets: { label: string; start: Date; end: Date }[] = [];
  if (period === "week") {
    const cur = startOfWeek(ref, { weekStartsOn: 1 });
    for (let i = 11; i >= 0; i--) {
      const s = subWeeks(cur, i);
      buckets.push({ label: format(s, "dd/MM"), start: s, end: addDays(s, 6) });
    }
  } else if (period === "month") {
    for (let m = 0; m < 12; m++) {
      const s = new Date(ref.getFullYear(), m, 1);
      buckets.push({ label: format(s, "MMM", { locale: ptBR }), start: s, end: addDays(addMonths(s, 1), -1) });
    }
  } else {
    for (let i = 4; i >= 0; i--) {
      const y = subYears(ref, i).getFullYear();
      buckets.push({ label: String(y), start: new Date(y, 0, 1), end: new Date(y, 11, 31) });
    }
  }
  return buckets.map((b) => {
    const s = sums(list.filter((t) => inRange(t, b.start, b.end)));
    return { label: b.label, ...s };
  });
}

export function byCategory(list: Tx[], cats: Category[], type: "expense" | "income" = "expense") {
  const map = new Map<string, number>();
  for (const t of list) if (t.type === type) map.set(t.category_id ?? "none", (map.get(t.category_id ?? "none") ?? 0) + t.amount);
  const total = [...map.values()].reduce((a, b) => a + b, 0);
  return [...map.entries()]
    .map(([id, value]) => {
      const c = cats.find((x) => x.id === id);
      return { id, name: c?.name ?? "Sem categoria", color: c?.color ?? "#c8d6cd", value, pct: total ? (value / total) * 100 : 0 };
    })
    .sort((a, b) => b.value - a.value);
}
