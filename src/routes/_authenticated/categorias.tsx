import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Pencil, Plus, Tags, Trash2 } from "lucide-react";
import {
  useCategories,
  useDeleteCategory,
  useSaveCategory,
  useTransactions,
  type Category,
} from "@/lib/data";
import { brl, monthRange } from "@/lib/finance";
import { byCategory, inRange } from "@/lib/aggregate";
import { Empty, Panel, Progress } from "@/components/app/widgets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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

export const Route = createFileRoute("/_authenticated/categorias")({
  head: () => ({
    meta: [
      { title: "Categorias — Verdin" },
      { name: "description", content: "Gerencie categorias e orçamentos mensais." },
      { property: "og:title", content: "Categorias — Verdin" },
      { property: "og:description", content: "Gerencie categorias e orçamentos mensais." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CategoriesPage,
});

const PRESET_COLORS = [
  "#1f4d3a",
  "#3d7a5c",
  "#5a9e6f",
  "#7fbf4d",
  "#9fd36b",
  "#b6e388",
  "#2d6b4f",
  "#8aa89a",
];

const catSchema = z.object({
  name: z.string().trim().min(1, "Informe o nome da categoria").max(50),
  type: z.enum(["expense", "income"]),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Cor inválida"),
  monthly_budget: z.number().positive("Orçamento deve ser maior que zero").nullable(),
});

function CategoriesPage() {
  const { data: cats = [], isLoading } = useCategories();
  const { data: txs = [] } = useTransactions();
  const delCat = useDeleteCategory();

  const [tab, setTab] = useState<"expense" | "income">("expense");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);

  const monthTxs = useMemo(() => {
    const m = monthRange(new Date());
    return txs.filter((t) => inRange(t, m.start, m.end));
  }, [txs]);

  const monthByCat = useMemo(() => byCategory(monthTxs, cats, tab), [monthTxs, cats, tab]);
  const visibleCats = useMemo(() => cats.filter((c) => c.type === tab), [cats, tab]);

  async function confirmDelete() {
    if (!deleting) return;
    try {
      await delCat.mutateAsync(deleting.id);
      toast.success("Categoria excluída");
    } catch {
      toast.error("Não foi possível excluir a categoria");
    }
    setDeleting(null);
  }

  return (
    <div className="space-y-5">
      <Panel
        title="Categorias e orçamentos"
        action={
          <div className="flex flex-wrap items-center gap-3">
            <Tabs value={tab} onValueChange={(v) => setTab(v as "expense" | "income")}>
              <TabsList>
                <TabsTrigger value="expense">Despesas</TabsTrigger>
                <TabsTrigger value="income">Receitas</TabsTrigger>
              </TabsList>
            </Tabs>
            <Button
              size="sm"
              className="rounded-full"
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              <Plus className="size-4" /> Nova categoria
            </Button>
          </div>
        }
      >
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando categorias…</p>
        ) : visibleCats.length === 0 ? (
          <Empty>Nenhuma categoria cadastrada neste tipo.</Empty>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleCats.map((c) => {
              const monthTotal = monthByCat.find((x) => x.id === c.id)?.value ?? 0;
              const budget = c.monthly_budget;
              const pct = budget ? (monthTotal / budget) * 100 : 0;
              const over = budget !== null && monthTotal > budget;

              return (
                <div key={c.id} className="flex flex-col justify-between rounded-2xl border bg-card p-5">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="size-4 shrink-0 rounded-full"
                          style={{ backgroundColor: c.color }}
                        />
                        <h3 className="font-bold">{c.name}</h3>
                      </div>
                      <Badge variant="secondary" className="rounded-full">
                        {c.type === "expense" ? "Despesa" : "Receita"}
                      </Badge>
                    </div>

                    <p className="mt-4 text-xl font-extrabold">{brl(monthTotal)}</p>
                    <p className="text-xs text-muted-foreground">Total no mês atual</p>

                    {budget !== null && (
                      <div className="mt-4 space-y-1.5">
                        <Progress value={pct} />
                        <div className="flex justify-between text-xs">
                          <span className={over ? "font-semibold text-destructive" : "text-muted-foreground"}>
                            Orçamento: {brl(budget)}
                          </span>
                          <span className={over ? "font-bold text-destructive" : "font-semibold"}>
                            {pct.toFixed(0)}%
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Editar categoria"
                      onClick={() => {
                        setEditing(c);
                        setDialogOpen(true);
                      }}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Excluir categoria"
                      onClick={() => setDeleting(c)}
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

      <CategoryDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        edit={editing}
        defaultType={tab}
      />

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir categoria?</AlertDialogTitle>
            <AlertDialogDescription>
              "{deleting?.name}" será removida. Os lançamentos existentes ficarão sem categoria.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={confirmDelete}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function CategoryDialog({
  open,
  onOpenChange,
  edit,
  defaultType,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  edit: Category | null;
  defaultType: "expense" | "income";
}) {
  const saveCat = useSaveCategory();
  const [name, setName] = useState("");
  const [type, setType] = useState<"expense" | "income">(defaultType);
  const [color, setColor] = useState(PRESET_COLORS[0] ?? "#1f4d3a");
  const [budget, setBudget] = useState("");

  useEffect(() => {
    if (!open) return;
    setName(edit?.name ?? "");
    setType((edit?.type as "expense" | "income") ?? defaultType);
    setColor(edit?.color ?? PRESET_COLORS[0] ?? "#1f4d3a");
    setBudget(edit?.monthly_budget != null ? String(edit.monthly_budget) : "");
  }, [open, edit, defaultType]);

  async function submit() {
    const budgetNum = budget.trim() === "" ? null : Number(budget.replace(",", "."));
    if (budgetNum !== null && (!Number.isFinite(budgetNum) || budgetNum <= 0)) {
      toast.error("Orçamento deve ser maior que zero");
      return;
    }
    const parsed = catSchema.safeParse({ name, type, color, monthly_budget: budgetNum });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Dados inválidos");
      return;
    }
    const payload = {
      name: parsed.data.name,
      type: parsed.data.type,
      color: parsed.data.color,
      monthly_budget: parsed.data.type === "expense" ? parsed.data.monthly_budget : null,
    };
    try {
      await saveCat.mutateAsync(edit ? { id: edit.id, ...payload } : payload);
      toast.success(edit ? "Categoria atualizada" : "Categoria criada");
      onOpenChange(false);
    } catch {
      toast.error("Não foi possível salvar a categoria");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Tags className="size-4 text-primary" />
            {edit ? "Editar categoria" : "Nova categoria"}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="cat-name">Nome</Label>
            <Input
              id="cat-name"
              placeholder="Ex.: Alimentação"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Tipo</Label>
              <Select value={type} onValueChange={(v) => setType(v as "expense" | "income")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="expense">Despesa</SelectItem>
                  <SelectItem value="income">Receita</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {type === "expense" && (
              <div className="space-y-1.5">
                <Label htmlFor="cat-budget">Orçamento mensal (R$)</Label>
                <Input
                  id="cat-budget"
                  inputMode="decimal"
                  placeholder="Opcional"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                />
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label>Cor</Label>
            <div className="flex flex-wrap items-center gap-2">
              {PRESET_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Cor ${hex}`}
                  onClick={() => setColor(hex)}
                  className={`size-7 rounded-full transition-transform ${
                    color === hex ? "scale-110 ring-2 ring-ring ring-offset-2" : ""
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
              <Input
                type="color"
                aria-label="Escolher cor personalizada"
                className="h-8 w-12 cursor-pointer p-1"
                value={color}
                onChange={(e) => setColor(e.target.value)}
              />
            </div>
          </div>

          <Button className="h-11" onClick={submit} disabled={saveCat.isPending}>
            {edit ? "Salvar alterações" : "Criar categoria"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
