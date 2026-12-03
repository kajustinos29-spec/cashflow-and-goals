import { createFileRoute } from "@tanstack/react-router";
import { ArrowDownRight, ArrowUpRight, CalendarDays, PiggyBank } from "lucide-react";
import { subMonths } from "date-fns";
import { useCards, useCategories, useGoals, useTransactions } from "@/lib/data";
import { brl, monthRange, weekRange } from "@/lib/finance";
import { byCategory, inRange, sums } from "@/lib/aggregate";
import { CashflowPanel, CategoryDonut, Panel, Progress, Stat, TxTable, cardStats, pctChange } from "@/components/app/widgets";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — Verdin" }, { name: "description", content: "Resumo das suas finanças." }, { property: "og:title", content: "Dashboard — Verdin" }, { property: "og:description", content: "Resumo das suas finanças." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Dashboard,
});

function Dashboard() {
  const { data: txs = [] } = useTransactions();
  const { data: cats = [] } = useCategories();
  const { data: cards = [] } = useCards();
  const { data: goals = [] } = useGoals();
  const now = new Date();
  const m = monthRange(now), pm = monthRange(subMonths(now, 1)), w = weekRange(now);
  const monthTx = txs.filter((t) => inRange(t, m.start, m.end));
  const cur = sums(monthTx), prev = sums(txs.filter((t) => inRange(t, pm.start, pm.end)));
  const week = sums(txs.filter((t) => inRange(t, w.start, w.end)));
  const saved = goals.reduce((a, g) => a + g.current_amount, 0);
  const cat = byCategory(monthTx, cats);
  const budgets = cats.filter((c) => c.monthly_budget);
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-5 min-w-0">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Receitas do mês" value={cur.income} icon={<ArrowUpRight />} hint={pctChange(cur.income, prev.income)} />
          <Stat label="Despesas do mês" value={cur.expense} icon={<ArrowDownRight />} hint={pctChange(cur.expense, prev.expense)} tone={cur.expense > prev.expense ? "down" : "up"} />
          <Stat label="Gastos da semana" value={week.expense} icon={<CalendarDays />} />
          <Stat label="Total economizado" value={saved} icon={<PiggyBank />} />
        </div>
        <CashflowPanel txs={txs} />
        <Panel title="Movimentações recentes"><TxTable txs={txs.slice(0, 8)} cats={cats} cards={cards} /></Panel>
      </div>
      <div className="space-y-5">
        <Panel title="Gastos por categoria (mês)"><CategoryDonut data={cat} total={cur.expense} /></Panel>
        {budgets.length > 0 && (
          <Panel title="Orçamentos do mês">
            <div className="space-y-3">{budgets.map((c) => { const s = cat.find((x) => x.id === c.id)?.value ?? 0; return (
              <div key={c.id}><div className="flex justify-between text-sm"><span>{c.name}</span><span className={s > (c.monthly_budget ?? 0) ? "text-destructive" : ""}>{brl(s)} / {brl(c.monthly_budget ?? 0)}</span></div><Progress className="mt-1" value={(s / (c.monthly_budget ?? 1)) * 100} /></div>); })}</div>
          </Panel>
        )}
        <Panel title="Cartões">
          <div className="space-y-3">{cards.length ? cards.map((c) => { const s = cardStats(c, txs); return (
            <div key={c.id}><div className="flex justify-between text-sm"><span className="font-semibold">{c.name}</span><span>Fatura {brl(s.current)}</span></div><Progress className="mt-1" value={s.pct} /><p className="mt-1 text-xs text-muted-foreground">Disponível {brl(s.available)}</p></div>); }) : <p className="text-sm text-muted-foreground">Nenhum cartão cadastrado.</p>}</div>
        </Panel>
        <Panel title="Metas">
          <div className="space-y-3">{goals.length ? goals.map((g) => (
            <div key={g.id}><div className="flex justify-between text-sm"><span className="font-semibold">{g.name}</span><span>{((g.current_amount / g.target_amount) * 100).toFixed(0)}%</span></div><Progress className="mt-1" value={(g.current_amount / g.target_amount) * 100} /><p className="mt-1 text-xs text-muted-foreground">{brl(g.current_amount)} de {brl(g.target_amount)}</p></div>)) : <p className="text-sm text-muted-foreground">Nenhuma meta criada.</p>}</div>
        </Panel>
      </div>
    </div>
  );
}
