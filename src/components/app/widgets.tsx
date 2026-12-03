import { useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Line, ComposedChart } from "recharts";
import { Pencil, Trash2 } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { brl, fmtDate, invoiceMonth, toISODate } from "@/lib/finance";
import { cashflow, sums } from "@/lib/aggregate";
import type { Card, Category, Tx } from "@/lib/data";
import { METHODS } from "./transaction-dialog";

export function Panel({ title, action, children, className = "" }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card-surface p-5 ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="font-bold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, icon, hint, tone }: { label: string; value: number; icon: ReactNode; hint?: string; tone?: "up" | "down" }) {
  return (
    <div className="card-surface p-5">
      <div className="grid size-10 place-items-center rounded-xl bg-secondary text-primary">{icon}</div>
      {hint && (
        <span className={`mt-3 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone === "down" ? "bg-destructive/10 text-destructive" : "bg-accent/60 text-accent-foreground"}`}>
          {hint}
        </span>
      )}
      <p className="mt-2 text-2xl font-extrabold tracking-tight">{brl(value)}</p>
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

export const pctChange = (now: number, before: number) =>
  before === 0 ? (now === 0 ? "0%" : "novo") : `${now >= before ? "+" : ""}${(((now - before) / before) * 100).toFixed(0)}%`;

const tick = { fontSize: 12, fill: "var(--muted-foreground)" };
const compact = (v: number) => (Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v));

export function CashflowPanel({ txs, defaultPeriod = "month" }: { txs: Tx[]; defaultPeriod?: "week" | "month" | "year" }) {
  const [period, setPeriod] = useState(defaultPeriod);
  const data = cashflow(txs, period).map((d) => ({ ...d, expenseNeg: -d.expense }));
  const total = sums(txs.filter((t) => t.date <= toISODate(new Date())));
  return (
    <Panel
      title="Cashflow"
      action={
        <Select value={period} onValueChange={(v) => setPeriod(v as typeof period)}>
          <SelectTrigger className="w-36 rounded-full" aria-label="Período do cashflow"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="week">Semanal</SelectItem>
            <SelectItem value="month">Mensal</SelectItem>
            <SelectItem value="year">Anual</SelectItem>
          </SelectContent>
        </Select>
      }
    >
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-xs text-muted-foreground">Saldo acumulado</p>
          <p className="text-2xl font-extrabold">{brl(total.net)}</p>
        </div>
        <div className="flex gap-4 text-xs">
          <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-full bg-chart-1" />Receitas</span>
          <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-full bg-chart-2" />Despesas</span>
          <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-full bg-chart-4" />Saldo</span>
        </div>
      </div>
      <div className="h-64">
        <ResponsiveContainer>
          <ComposedChart data={data} stackOffset="sign">
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} />
            <YAxis tick={tick} axisLine={false} tickLine={false} tickFormatter={compact} width={40} />
            <Tooltip
              cursor={{ fill: "var(--muted)" }}
              contentStyle={{ borderRadius: 12, border: "1px solid var(--border)" }}
              formatter={(v: number, name: string) => [brl(Math.abs(v)), name === "income" ? "Receitas" : name === "expenseNeg" ? "Despesas" : "Saldo"]}
            />
            <Bar dataKey="income" stackId="a" fill="var(--chart-1)" radius={[6, 6, 0, 0]} maxBarSize={28} />
            <Bar dataKey="expenseNeg" stackId="a" fill="var(--chart-2)" radius={[6, 6, 0, 0]} maxBarSize={28} />
            <Line dataKey="net" stroke="var(--chart-4)" strokeWidth={2} dot={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  );
}

export function CategoryDonut({ data, total, label = "Total de despesas" }: { data: { id: string; name: string; color: string; value: number; pct: number }[]; total: number; label?: string }) {
  if (!data.length) return <Empty>Nenhuma despesa no período.</Empty>;
  return (
    <div>
      <div className="relative mx-auto h-48 w-48">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={data} dataKey="value" innerRadius={62} outerRadius={88} paddingAngle={2} stroke="none">
              {data.map((d) => <Cell key={d.id} fill={d.color} />)}
            </Pie>
            <Tooltip formatter={(v: number) => brl(v)} contentStyle={{ borderRadius: 12 }} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-[11px] text-muted-foreground">{label}</p>
            <p className="text-lg font-extrabold">{brl(total)}</p>
          </div>
        </div>
      </div>
      <ul className="mt-4 space-y-2">
        {data.slice(0, 7).map((d) => (
          <li key={d.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 text-sm">
            <span className="w-11 rounded-md py-0.5 text-center text-[11px] font-bold" style={{ background: d.color, color: "white" }}>{d.pct.toFixed(0)}%</span>
            <span className="truncate">{d.name}</span>
            <span className="font-semibold">{brl(d.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl bg-muted p-6 text-center text-sm text-muted-foreground">{children}</p>;
}

export function Progress({ value, className = "" }: { value: number; className?: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className={`flex h-2.5 gap-1 ${className}`}>
      <div className="rounded-full bg-primary" style={{ width: `${v}%` }} />
      <div className={`flex-1 rounded-full ${v >= 100 ? "bg-primary" : "bg-accent"}`} />
    </div>
  );
}

export function TxTable({ txs, cats, cards, onEdit, onDelete }: { txs: Tx[]; cats: Category[]; cards: Card[]; onEdit?: (t: Tx) => void; onDelete?: (t: Tx) => void }) {
  if (!txs.length) return <Empty>Nenhuma movimentação por aqui ainda.</Empty>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="bg-secondary text-left text-xs text-muted-foreground">
            <th className="rounded-l-lg px-3 py-2.5 font-medium">Movimentação</th>
            <th className="px-3 py-2.5 font-medium">Data</th>
            <th className="px-3 py-2.5 font-medium">Pagamento</th>
            <th className="px-3 py-2.5 text-right font-medium">Valor</th>
            {(onEdit || onDelete) && <th className="rounded-r-lg px-3 py-2.5" />}
          </tr>
        </thead>
        <tbody>
          {txs.map((t) => {
            const cat = cats.find((c) => c.id === t.category_id);
            const card = cards.find((c) => c.id === t.card_id);
            return (
              <tr key={t.id} className="border-b border-border last:border-0">
                <td className="px-3 py-3">
                  <p className="font-semibold">
                    {t.description}
                    {t.installment_total ? <span className="ml-1 text-xs font-normal text-muted-foreground">({t.installment_number}/{t.installment_total})</span> : null}
                  </p>
                  <p className="text-xs text-muted-foreground">{t.type === "saving" ? "Economia" : cat?.name ?? "Sem categoria"}</p>
                </td>
                <td className="px-3 py-3 text-muted-foreground">{fmtDate(t.date)}</td>
                <td className="px-3 py-3 text-muted-foreground">
                  {card ? `${card.name} · fatura ${invoiceMonth(t.date, card.closing_day).split("-").reverse().join("/")}` : METHODS[t.payment_method] ?? t.payment_method}
                </td>
                <td className={`px-3 py-3 text-right font-bold ${t.type === "income" ? "text-success" : t.type === "expense" ? "text-destructive" : "text-primary"}`}>
                  {t.type === "income" ? "+" : "−"}{brl(t.amount)}
                </td>
                {(onEdit || onDelete) && (
                  <td className="px-3 py-3 text-right whitespace-nowrap">
                    {onEdit && <Button variant="ghost" size="icon" aria-label="Editar" onClick={() => onEdit(t)}><Pencil className="size-4" /></Button>}
                    {onDelete && <Button variant="ghost" size="icon" aria-label="Excluir" onClick={() => onDelete(t)}><Trash2 className="size-4" /></Button>}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function cardStats(card: Card, txs: Tx[], ref = new Date()) {
  const cur = invoiceMonth(toISODate(ref), card.closing_day);
  const mine = txs.filter((t) => t.card_id === card.id);
  const current = mine.filter((t) => invoiceMonth(t.date, card.closing_day) === cur).reduce((a, t) => a + t.amount, 0);
  const used = mine.filter((t) => invoiceMonth(t.date, card.closing_day) >= cur).reduce((a, t) => a + t.amount, 0);
  return { cur, current, used, available: card.credit_limit - used, pct: card.credit_limit ? (used / card.credit_limit) * 100 : 0 };
}

export function MiniBars({ data }: { data: { label: string; value: number }[] }) {
  return (
    <div className="h-48">
      <ResponsiveContainer>
        <BarChart data={data}>
          <XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} />
          <YAxis hide />
          <Tooltip formatter={(v: number) => brl(v)} cursor={{ fill: "var(--muted)" }} contentStyle={{ borderRadius: 12 }} />
          <Bar dataKey="value" fill="var(--chart-1)" radius={[6, 6, 6, 6]} maxBarSize={32} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
