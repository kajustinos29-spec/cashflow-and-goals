import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

type T = Database["public"]["Tables"];
export type Category = T["categories"]["Row"];
export type Card = T["credit_cards"]["Row"];
export type Goal = T["goals"]["Row"];
export type Tx = T["transactions"]["Row"];
export type TxInsert = T["transactions"]["Insert"];

const keys = {
  categories: ["categories"],
  cards: ["cards"],
  goals: ["goals"],
  tx: ["transactions"],
} as const;

async function fetchAllTx(): Promise<Tx[]> {
  const out: Tx[] = [];
  const page = 1000;
  for (let from = 0; ; from += page) {
    const { data, error } = await supabase
      .from("transactions")
      .select("*")
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .range(from, from + page - 1);
    if (error) throw error;
    out.push(...data);
    if (data.length < page) break;
  }
  return out.map((t) => ({ ...t, amount: Number(t.amount) }));
}

export const useTransactions = () => useQuery({ queryKey: keys.tx, queryFn: fetchAllTx });
export const useCategories = () =>
  useQuery({
    queryKey: keys.categories,
    queryFn: async () => {
      const { data, error } = await supabase.from("categories").select("*").order("name");
      if (error) throw error;
      return data.map((c) => ({ ...c, monthly_budget: c.monthly_budget == null ? null : Number(c.monthly_budget) }));
    },
  });
export const useCards = () =>
  useQuery({
    queryKey: keys.cards,
    queryFn: async () => {
      const { data, error } = await supabase.from("credit_cards").select("*").order("created_at");
      if (error) throw error;
      return data.map((c) => ({ ...c, credit_limit: Number(c.credit_limit) }));
    },
  });
export const useGoals = () =>
  useQuery({
    queryKey: keys.goals,
    queryFn: async () => {
      const { data, error } = await supabase.from("goals").select("*").order("created_at");
      if (error) throw error;
      return data.map((g) => ({ ...g, target_amount: Number(g.target_amount), current_amount: Number(g.current_amount) }));
    },
  });

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries();
}

function mut<A>(fn: (a: A) => Promise<unknown>) {
  return function useM() {
    const inv = useInvalidate();
    return useMutation({ mutationFn: fn, onSuccess: inv });
  };
}

const check = ({ error }: { error: unknown }) => {
  if (error) throw error;
};

export const useAddTransactions = mut(async (rows: TxInsert[]) =>
  check(await supabase.from("transactions").insert(rows)),
);
export const useUpdateTransaction = mut(async ({ id, ...v }: Partial<Tx> & { id: string }) =>
  check(await supabase.from("transactions").update(v).eq("id", id)),
);
export const useDeleteTransaction = mut(async ({ id, groupId }: { id: string; groupId?: string | null }) =>
  check(
    groupId
      ? await supabase.from("transactions").delete().eq("group_id", groupId)
      : await supabase.from("transactions").delete().eq("id", id),
  ),
);

export const useSaveCard = mut(async (c: Partial<Card> & { name: string }) =>
  check(c.id ? await supabase.from("credit_cards").update(c).eq("id", c.id) : await supabase.from("credit_cards").insert(c)),
);
export const useDeleteCard = mut(async (id: string) => check(await supabase.from("credit_cards").delete().eq("id", id)));

export const useSaveGoal = mut(async (g: Partial<Goal> & { name: string; target_amount: number }) =>
  check(g.id ? await supabase.from("goals").update(g).eq("id", g.id) : await supabase.from("goals").insert(g)),
);
export const useDeleteGoal = mut(async (id: string) => check(await supabase.from("goals").delete().eq("id", id)));

export const useSaveCategory = mut(async (c: Partial<Category> & { name: string }) =>
  check(c.id ? await supabase.from("categories").update(c).eq("id", c.id) : await supabase.from("categories").insert(c)),
);
export const useDeleteCategory = mut(async (id: string) => check(await supabase.from("categories").delete().eq("id", id)));
