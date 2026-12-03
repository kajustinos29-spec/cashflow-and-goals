import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { addMonths, format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useCards, useCategories, useDeleteTransaction, useTransactions, type Tx } from "@/lib/data";
import { brl, toISODate, monthRange, weekRange } from "@/lib/finance";
import { sums } from "@/lib/aggregate";
import { Panel, TxTable } from "@/components/app/widgets";
import { TransactionDialog } from "@/components/app/transaction-dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/_authenticated/transacoes")({
  head: () => ({
    meta: [
      { title: "Movimentações — Verdin" },
      { name: "description", content: "Todas as suas receitas, despesas e economias com filtros." },
      { property: "og:title", content: "Movimentações — Verdin" },
      { property: "og:description", content: "Todas as suas receitas, despesas e economias com filtros." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TransactionsPage,
});

type Period = "month" | "week" | "year" | "custom" | "all";

function TransactionsPage() {
  const { data: txs = [], isLoading } = useTransactions();
  const { data: cats = [] } = useCategories();
  const { data: cards = [] } = useCards();
  const del = useDeleteTransaction();

  const [period, setPeriod] = useState<Period>("month");
  const [ref, setRef] = useState(new Date());
  const [from, setFrom] = useState(toISODate(monthRange(new Date()).start));
  const [to, setTo] = useState(toISODate(monthRange(new Date()).end));
  const [category, setCategory] = useState("all");
  const [type, setType] = useState("all");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Tx | null>(null);
  const [deleting, setDeleting] = useState<Tx | null>(null);

  const range = useMemo(() => {
    if (period === "all") return null;
    if (period === "custom") return { start: from, end: to };
    if (period === "week") { const w = weekRange(ref); return { start: toISODate(w.start), end: toISODate(w.end) }; }
    if (period === "year") return { start: `${ref.getFullYear()}-01-01`, end: `${ref.getFullYear()}-12-31` };
    const m = monthRange(ref);
    return { start: toISODate(m.start), end: toISODate(m.end) };
  }, [period, ref, from, to]);

  const filtered = txs.filter((t) => {
    if (range && (t.date < range.start || t.date > range.end)) return false;
    if (type !== "all" && t.type !== type) return false;
    if (category === "none" ? t.category_id : category !== "all" && t.category_id !== category) return false;
    if (q && !`${t.description} ${t.notes ?? ""}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });
  const total = sums(filtered);

  const step = (dir: number) =>
    setRef((d) => (period === "week" ? new Date(d.getTime() + dir * 7 * 864e5) : period === "year" ? addMonths(d, 12 * dir) : addMonths(d, dir)));
  const label =
    period === "month" ? format(ref, "MMMM 'de' yyyy", { locale: ptBR })
    : period === "year" ? String(ref.getFullYear())
    : period === "week" && range ? `${format(parseISO(range.start), "dd/MM")} – ${format(parseISO(range.end), "dd/MM")}`
    : null;

  async function confirmDelete(all: boolean) {
    if (!deleting) return;
    try {
      await del.mutateAsync({ id: deleting.id, groupId: all ? deleting.group_id : null });
      toast.success(all ? "Lançamentos excluídos" : "Lançamento excluído");
    } catch {
      toast.error("Não foi possível excluir");
    }
    setDeleting(null);
  }

  return (
    <div className="space-y-5">
      <Panel>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1.5 lg:col-span-2">
            <Label htmlFor="tx-search">Buscar</Label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input id="tx-search" className="pl-9" placeholder="Descrição ou observação" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Período</Label>
            <Select value={period} onValueChange={(v) => { setPeriod(v as Period); setRef(new Date()); }}>
              <SelectTrigger aria-label="Período"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="week">Semana</SelectItem>
                <SelectItem value="month">Mês</SelectItem>
                <SelectItem value="year">Ano</SelectItem>
                <SelectItem value="custom">Personalizado</SelectItem>
                <SelectItem value="all">Tudo</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Categoria</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger aria-label="Categoria"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                <SelectItem value="none">Sem categoria</SelectItem>
                {cats.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Tipo</Label>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger aria-label="Tipo"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="expense">Despesas</SelectItem>
                <SelectItem value="income">Receitas</SelectItem>
                <SelectItem value="saving">Economias</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {label && (
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" aria-label="Período anterior" onClick={() => step(-1)}><ChevronLeft /></Button>
              <span className="min-w-40 text-center font-semibold capitalize">{label}</span>
              <Button variant="outline" size="icon" aria-label="Próximo período" onClick={() => step(1)}><ChevronRight /></Button>
            </div>
          )}
          {period === "custom" && (
            <div className="flex flex-wrap items-center gap-2">
              <Input type="date" aria-label="De" className="w-40" value={from} onChange={(e) => setFrom(e.target.value)} />
              <span className="text-sm text-muted-foreground">até</span>
              <Input type="date" aria-label="Até" className="w-40" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
          )}
        </div>
      </Panel>

      <div className="grid gap-4 sm:grid-cols-4">
        {[
          ["Receitas", total.income, "text-success"],
          ["Despesas", total.expense, "text-destructive"],
          ["Economias", total.saving, "text-primary"],
          ["Saldo", total.net, total.net < 0 ? "text-destructive" : "text-foreground"],
        ].map(([l, v, c]) => (
          <div key={l as string} className="card-surface p-4">
            <p className="text-sm text-muted-foreground">{l}</p>
            <p className={`text-xl font-extrabold ${c}`}>{brl(v as number)}</p>
          </div>
        ))}
      </div>

      <Panel title={`${filtered.length} lançamento${filtered.length === 1 ? "" : "s"}`}>
        {isLoading ? <p className="text-sm text-muted-foreground">Carregando…</p> : (
          <TxTable txs={filtered} cats={cats} cards={cards} onEdit={setEditing} onDelete={setDeleting} />
        )}
      </Panel>

      <TransactionDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)} edit={editing} />

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir lançamento?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting?.group_id
                ? `"${deleting.description}" faz parte de uma série de ${deleting.installment_total} lançamentos.`
                : `"${deleting?.description}" será removido permanentemente.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            {deleting?.group_id && (
              <Button variant="outline" onClick={() => confirmDelete(true)}>Excluir toda a série</Button>
            )}
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => confirmDelete(false)}>
              {deleting?.group_id ? "Só este" : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
