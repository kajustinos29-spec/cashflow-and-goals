import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { addMonths, format, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CreditCard, Pencil, Plus, Receipt, Trash2 } from "lucide-react";
import {
  useCards,
  useCategories,
  useDeleteCard,
  useDeleteTransaction,
  useSaveCard,
  useTransactions,
  type Card,
  type Tx,
} from "@/lib/data";
import { brl, invoiceDueDate, invoiceMonth, toISODate } from "@/lib/finance";
import { sums } from "@/lib/aggregate";
import { Empty, Panel, Progress, TxTable, cardStats } from "@/components/app/widgets";
import { TransactionDialog } from "@/components/app/transaction-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/_authenticated/cartoes")({
  head: () => ({
    meta: [
      { title: "Cartões — Verdin" },
      { name: "description", content: "Controle de cartões de crédito, limites e faturas." },
      { property: "og:title", content: "Cartões — Verdin" },
      { property: "og:description", content: "Controle de cartões de crédito, limites e faturas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CardsPage,
});

const BRANDS = ["Mastercard", "Visa", "Elo", "Amex", "Hipercard", "Outro"] as const;

const cardSchema = z.object({
  name: z.string().trim().min(1, "Informe o nome do cartão").max(60),
  brand: z.string().min(1),
  last4: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{4}$/.test(v), "Informe 4 dígitos numéricos"),
  credit_limit: z.number().nonnegative("Limite inválido").max(1e10),
  closing_day: z.number().int().min(1, "Dia entre 1 e 31").max(31, "Dia entre 1 e 31"),
  due_day: z.number().int().min(1, "Dia entre 1 e 31").max(31, "Dia entre 1 e 31"),
});

function BrandMark({ brand, dark }: { brand: string; dark: boolean }) {
  if (brand === "Mastercard") {
    return (
      <span className="inline-flex items-center" aria-label="Mastercard">
        <span className={`size-5 rounded-full ${dark ? "bg-card/85" : "bg-primary/80"}`} />
        <span className="-ml-2 size-5 rounded-full bg-accent/90" />
      </span>
    );
  }
  return (
    <span className={`text-xs font-extrabold tracking-wider uppercase ${dark ? "text-primary-foreground" : "text-primary"}`}>
      {brand}
    </span>
  );
}

function CardsPage() {
  const { data: cards = [], isLoading } = useCards();
  const { data: txs = [] } = useTransactions();
  const { data: cats = [] } = useCategories();
  const delCard = useDeleteCard();
  const delTx = useDeleteTransaction();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cardDialogOpen, setCardDialogOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<Card | null>(null);
  const [deletingCard, setDeletingCard] = useState<Card | null>(null);
  const [txOpen, setTxOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Tx | null>(null);
  const [deletingTx, setDeletingTx] = useState<Tx | null>(null);
  const [monthsSpan, setMonthsSpan] = useState<"6" | "12">("6");
  const [invoiceFilter, setInvoiceFilter] = useState<"all" | "current" | "next">("current");

  const selected = useMemo(
    () => cards.find((c) => c.id === selectedId) ?? cards[0] ?? null,
    [cards, selectedId],
  );

  const selectedStats = useMemo(
    () => (selected ? cardStats(selected, txs) : null),
    [selected, txs],
  );

  const nextMonth = useMemo(() => {
    if (!selectedStats) return "";
    const [y, m] = selectedStats.cur.split("-").map(Number);
    return format(addMonths(new Date(y ?? 2026, (m ?? 1) - 1, 1), 1), "yyyy-MM");
  }, [selectedStats]);

  const nextInvoiceAmount = useMemo(() => {
    if (!selected || !nextMonth) return 0;
    return txs
      .filter((t) => t.card_id === selected.id && invoiceMonth(t.date, selected.closing_day) === nextMonth)
      .reduce((acc, t) => acc + t.amount, 0);
  }, [selected, nextMonth, txs]);

  const cardFlowData = useMemo(() => {
    const span = Number(monthsSpan);
    const now = new Date();
    const pastOffset = span === 6 ? 2 : 5;
    return Array.from({ length: span }, (_, idx) => {
      const ref = addMonths(subMonths(now, pastOffset), idx);
      const ym = format(ref, "yyyy-MM");
      const label = format(ref, "MMM", { locale: ptBR });
      const fullLabel = format(ref, "MMM yyyy", { locale: ptBR });
      const monthStart = format(new Date(ref.getFullYear(), ref.getMonth(), 1), "yyyy-MM-dd");
      const monthEnd = toISODate(new Date(ref.getFullYear(), ref.getMonth() + 1, 0));
      const monthIncome = sums(txs.filter((t) => t.date >= monthStart && t.date <= monthEnd)).income;
      const invoiceTotal = selected
        ? txs
            .filter((t) => t.card_id === selected.id && invoiceMonth(t.date, selected.closing_day) === ym)
            .reduce((acc, t) => acc + t.amount, 0)
        : 0;
      return {
        label,
        fullLabel,
        income: monthIncome,
        invoiceNeg: -invoiceTotal,
        invoice: invoiceTotal,
      };
    });
  }, [monthsSpan, selected, txs]);

  const cardTransactions = useMemo(() => {
    if (!selected || !selectedStats) return [];
    return txs.filter((t) => {
      if (t.card_id !== selected.id) return false;
      const m = invoiceMonth(t.date, selected.closing_day);
      if (invoiceFilter === "current") return m === selectedStats.cur;
      if (invoiceFilter === "next") return m === nextMonth;
      return true;
    });
  }, [selected, selectedStats, txs, invoiceFilter, nextMonth]);

  async function confirmDeleteCard() {
    if (!deletingCard) return;
    try {
      await delCard.mutateAsync(deletingCard.id);
      toast.success("Cartão excluído");
      if (selectedId === deletingCard.id) setSelectedId(null);
    } catch {
      toast.error("Não foi possível excluir o cartão");
    }
    setDeletingCard(null);
  }

  async function confirmDeleteTx(all: boolean) {
    if (!deletingTx) return;
    try {
      await delTx.mutateAsync({ id: deletingTx.id, groupId: all ? deletingTx.group_id : null });
      toast.success(all ? "Parcelas excluídas" : "Lançamento excluído");
    } catch {
      toast.error("Não foi possível excluir");
    }
    setDeletingTx(null);
  }

  function openNewCard() {
    setEditingCard(null);
    setCardDialogOpen(true);
  }

  function openEditCard(c: Card) {
    setEditingCard(c);
    setCardDialogOpen(true);
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-[310px_290px_minmax(0,1fr)]">
        {/* Left panel: My Cards */}
        <section className="rounded-2xl border bg-secondary/65 p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-bold">Meus cartões</h2>
            <Button variant="ghost" size="sm" className="h-8 rounded-full px-3 font-semibold" onClick={openNewCard}>
              <Plus className="size-4" /> Novo
            </Button>
          </div>

          {isLoading ? (
            <p className="text-sm text-muted-foreground">Carregando cartões…</p>
          ) : cards.length === 0 ? (
            <div className="rounded-2xl border border-dashed bg-card p-6 text-center">
              <CreditCard className="mx-auto size-8 text-primary" />
              <p className="mt-3 text-sm font-semibold">Nenhum cartão cadastrado</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Cadastre seus cartões para acompanhar limites, faturas e parcelas.
              </p>
              <Button size="sm" className="mt-4 rounded-full" onClick={openNewCard}>
                <Plus className="size-4" /> Adicionar cartão
              </Button>
            </div>
          ) : (
            <div className="space-y-3.5">
              {cards.map((c) => {
                const st = cardStats(c, txs);
                const isSelected = selected?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className={`w-full rounded-2xl p-4 text-left transition-all ${
                      c.dark
                        ? "bg-primary text-primary-foreground"
                        : "border bg-card text-card-foreground"
                    } ${
                      isSelected
                        ? "ring-2 ring-accent ring-offset-2 ring-offset-background shadow-sm"
                        : "opacity-90 hover:opacity-100"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className={`text-xs font-medium ${c.dark ? "text-primary-foreground/80" : "text-muted-foreground"}`}>
                        {c.name}
                      </span>
                      <BrandMark brand={c.brand} dark={c.dark} />
                    </div>

                    <div className="mt-4 flex items-baseline justify-between gap-2">
                      <div>
                        <p className="text-xl font-extrabold tracking-tight">{brl(st.available)}</p>
                        <p className={`text-[11px] ${c.dark ? "text-primary-foreground/75" : "text-muted-foreground"}`}>
                          Disponível · fatura {brl(st.current)}
                        </p>
                      </div>
                      <span className={`text-xs font-medium ${c.dark ? "text-primary-foreground/85" : "text-muted-foreground"}`}>
                        Crédito
                      </span>
                    </div>

                    <div className={`mt-4 grid grid-cols-[1fr_auto_auto] gap-3 text-[11px] ${c.dark ? "text-primary-foreground/80" : "text-muted-foreground"}`}>
                      <div>
                        <p className="opacity-75">Cartão</p>
                        <p className={`font-semibold tracking-wider ${c.dark ? "text-primary-foreground" : "text-foreground"}`}>
                          •••• {c.last4 ?? "0000"}
                        </p>
                      </div>
                      <div>
                        <p className="opacity-75">Fecha</p>
                        <p className={`font-semibold ${c.dark ? "text-primary-foreground" : "text-foreground"}`}>
                          Dia {c.closing_day}
                        </p>
                      </div>
                      <div>
                        <p className="opacity-75">Vence</p>
                        <p className={`font-semibold ${c.dark ? "text-primary-foreground" : "text-foreground"}`}>
                          Dia {c.due_day}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Middle column: Quick actions + Details & Spending Limits */}
        <div className="space-y-5">
          <Panel>
            {selected && selectedStats ? (
              <>
                <div className="grid grid-cols-3 gap-2 rounded-2xl bg-secondary p-2">
                  <button
                    type="button"
                    onClick={() => setTxOpen(true)}
                    className="flex flex-col items-center gap-1 rounded-xl py-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-card"
                  >
                    <span className="grid size-8 place-items-center rounded-lg bg-card text-primary shadow-xs">
                      <Receipt className="size-4" />
                    </span>
                    Lançar
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditCard(selected)}
                    className="flex flex-col items-center gap-1 rounded-xl py-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-card"
                  >
                    <span className="grid size-8 place-items-center rounded-lg bg-card text-primary shadow-xs">
                      <Pencil className="size-4" />
                    </span>
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingCard(selected)}
                    className="flex flex-col items-center gap-1 rounded-xl py-2.5 text-xs font-semibold text-destructive transition-colors hover:bg-card"
                  >
                    <span className="grid size-8 place-items-center rounded-lg bg-card text-destructive shadow-xs">
                      <Trash2 className="size-4" />
                    </span>
                    Excluir
                  </button>
                </div>

                <div className="mt-5 space-y-4">
                  <div>
                    <p className="text-xs text-muted-foreground">Cartão selecionado</p>
                    <p className="mt-0.5 text-base font-bold tracking-wide">
                      {selected.name} · •••• {selected.last4 ?? "0000"}
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-sm">
                    <div>
                      <p className="text-xs text-muted-foreground">Fechamento</p>
                      <p className="font-bold">Dia {selected.closing_day}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Vencimento</p>
                      <p className="font-bold">Dia {selected.due_day}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Status</p>
                      <Badge
                        variant={selectedStats.pct >= 90 ? "destructive" : "default"}
                        className="mt-0.5 rounded-full"
                      >
                        {selectedStats.pct >= 100 ? "Estourado" : selectedStats.pct >= 85 ? "Alerta" : "Ativo"}
                      </Badge>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 rounded-xl bg-muted p-3 text-xs">
                    <div>
                      <p className="text-muted-foreground">Fatura atual</p>
                      <p className="mt-0.5 text-sm font-extrabold">{brl(selectedStats.current)}</p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Vence {format(invoiceDueDate(selectedStats.cur, selected.closing_day, selected.due_day), "dd/MM")}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Próxima fatura</p>
                      <p className="mt-0.5 text-sm font-extrabold">{brl(nextInvoiceAmount)}</p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Parcelas e novas compras
                      </p>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <Empty>Selecione ou adicione um cartão para ver os detalhes.</Empty>
            )}
          </Panel>

          <Panel
            title="Limite de gastos"
            action={
              selected ? (
                <span className="text-xs font-medium text-muted-foreground">
                  {selected.brand}
                </span>
              ) : null
            }
          >
            {selected && selectedStats ? (
              <div className="space-y-3">
                <Progress value={selectedStats.pct} />
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span>
                    <strong className="text-sm font-bold text-foreground">{brl(selectedStats.used)}</strong>{" "}
                    <span className="text-muted-foreground">gastos de {brl(selected.credit_limit)}</span>
                  </span>
                  <span className="font-bold">{selectedStats.pct.toFixed(0)}%</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Limite disponível:{" "}
                  <strong className={selectedStats.available < 0 ? "text-destructive" : "text-foreground"}>
                    {brl(selectedStats.available)}
                  </strong>
                </p>
              </div>
            ) : (
              <Empty>Sem limite para exibir.</Empty>
            )}
          </Panel>
        </div>

        {/* Right column: Card Cashflow Chart */}
        <Panel
          title="Cashflow do cartão"
          action={
            <Select value={monthsSpan} onValueChange={(v) => setMonthsSpan(v as "6" | "12")}>
              <SelectTrigger className="w-36 rounded-full" aria-label="Período do gráfico">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="6">6 meses</SelectItem>
                <SelectItem value="12">12 meses</SelectItem>
              </SelectContent>
            </Select>
          }
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-4 text-xs">
              <span className="flex items-center gap-1.5">
                <i className="size-2.5 rounded-full bg-chart-2" />
                Receitas do mês
              </span>
              <span className="flex items-center gap-1.5">
                <i className="size-2.5 rounded-full bg-chart-1" />
                Fatura do cartão
              </span>
            </div>
            {selected && selectedStats && (
              <span className="text-xs text-muted-foreground">
                Comprometido total: <strong className="text-foreground">{brl(selectedStats.used)}</strong>
              </span>
            )}
          </div>

          <div className="h-72">
            <ResponsiveContainer>
              <BarChart data={cardFlowData} stackOffset="sign">
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => (Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v))}
                  width={42}
                />
                <Tooltip
                  cursor={{ fill: "var(--muted)" }}
                  contentStyle={{ borderRadius: 12, border: "1px solid var(--border)" }}
                  labelFormatter={(_, payload) =>
                    (payload?.[0]?.payload as { fullLabel?: string } | undefined)?.fullLabel ?? ""
                  }
                  formatter={(v: number, name: string) => [
                    brl(Math.abs(v)),
                    name === "income" ? "Receitas" : "Fatura do cartão",
                  ]}
                />
                <Bar dataKey="income" stackId="flow" fill="var(--chart-2)" radius={[6, 6, 0, 0]} maxBarSize={36} />
                <Bar dataKey="invoiceNeg" stackId="flow" fill="var(--chart-1)" radius={[6, 6, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      {/* Bottom full-width panel: Card invoices & transactions */}
      <Panel
        title={selected ? `Compras em ${selected.name}` : "Compras no cartão"}
        action={
          selected && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-full bg-muted p-1 text-xs font-semibold">
                {(
                  [
                    ["current", "Fatura atual"],
                    ["next", "Próxima"],
                    ["all", "Todas"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setInvoiceFilter(key)}
                    className={`rounded-full px-3 py-1 transition-colors ${
                      invoiceFilter === key ? "bg-card text-foreground shadow-xs" : "text-muted-foreground"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <Button size="sm" className="rounded-full" onClick={() => setTxOpen(true)}>
                <Plus className="size-4" /> Nova compra
              </Button>
            </div>
          )
        }
      >
        {selected ? (
          <TxTable
            txs={cardTransactions}
            cats={cats}
            cards={cards}
            onEdit={setEditingTx}
            onDelete={setDeletingTx}
          />
        ) : (
          <Empty>Cadastre um cartão para acompanhar seus lançamentos e parcelas.</Empty>
        )}
      </Panel>

      <CardDialog open={cardDialogOpen} onOpenChange={setCardDialogOpen} edit={editingCard} />

      <TransactionDialog
        open={txOpen || !!editingTx}
        onOpenChange={(o) => {
          if (!o) {
            setTxOpen(false);
            setEditingTx(null);
          }
        }}
        edit={editingTx}
        defaults={selected ? { type: "expense", card_id: selected.id } : { type: "expense" }}
      />

      <AlertDialog open={!!deletingCard} onOpenChange={(o) => !o && setDeletingCard(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir cartão?</AlertDialogTitle>
            <AlertDialogDescription>
              "{deletingCard?.name}" e todas as compras vinculadas a este cartão serão removidas permanentemente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={confirmDeleteCard}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deletingTx} onOpenChange={(o) => !o && setDeletingTx(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir lançamento?</AlertDialogTitle>
            <AlertDialogDescription>
              {deletingTx?.group_id
                ? `"${deletingTx.description}" faz parte de uma série de ${deletingTx.installment_total} parcelas.`
                : `"${deletingTx?.description}" será removido permanentemente.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            {deletingTx?.group_id && (
              <Button variant="outline" onClick={() => confirmDeleteTx(true)}>
                Excluir toda a série
              </Button>
            )}
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => confirmDeleteTx(false)}
            >
              {deletingTx?.group_id ? "Só este" : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function CardDialog({
  open,
  onOpenChange,
  edit,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  edit: Card | null;
}) {
  const saveCard = useSaveCard();
  const [name, setName] = useState("");
  const [brand, setBrand] = useState<string>("Mastercard");
  const [last4, setLast4] = useState("");
  const [limit, setLimit] = useState("");
  const [closingDay, setClosingDay] = useState("10");
  const [dueDay, setDueDay] = useState("17");
  const [dark, setDark] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(edit?.name ?? "");
    setBrand(edit?.brand ?? "Mastercard");
    setLast4(edit?.last4 ?? "");
    setLimit(edit ? String(edit.credit_limit) : "");
    setClosingDay(String(edit?.closing_day ?? 10));
    setDueDay(String(edit?.due_day ?? 17));
    setDark(edit?.dark ?? false);
  }, [open, edit]);

  async function submit() {
    const parsed = cardSchema.safeParse({
      name,
      brand,
      last4,
      credit_limit: Number(limit.replace(",", ".")) || 0,
      closing_day: Number(closingDay),
      due_day: Number(dueDay),
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Verifique os dados do cartão");
      return;
    }
    const payload = {
      name: parsed.data.name,
      brand: parsed.data.brand,
      last4: parsed.data.last4 || null,
      credit_limit: parsed.data.credit_limit,
      closing_day: parsed.data.closing_day,
      due_day: parsed.data.due_day,
      dark,
    };
    try {
      await saveCard.mutateAsync(edit ? { id: edit.id, ...payload } : payload);
      toast.success(edit ? "Cartão atualizado" : "Cartão cadastrado");
      onOpenChange(false);
    } catch {
      toast.error("Não foi possível salvar o cartão");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{edit ? "Editar cartão" : "Novo cartão"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="card-name">Nome do cartão</Label>
            <Input
              id="card-name"
              placeholder="Ex.: Nubank Platinum"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Bandeira</Label>
              <Select value={brand} onValueChange={setBrand}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BRANDS.map((b) => (
                    <SelectItem key={b} value={b}>
                      {b}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="card-last4">Últimos 4 dígitos</Label>
              <Input
                id="card-last4"
                maxLength={4}
                inputMode="numeric"
                placeholder="1234"
                value={last4}
                onChange={(e) => setLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="card-limit">Limite (R$)</Label>
              <Input
                id="card-limit"
                inputMode="decimal"
                placeholder="5000"
                value={limit}
                onChange={(e) => setLimit(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="card-close">Fechamento</Label>
              <Input
                id="card-close"
                type="number"
                min={1}
                max={31}
                value={closingDay}
                onChange={(e) => setClosingDay(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="card-due">Vencimento</Label>
              <Input
                id="card-due"
                type="number"
                min={1}
                max={31}
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-muted p-3">
            <div>
              <Label htmlFor="card-dark">Cartão escuro</Label>
              <p className="text-xs text-muted-foreground">Exibir no estilo verde escuro</p>
            </div>
            <Switch id="card-dark" checked={dark} onCheckedChange={setDark} />
          </div>

          <Button className="h-11" onClick={submit} disabled={saveCard.isPending}>
            {edit ? "Salvar alterações" : "Cadastrar cartão"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
