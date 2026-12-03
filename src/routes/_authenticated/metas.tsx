import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { differenceInCalendarMonths, parseISO } from "date-fns";
import { Calendar, Pencil, PiggyBank, Plus, Target, Trash2, TrendingUp } from "lucide-react";
import {
  useCards,
  useCategories,
  useDeleteGoal,
  useDeleteTransaction,
  useGoals,
  useSaveGoal,
  useTransactions,
  type Goal,
  type Tx,
} from "@/lib/data";
import { brl, fmtDate, monthRange, monthlyNeeded } from "@/lib/finance";
import { inRange, sums } from "@/lib/aggregate";
import { Empty, Panel, Progress, Stat, TxTable } from "@/components/app/widgets";
import { TransactionDialog } from "@/components/app/transaction-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

export const Route = createFileRoute("/_authenticated/metas")({
  head: () => ({
    meta: [
      { title: "Metas e economias — Verdin" },
      { name: "description", content: "Acompanhe suas metas financeiras e reservas." },
      { property: "og:title", content: "Metas e economias — Verdin" },
      { property: "og:description", content: "Acompanhe suas metas financeiras e reservas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: GoalsPage,
});

const goalSchema = z.object({
  name: z.string().trim().min(1, "Informe o nome da meta").max(80),
  target_amount: z.number().positive("O valor da meta deve ser maior que zero").max(1e10),
  deadline: z.string(),
});

function GoalsPage() {
  const { data: goals = [], isLoading } = useGoals();
  const { data: txs = [] } = useTransactions();
  const { data: cats = [] } = useCategories();
  const { data: cards = [] } = useCards();
  const delGoal = useDeleteGoal();
  const delTx = useDeleteTransaction();

  const [goalDialogOpen, setGoalDialogOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [deletingGoal, setDeletingGoal] = useState<Goal | null>(null);
  const [savingGoalId, setSavingGoalId] = useState<string | null>(null);
  const [editingTx, setEditingTx] = useState<Tx | null>(null);
  const [deletingTx, setDeletingTx] = useState<Tx | null>(null);

  const now = new Date();
  const m = monthRange(now);
  const savedTotal = goals.reduce((a, g) => a + g.current_amount, 0);
  const targetTotal = goals.reduce((a, g) => a + g.target_amount, 0);
  const savedMonth = sums(txs.filter((t) => inRange(t, m.start, m.end))).saving;
  const overallPct = targetTotal > 0 ? Math.min(100, (savedTotal / targetTotal) * 100) : 0;

  const savingTxs = useMemo(() => txs.filter((t) => t.type === "saving"), [txs]);

  async function confirmDeleteGoal() {
    if (!deletingGoal) return;
    try {
      await delGoal.mutateAsync(deletingGoal.id);
      toast.success("Meta excluída");
    } catch {
      toast.error("Não foi possível excluir a meta");
    }
    setDeletingGoal(null);
  }

  async function confirmDeleteTx(all: boolean) {
    if (!deletingTx) return;
    try {
      await delTx.mutateAsync({ id: deletingTx.id, groupId: all ? deletingTx.group_id : null });
      toast.success(all ? "Lançamentos excluídos" : "Lançamento excluído");
    } catch {
      toast.error("Não foi possível excluir");
    }
    setDeletingTx(null);
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total economizado" value={savedTotal} icon={<PiggyBank />} />
        <Stat label="Objetivo total" value={targetTotal} icon={<Target />} />
        <Stat label="Economizado no mês" value={savedMonth} icon={<TrendingUp />} />
        <div className="card-surface p-5">
          <div className="grid size-10 place-items-center rounded-xl bg-secondary text-primary">
            <Calendar />
          </div>
          <p className="mt-4 text-2xl font-extrabold tracking-tight">{overallPct.toFixed(0)}%</p>
          <p className="text-sm text-muted-foreground">Progresso geral</p>
        </div>
      </div>

      <Panel
        title="Suas metas"
        action={
          <Button
            size="sm"
            className="rounded-full"
            onClick={() => {
              setEditingGoal(null);
              setGoalDialogOpen(true);
            }}
          >
            <Plus className="size-4" /> Nova meta
          </Button>
        }
      >
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando metas…</p>
        ) : goals.length === 0 ? (
          <Empty>Nenhuma meta criada ainda. Crie sua primeira meta para acompanhar suas economias.</Empty>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {goals.map((g) => {
              const pct = g.target_amount > 0 ? (g.current_amount / g.target_amount) * 100 : 0;
              const remaining = Math.max(0, g.target_amount - g.current_amount);
              const monthsLeft = g.deadline
                ? Math.max(1, differenceInCalendarMonths(parseISO(g.deadline), now))
                : null;
              const perMonth =
                monthsLeft !== null ? monthlyNeeded(g.target_amount, g.current_amount, monthsLeft) : null;
              const done = g.current_amount >= g.target_amount;

              return (
                <div key={g.id} className="flex flex-col justify-between rounded-2xl border bg-card p-5">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-bold">{g.name}</h3>
                        <p className="text-xs text-muted-foreground">
                          {g.deadline ? `Prazo: ${fmtDate(g.deadline)}` : "Sem prazo definido"}
                        </p>
                      </div>
                      <Badge variant={done ? "default" : "secondary"} className="rounded-full">
                        {done ? "Concluída" : `${pct.toFixed(0)}%`}
                      </Badge>
                    </div>

                    <div className="mt-4">
                      <Progress value={pct} />
                      <div className="mt-2 flex items-baseline justify-between text-xs">
                        <span className="font-bold text-foreground">{brl(g.current_amount)}</span>
                        <span className="text-muted-foreground">de {brl(g.target_amount)}</span>
                      </div>
                    </div>

                    <div className="mt-3 rounded-xl bg-muted p-3 text-xs text-muted-foreground">
                      {done ? (
                        <span className="font-semibold text-primary">Meta atingida!</span>
                      ) : (
                        <>
                          Faltam <strong className="text-foreground">{brl(remaining)}</strong>
                          {perMonth !== null && (
                            <>
                              {" "}
                              · Sugestão: <strong className="text-foreground">{brl(perMonth)}/mês</strong>
                            </>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-2">
                    <Button
                      size="sm"
                      className="flex-1 rounded-full"
                      onClick={() => setSavingGoalId(g.id)}
                    >
                      <Plus className="size-4" /> Guardar
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Editar meta"
                      onClick={() => {
                        setEditingGoal(g);
                        setGoalDialogOpen(true);
                      }}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Excluir meta"
                      onClick={() => setDeletingGoal(g)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      <Panel title="Depósitos nas metas">
        <TxTable
          txs={savingTxs}
          cats={cats}
          cards={cards}
          onEdit={setEditingTx}
          onDelete={setDeletingTx}
        />
      </Panel>

      <GoalDialog open={goalDialogOpen} onOpenChange={setGoalDialogOpen} edit={editingGoal} />

      <TransactionDialog
        open={!!savingGoalId || !!editingTx}
        onOpenChange={(o) => {
          if (!o) {
            setSavingGoalId(null);
            setEditingTx(null);
          }
        }}
        edit={editingTx}
        defaults={savingGoalId ? { type: "saving", goal_id: savingGoalId } : { type: "saving" }}
      />

      <AlertDialog open={!!deletingGoal} onOpenChange={(o) => !o && setDeletingGoal(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir meta?</AlertDialogTitle>
            <AlertDialogDescription>
              "{deletingGoal?.name}" e os depósitos vinculados a ela serão removidos permanentemente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={confirmDeleteGoal}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deletingTx} onOpenChange={(o) => !o && setDeletingTx(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir depósito?</AlertDialogTitle>
            <AlertDialogDescription>
              {deletingTx?.group_id
                ? `"${deletingTx.description}" faz parte de uma série de ${deletingTx.installment_total} lançamentos.`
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

function GoalDialog({
  open,
  onOpenChange,
  edit,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  edit: Goal | null;
}) {
  const saveGoal = useSaveGoal();
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [deadline, setDeadline] = useState("");

  useEffect(() => {
    if (!open) return;
    setName(edit?.name ?? "");
    setTarget(edit ? String(edit.target_amount) : "");
    setDeadline(edit?.deadline ?? "");
  }, [open, edit]);

  async function submit() {
    const parsed = goalSchema.safeParse({
      name,
      target_amount: Number(target.replace(",", ".")) || 0,
      deadline,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Verifique os dados da meta");
      return;
    }
    const payload = {
      name: parsed.data.name,
      target_amount: parsed.data.target_amount,
      deadline: parsed.data.deadline || null,
    };
    try {
      await saveGoal.mutateAsync(edit ? { id: edit.id, ...payload } : payload);
      toast.success(edit ? "Meta atualizada" : "Meta criada");
      onOpenChange(false);
    } catch {
      toast.error("Não foi possível salvar a meta");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{edit ? "Editar meta" : "Nova meta"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="goal-name">Nome da meta</Label>
            <Input
              id="goal-name"
              placeholder="Ex.: Reserva de emergência"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="goal-target">Valor objetivo (R$)</Label>
              <Input
                id="goal-target"
                inputMode="decimal"
                placeholder="10000"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="goal-deadline">Prazo (opcional)</Label>
              <Input
                id="goal-deadline"
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
              />
            </div>
          </div>
          <Button className="h-11" onClick={submit} disabled={saveGoal.isPending}>
            {edit ? "Salvar alterações" : "Criar meta"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
