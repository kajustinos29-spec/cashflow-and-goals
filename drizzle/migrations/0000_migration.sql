
CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  type text NOT NULL DEFAULT 'expense' CHECK (type IN ('income','expense')),
  color text NOT NULL DEFAULT '#1f4d3a',
  monthly_budget numeric(14,2),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX categories_user_idx ON public.categories (user_id);

CREATE TABLE public.credit_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  brand text NOT NULL DEFAULT 'Visa',
  last4 text,
  credit_limit numeric(14,2) NOT NULL DEFAULT 0,
  closing_day int NOT NULL DEFAULT 1 CHECK (closing_day BETWEEN 1 AND 31),
  due_day int NOT NULL DEFAULT 10 CHECK (due_day BETWEEN 1 AND 31),
  dark boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX credit_cards_user_idx ON public.credit_cards (user_id);

CREATE TABLE public.goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  target_amount numeric(14,2) NOT NULL CHECK (target_amount > 0),
  current_amount numeric(14,2) NOT NULL DEFAULT 0,
  deadline date,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX goals_user_idx ON public.goals (user_id);

CREATE TABLE public.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  type text NOT NULL CHECK (type IN ('income','expense','saving')),
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  description text NOT NULL,
  date date NOT NULL DEFAULT current_date,
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  card_id uuid REFERENCES public.credit_cards(id) ON DELETE CASCADE,
  goal_id uuid REFERENCES public.goals(id) ON DELETE CASCADE,
  payment_method text NOT NULL DEFAULT 'pix',
  group_id uuid,
  installment_number int,
  installment_total int,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX transactions_user_date_idx ON public.transactions (user_id, date desc);
CREATE INDEX transactions_category_idx ON public.transactions (category_id);
CREATE INDEX transactions_card_idx ON public.transactions (card_id);
CREATE INDEX transactions_goal_idx ON public.transactions (goal_id);
CREATE INDEX transactions_group_idx ON public.transactions (group_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.categories, public.credit_cards, public.goals, public.transactions TO authenticated;
GRANT ALL ON public.categories, public.credit_cards, public.goals, public.transactions TO service_role;

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own categories" ON public.categories FOR ALL TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "own cards" ON public.credit_cards FOR ALL TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "own goals" ON public.goals FOR ALL TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "own transactions" ON public.transactions FOR ALL TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));

-- Keep goal balance in sync with saving transactions
CREATE OR REPLACE FUNCTION public.sync_goal_amount() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE gid uuid;
BEGIN
  FOR gid IN SELECT unnest(ARRAY[CASE WHEN TG_OP <> 'INSERT' THEN OLD.goal_id END, CASE WHEN TG_OP <> 'DELETE' THEN NEW.goal_id END]) LOOP
    IF gid IS NOT NULL THEN
      UPDATE public.goals SET current_amount = COALESCE((
        SELECT sum(CASE WHEN type = 'saving' THEN amount WHEN type = 'income' THEN -amount ELSE 0 END)
        FROM public.transactions WHERE goal_id = gid), 0)
      WHERE id = gid;
    END IF;
  END LOOP;
  RETURN NULL;
END $$;
REVOKE EXECUTE ON FUNCTION public.sync_goal_amount() FROM public, anon, authenticated;
CREATE TRIGGER transactions_sync_goal AFTER INSERT OR UPDATE OR DELETE ON public.transactions
FOR EACH ROW EXECUTE FUNCTION public.sync_goal_amount();

-- Default categories for each new user
CREATE OR REPLACE FUNCTION public.create_default_categories() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.categories (user_id, name, type, color) VALUES
    (NEW.id, 'Moradia', 'expense', '#1f4d3a'),
    (NEW.id, 'Alimentação', 'expense', '#7fbf4d'),
    (NEW.id, 'Transporte', 'expense', '#3d7a5c'),
    (NEW.id, 'Lazer', 'expense', '#b6e388'),
    (NEW.id, 'Saúde', 'expense', '#5a9e6f'),
    (NEW.id, 'Educação', 'expense', '#2d6b4f'),
    (NEW.id, 'Compras', 'expense', '#9fd36b'),
    (NEW.id, 'Assinaturas', 'expense', '#8aa89a'),
    (NEW.id, 'Outros', 'expense', '#c8d6cd'),
    (NEW.id, 'Salário', 'income', '#1f4d3a'),
    (NEW.id, 'Freelance', 'income', '#7fbf4d'),
    (NEW.id, 'Investimentos', 'income', '#3d7a5c'),
    (NEW.id, 'Outras receitas', 'income', '#b6e388');
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.create_default_categories() FROM public, anon, authenticated;
CREATE TRIGGER on_auth_user_created_categories AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.create_default_categories();
