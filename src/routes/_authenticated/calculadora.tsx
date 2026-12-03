import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Calculator, Coins, PiggyBank, TrendingUp } from "lucide-react";
import { brl, compound } from "@/lib/finance";
import { Panel, Stat } from "@/components/app/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/calculadora")({
  head: () => ({
    meta: [
      { title: "Calculadora de rendimentos — Verdin" },
      { name: "description", content: "Simule juros compostos e projeção de patrimônio." },
      { property: "og:title", content: "Calculadora de rendimentos — Verdin" },
      { property: "og:description", content: "Simule juros compostos e projeção de patrimônio." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CalculatorPage,
});

const RATE_PRESETS = [
  { label: "Poupança ~7%", value: "7" },
  { label: "CDI ~11%", value: "11" },
  { label: "Tesouro ~12,5%", value: "12.5" },
];

function CalculatorPage() {
  const [initial, setInitial] = useState("1000");
  const [monthly, setMonthly] = useState("500");
  const [annualRate, setAnnualRate] = useState("11");
  const [term, setTerm] = useState("24");
  const [unit, setUnit] = useState<"months" | "years">("months");

  const months = useMemo(() => {
    const n = Math.max(1, Math.min(600, Math.floor(Number(term) || 1)));
    return unit === "years" ? Math.min(600, n * 12) : n;
  }, [term, unit]);

  const rows = useMemo(
    () =>
      compound({
        initial: Math.max(0, Number(initial.replace(",", ".")) || 0),
        monthly: Math.max(0, Number(monthly.replace(",", ".")) || 0),
        annualRate: Math.max(0, Number(annualRate.replace(",", ".")) || 0),
        months,
      }),
    [initial, monthly, annualRate, months],
  );

  const last = rows.at(-1) ?? { month: 0, invested: 0, interest: 0, total: 0 };

  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
        <Panel title="Simulador de juros compostos">
          <div className="grid gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="calc-initial">Valor inicial (R$)</Label>
              <Input
                id="calc-initial"
                inputMode="decimal"
                value={initial}
                onChange={(e) => setInitial(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="calc-monthly">Aporte mensal (R$)</Label>
              <Input
                id="calc-monthly"
                inputMode="decimal"
                value={monthly}
                onChange={(e) => setMonthly(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="calc-rate">Rentabilidade anual (%)</Label>
              <Input
                id="calc-rate"
                inputMode="decimal"
                value={annualRate}
                onChange={(e) => setAnnualRate(e.target.value)}
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {RATE_PRESETS.map((p) => (
                  <Button
                    key={p.label}
                    type="button"
                    size="sm"
                    variant={annualRate === p.value ? "default" : "secondary"}
                    className="h-7 rounded-full px-3 text-xs"
                    onClick={() => setAnnualRate(p.value)}
                  >
                    {p.label}
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="calc-term">Prazo</Label>
              <div className="flex gap-2">
                <Input
                  id="calc-term"
                  type="number"
                  min={1}
                  max={unit === "years" ? 50 : 600}
                  value={term}
                  onChange={(e) => setTerm(e.target.value)}
                />
                <Select value={unit} onValueChange={(v) => setUnit(v as "months" | "years")}>
                  <SelectTrigger className="w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="months">Meses</SelectItem>
                    <SelectItem value="years">Anos</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="rounded-xl bg-muted p-3 text-xs text-muted-foreground">
              Projeção considerando capitalização mensal equivalente sobre {months}{" "}
              {months === 1 ? "mês" : "meses"}.
            </div>
          </div>
        </Panel>

        <div className="space-y-5 min-w-0">
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat label="Valor acumulado" value={last.total} icon={<TrendingUp />} />
            <Stat label="Total investido" value={last.invested} icon={<PiggyBank />} />
            <Stat label="Total em juros" value={last.interest} icon={<Coins />} />
          </div>

          <Panel title="Evolução do patrimônio">
            <div className="mb-3 flex gap-4 text-xs">
              <span className="flex items-center gap-1.5">
                <i className="size-2.5 rounded-full bg-chart-1" />
                Total acumulado
              </span>
              <span className="flex items-center gap-1.5">
                <i className="size-2.5 rounded-full bg-chart-2" />
                Total investido
              </span>
            </div>
            <div className="h-72">
              <ResponsiveContainer>
                <AreaChart data={rows}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(m: number) => `${m}m`}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) => (Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v))}
                    width={46}
                  />
                  <Tooltip
                    contentStyle={{ borderRadius: 12, border: "1px solid var(--border)" }}
                    labelFormatter={(m) => `Mês ${m}`}
                    formatter={(v: number, name: string) => [
                      brl(v),
                      name === "total" ? "Acumulado" : "Investido",
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="total"
                    stroke="var(--chart-1)"
                    fill="var(--chart-1)"
                    fillOpacity={0.18}
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="invested"
                    stroke="var(--chart-2)"
                    fill="var(--chart-2)"
                    fillOpacity={0.28}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </div>
      </div>

      <Panel
        title="Detalhamento por período"
        action={
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Calculator className="size-3.5" /> {rows.length} meses simulados
          </span>
        }
      >
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-secondary text-left text-xs text-muted-foreground">
                <th className="rounded-l-lg px-3 py-2 font-medium">Mês</th>
                <th className="px-3 py-2 text-right font-medium">Total investido</th>
                <th className="px-3 py-2 text-right font-medium">Juros acumulados</th>
                <th className="rounded-r-lg px-3 py-2 text-right font-medium">Total acumulado</th>
              </tr>
            </thead>
            <tbody>
              {rows
                .filter((r) => rows.length <= 24 || r.month % 12 === 0 || r.month === rows.length)
                .map((r) => (
                  <tr key={r.month} className="border-b border-border last:border-0">
                    <td className="px-3 py-2.5 font-medium">Mês {r.month}</td>
                    <td className="px-3 py-2.5 text-right text-muted-foreground">{brl(r.invested)}</td>
                    <td className="px-3 py-2.5 text-right font-semibold text-success">+{brl(r.interest)}</td>
                    <td className="px-3 py-2.5 text-right font-bold">{brl(r.total)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
