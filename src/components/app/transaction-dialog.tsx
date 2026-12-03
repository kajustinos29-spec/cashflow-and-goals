import { useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { brl, buildSchedule, toISODate, type TxType } from "@/lib/finance";
import { useAddTransactions, useCards, useCategories, useGoals, useUpdateTransaction, type Tx } from "@/lib/data";

export const METHODS: Record<string, string> = {
  pix: "Pix",
  debito: "Débito",
  credito: "Cartão de crédito",
  dinheiro: "Dinheiro",
  boleto: "Boleto",
  transferencia: "Transferência",
};

const schema = z.object({
  description: z.string().trim().min(1, "Informe uma descrição").max(120),
  amount: z.number().positive("Valor deve ser maior que zero").max(1e10),
  date: z.string().min(10),
  count: z.number().int().min(1).max(120),
});

export function TransactionDialog({
  open,
  onOpenChange,
  edit,
  defaults,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  edit?: Tx | null;
  defaults?: Partial<{ type: TxType; goal_id: string; card_id: string }>;
}) {
  const { data: cats = [] } = useCategories();
  const { data: cards = [] } = useCards();
  const { data: goals = [] } = useGoals();
  const add = useAddTransactions();
  const upd = useUpdateTransaction();

  const [type, setType] = useState<TxType>("expense");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(toISODate(new Date()));
  const [categoryId, setCategoryId] = useState<string>("");
  const [method, setMethod] = useState("pix");
  const [cardId, setCardId] = useState("");
  const [goalId, setGoalId] = useState("");
  const [count, setCount] = useState("1");
  const [repeat, setRepeat] = useState(false);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open) return;
    setType((edit?.type as TxType) ?? defaults?.type ?? "expense");
    setDescription(edit?.description ?? "");
    setAmount(edit ? String(edit.amount) : "");
    setDate(edit?.date ?? toISODate(new Date()));
    setCategoryId(edit?.category_id ?? "");
    setMethod(edit?.payment_method ?? (defaults?.card_id ? "credito" : "pix"));
    setCardId(edit?.card_id ?? defaults?.card_id ?? "");
    setGoalId(edit?.goal_id ?? defaults?.goal_id ?? "");
    setCount("1");
    setRepeat(false);
    setNotes(edit?.notes ?? "");
  }, [open, edit, defaults?.type, defaults?.goal_id, defaults?.card_id]);

  const isCredit = type === "expense" && method === "credito";
  const catOptions = cats.filter((c) => c.type === (type === "income" ? "income" : "expense"));
  const n = Number(count) || 1;
  const value = Number(amount.replace(",", ".")) || 0;

  async function save() {
    const parsed = schema.safeParse({ description, amount: value, date, count: isCredit || repeat ? n : 1 });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Dados inválidos"); return; }
    if (isCredit && !cardId) { toast.error("Escolha o cartão"); return; }
    if (type === "saving" && !goalId) { toast.error("Escolha a meta"); return; }
    const base = {
      type,
      description: parsed.data.description,
      category_id: type === "saving" ? null : categoryId || null,
      payment_method: type === "expense" ? method : type === "saving" ? "transferencia" : method === "credito" ? "pix" : method,
      card_id: isCredit ? cardId : null,
      goal_id: type === "saving" ? goalId : null,
      notes: notes.trim() || null,
    };
    try {
      if (edit) {
        await upd.mutateAsync({ id: edit.id, ...base, amount: value, date });
        toast.success("Movimentação atualizada");
      } else {
        const total = isCredit || repeat ? n : 1;
        const sched = buildSchedule(date, value, total, isCredit ? "installments" : "repeat");
        const groupId = total > 1 ? crypto.randomUUID() : null;
        await add.mutateAsync(
          sched.map((s) => ({
            ...base,
            amount: s.amount,
            date: s.date,
            group_id: groupId,
            installment_number: total > 1 ? s.number : null,
            installment_total: total > 1 ? total : null,
          })),
        );
        toast.success(total > 1 ? `${total} lançamentos criados` : "Movimentação lançada");
      }
      onOpenChange(false);
    } catch {
      toast.error("Não foi possível salvar");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{edit ? "Editar movimentação" : "Nova movimentação"}</DialogTitle>
        </DialogHeader>
        <Tabs value={type} onValueChange={(v) => setType(v as TxType)}>
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="expense">Despesa</TabsTrigger>
            <TabsTrigger value="income">Receita</TabsTrigger>
            <TabsTrigger value="saving">Guardar</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 space-y-1.5">
              <Label htmlFor="tx-desc">Descrição</Label>
              <Input id="tx-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ex.: Mercado" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tx-amount">{isCredit && n > 1 ? "Valor total" : "Valor"}</Label>
              <Input id="tx-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tx-date">Data</Label>
              <Input id="tx-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          </div>

          {type === "saving" ? (
            <div className="space-y-1.5">
              <Label>Meta</Label>
              <Select value={goalId} onValueChange={setGoalId}>
                <SelectTrigger><SelectValue placeholder={goals.length ? "Escolha a meta" : "Crie uma meta primeiro"} /></SelectTrigger>
                <SelectContent>{goals.map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Categoria</Label>
                <Select value={categoryId} onValueChange={setCategoryId}>
                  <SelectTrigger><SelectValue placeholder="Escolha" /></SelectTrigger>
                  <SelectContent>{catOptions.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>{type === "income" ? "Recebido via" : "Pagamento"}</Label>
                <Select value={method} onValueChange={setMethod}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(METHODS)
                      .filter(([k]) => type === "expense" || k !== "credito")
                      .map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {isCredit && (
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-muted p-3">
              <div className="space-y-1.5">
                <Label>Cartão</Label>
                <Select value={cardId} onValueChange={setCardId}>
                  <SelectTrigger className="bg-card"><SelectValue placeholder={cards.length ? "Escolha" : "Cadastre um cartão"} /></SelectTrigger>
                  <SelectContent>{cards.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              {!edit && (
                <div className="space-y-1.5">
                  <Label htmlFor="tx-inst">Parcelas</Label>
                  <Input id="tx-inst" type="number" min={1} max={48} className="bg-card" value={count} onChange={(e) => setCount(e.target.value)} />
                </div>
              )}
              {!edit && n > 1 && value > 0 && (
                <p className="col-span-2 text-sm text-muted-foreground">{n}x de {brl(value / n)} — lançadas automaticamente mês a mês.</p>
              )}
            </div>
          )}

          {!edit && !isCredit && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl bg-muted p-3">
              <Switch id="tx-repeat" checked={repeat} onCheckedChange={setRepeat} />
              <Label htmlFor="tx-repeat">Repetir todo mês</Label>
              {repeat && (
                <div className="flex items-center gap-2">
                  <Input type="number" min={2} max={120} aria-label="Quantidade de meses" className="w-20 bg-card" value={count} onChange={(e) => setCount(e.target.value)} />
                  <span className="text-sm text-muted-foreground">meses</span>
                </div>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="tx-notes">Observação</Label>
            <Textarea id="tx-notes" rows={2} value={notes} maxLength={300} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <Button onClick={save} disabled={add.isPending || upd.isPending} className="h-11">
            {edit ? "Salvar alterações" : "Lançar"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
