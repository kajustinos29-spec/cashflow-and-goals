import { Link, Outlet, useNavigate, useRouteContext, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  ArrowLeftRight, BarChart3, Calculator, CreditCard, LayoutGrid, LogOut, Menu, PiggyBank, Plus, Tags,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Logo } from "./logo";
import { TransactionDialog } from "./transaction-dialog";

const nav = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutGrid },
  { to: "/transacoes", label: "Movimentações", icon: ArrowLeftRight },
  { to: "/relatorios", label: "Relatórios", icon: BarChart3 },
  { to: "/cartoes", label: "Cartões", icon: CreditCard },
  { to: "/metas", label: "Metas e economias", icon: PiggyBank },
  { to: "/calculadora", label: "Calculadora", icon: Calculator },
  { to: "/categorias", label: "Categorias", icon: Tags },
] as const;

const titles: Record<string, string> = Object.fromEntries(nav.map((n) => [n.to, n.label]));

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav className="space-y-1">
      {nav.map((n) => {
        const active = path === n.to;
        return (
          <Link
            key={n.to}
            to={n.to}
            onClick={onNavigate}
            className={`flex items-center gap-3 rounded-full px-4 py-2.5 text-sm font-medium transition-colors ${
              active ? "bg-accent text-accent-foreground" : "text-sidebar-foreground/80 hover:bg-card"
            }`}
          >
            <n.icon className="size-4" />
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function AppShell() {
  const { user } = useRouteContext({ from: "/_authenticated" });
  const path = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);
  const [txOpen, setTxOpen] = useState(false);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const name = (user.user_metadata?.["full_name"] as string | undefined) || user.email?.split("@")[0] || "Você";

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const side = (
    <div className="flex h-full flex-col gap-8 p-5">
      <Logo />
      <NavList onNavigate={() => setOpen(false)} />
      <div className="mt-auto rounded-2xl bg-primary p-4 text-primary-foreground">
        <p className="text-sm text-primary-foreground/80">Lance uma movimentação e tudo se atualiza na hora.</p>
        <Button size="sm" className="mt-3 bg-accent text-accent-foreground hover:bg-accent/90" onClick={() => setTxOpen(true)}>
          <Plus /> Lançar
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 bg-sidebar lg:block">{side}</aside>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-64 bg-sidebar p-0">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          {side}
        </SheetContent>
      </Sheet>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 px-4 py-4 sm:px-8">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(true)} aria-label="Abrir menu">
            <Menu />
          </Button>
          <h1 className="truncate text-xl font-bold sm:text-2xl">{titles[path] ?? "Verdin"}</h1>
          <div className="ml-auto flex items-center gap-2">
            <Button onClick={() => setTxOpen(true)} className="rounded-full">
              <Plus /> <span className="hidden sm:inline">Nova movimentação</span>
            </Button>
            <div className="hidden items-center gap-2 pl-2 sm:flex">
              <span className="text-sm font-semibold">{name}</span>
              <div className="grid size-9 place-items-center rounded-full bg-accent font-bold text-accent-foreground">
                {name.charAt(0).toUpperCase()}
              </div>
            </div>
            <Button variant="ghost" size="icon" onClick={signOut} aria-label="Sair">
              <LogOut />
            </Button>
          </div>
        </header>
        <main className="flex-1 px-4 pb-10 sm:px-8">
          <Outlet />
        </main>
      </div>
      <TransactionDialog open={txOpen} onOpenChange={setTxOpen} />
    </div>
  );
}
