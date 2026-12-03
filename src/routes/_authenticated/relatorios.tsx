import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { addMonths, format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight, PiggyBank, Wallet } from "lucide-react";
import { useCards, useCategories, useTransactions } from "@/lib/data";
import { monthRange, toISODate, weekRange } from "@/lib/finance";
import { byCategory, sums } from "@/lib/aggregate";
import { CashflowPanel, CategoryDonut, Empty, MiniBars, Panel, Stat } from "@/components/app/widgets";
import { METHODS } from "@/components/app/transaction-dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/relatorios")({
  head: () => ({
    meta: [
      { title: "Relatórios — Verdin" },
      { name: "description", content: "Análises completas de cashflow, categorias e pagamentos." },
      { property: "og:title", content: "Relatórios — Verdin" },
      { property: "og:description", content: "Análises completas de cashflow, categorias e pagamentos." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ReportsPage,
});

type Period = "week" | "month" | "year" | "all";

function ReportsPage() {
  const { data: txs = [] } = useTransactions();
  const { data: cats = [] } = useCategories();
  const { data: cards = [] } = useCards();

  const [period, setPeriod] = useState<Period>("month");
  const [ref, setRef] = useState(new Date());

  const range = useMemo(() => {
    if (period === "all") return null;
    if (period === "week") {
      const w = weekRange(ref);
      return { start: toISODate(w.start), end: toISODate(w.end) };
    }
    if (period === "year") {
      return { start: `${ref.getFullYear()}-01-01`, end: `${ref.getFullYear()}-12-31` };
    }
    const m = monthRange(ref);
    return { start: toISODate(m.start), end: toISODate(m.end) };
  }, [period, ref]);

  const scoped = useMemo(
    () => (range ? txs.filter((t) => t.date >= range.start && t.date <= range.end) : txs),
    [txs, range],
  );

  const totals = useMemo(() => sums(scoped), [scoped]);
  const expensesByCat = useMemo(() => byCategory(scoped, cats, "expense"), [scoped, cats]);
  const incomeByCat = useMemo(() => byCategory(scoped, cats, "income"), [scoped, cats]);

  const byMethod = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of scoped) {
      if (t.type !== "expense") continue;
      map.set(t.payment_method, (map.get(t.payment_method) ?? 0) + t.amount);
    }
    return [...map.entries()]
      .map(([k, value]) => ({ label: METHODS[k] ?? k, value }))
      .sort((a, b) => b.value - a.value);
  }, [scoped]);

  const byCard = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of scoped) {
      if (!t.card_id || t.type !== "expense") continue;
      map.set(t.card_id, (map.get(t.card_id) ?? 0) + t.amount);
    }
    return [...map.entries()]
      .map(([id, value]) => ({ label: cards.find((c) => c.id === id)?.name ?? "Cartão", value }))
      .sort((a, b) => b.value - a.value);
  }, [scoped, cards]);

  const step = (dir: number) =>
    setRef((d) =>
      period === "week"
        ? new Date(d.getTime() + dir * 7 * 864e5)
        : period === "year"
          ? addMonths(d, 12 * dir)
          : addMonths(d, dir),
    );

  const label =
    period === "month"
      ? format(ref, "MMMM 'de' yyyy", { locale: ptBR })
      : period === "year"
        ? String(ref.getFullYear())
        : period === "week" && range
          ? `${format(parseISO(range.start), "dd/MM")} – ${format(parseISO(range.end), "dd/MM")}`
          : "Todo o histórico";

  const savingsRate = totals.income > 0 ? ((totals.saving / totals.income) * 100).toFixed(0) : "0";

  return (
    <div className="space-y-5">
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Select
              value={period}
              onValueChange={(v) => {
                setPeriod(v as Period);
                setRef(new Date());
              }}
            >
              <SelectTrigger className="w-36 rounded-full" aria-label="Período do relatório">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="week">Semana</SelectItem>
                <SelectItem value="month">Mês</SelectItem>
                <SelectItem value="year">Ano</SelectItem>
                <SelectItem value="all">Tudo</SelectItem>
              </SelectContent>
            </Select>
            {period !== "all" && (
              <div className="flex items-center gap-1">
                <Button variant="outline" size="icon" aria-label="Período anterior" onClick={() => step(-1)}>
                  <ChevronLeft />
                </Button>
                <span className="min-w-36 text-center text-sm font-semibold capitalize">{label}</span>
                <Button variant="outline" size="icon" aria-label="Próximo período" onClick={() => step(1)}>
                  <ChevronRight />
                </Button>
              </div>
            )}
          </div>
          <span className="text-xs text-muted-foreground">
            Taxa de economia: <strong className="text-foreground">{savingsRate}%</strong> da receita
          </span>
        </div>
      </Panel>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Receitas no período" value={totals.income} icon={<ArrowUpRight />} />
        <Stat label="Despesas no período" value={totals.expense} icon={<ArrowDownRight />} />
        <Stat label="Economias no período" value={totals.saving} icon={<PiggyBank />} />
        <Stat label="Saldo líquido" value={totals.net} icon={<Wallet />} />
      </div>

      <CashflowPanel
        txs={txs}
        defaultPeriod={period === "week" ? "week" : period === "year" ? "year" : "month"}
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Despesas por categoria">
          <CategoryDonut data={expensesByCat} total={totals.expense} />
        </Panel>
        <Panel title="Receitas por categoria">
          <CategoryDonut data={incomeByCat} total={totals.income} label="Total de receitas" />
        </Panel>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Despesas por forma de pagamento">
          {byMethod.length ? <MiniBars data={byMethod} /> : <Empty>Nenhuma despesa no período.</Empty>}
        </Panel>
        <Panel title="Gastos por cartão no período">
          {byCard.length ? <MiniBars data={byCard} /> : <Empty>Nenhuma compra no crédito no período.</Empty>}
        </Panel>
      </div>
    </div>
  );
}
