-- My Digital Wardrobe — Phase 4: Personal AI Shopping Agent
-- Adds product evaluations (BUY/CONSIDER/SKIP + outfit combos), purchase priority,
-- multi-product comparisons, fashion inspiration links, and weekly fashion digests with RLS.

-- 1. EXTEND PRODUCTS WITH PURCHASE PRIORITY & PLANNING FLAG
alter table public.products
  add column if not exists purchase_priority text not null default 'medium'
    check (purchase_priority in ('high', 'medium', 'low')),
  add column if not exists planned_for_month boolean not null default false;

-- 2. PRODUCT EVALUATIONS (AI verdicts + 7-dimension analysis + outfit combinations)
create table if not exists public.product_evaluations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  verdict text not null check (verdict in ('BUY', 'CONSIDER', 'SKIP')),
  purchase_priority text not null default 'medium'
    check (purchase_priority in ('high', 'medium', 'low')),
  colour_compatibility text not null default '',
  style_compatibility text not null default '',
  preference_suitability text not null default '',
  wardrobe_compatibility text not null default '',
  budget_suitability text not null default '',
  versatility text not null default '',
  verdict_reasoning text not null default '',
  limitations text not null default '',
  outfit_combinations jsonb not null default '[]'::jsonb,
  model_used text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, product_id)
);

create index if not exists idx_product_evaluations_user_updated
  on public.product_evaluations (user_id, updated_at desc);

-- 3. PRODUCT COMPARISONS (Compare 2+ saved products across 6 dimensions)
create table if not exists public.product_comparisons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  product_ids uuid[] not null default '{}',
  recommended_product_id uuid references public.products(id) on delete set null,
  recommendation_summary text not null default '',
  reasoning text not null default '',
  price_comparison text not null default '',
  colour_comparison text not null default '',
  style_comparison text not null default '',
  versatility_comparison text not null default '',
  wardrobe_compatibility_comparison text not null default '',
  preferences_comparison text not null default '',
  item_notes jsonb not null default '[]'::jsonb,
  limitations text not null default '',
  model_used text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_product_comparisons_user_created
  on public.product_comparisons (user_id, created_at desc);

-- 4. FASHION INSPIRATIONS (Saved inspiration photos manually linked to styles/products)
create table if not exists public.fashion_inspirations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  image_path text,
  external_image_url text not null default '',
  source_url text not null default '',
  linked_styles text[] not null default '{}',
  linked_product_ids uuid[] not null default '{}',
  linked_owned_ids uuid[] not null default '{}',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_fashion_inspirations_user_created
  on public.fashion_inspirations (user_id, created_at desc);

-- 5. WEEKLY FASHION DIGESTS (Grounded weekly outfits, ideas, products, combos & gaps)
create table if not exists public.weekly_digests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  week_label text not null default '',
  summary text not null default '',
  recommended_outfits jsonb not null default '[]'::jsonb,
  new_fashion_ideas text[] not null default '{}',
  products_worth_considering jsonb not null default '[]'::jsonb,
  existing_wardrobe_combinations jsonb not null default '[]'::jsonb,
  potential_wardrobe_gaps text[] not null default '{}',
  limitations text not null default '',
  model_used text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_weekly_digests_user_created
  on public.weekly_digests (user_id, created_at desc);

drop trigger if exists trg_product_evaluations_updated_at on public.product_evaluations;
create trigger trg_product_evaluations_updated_at
  before update on public.product_evaluations
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_fashion_inspirations_updated_at on public.fashion_inspirations;
create trigger trg_fashion_inspirations_updated_at
  before update on public.fashion_inspirations
  for each row execute function public.handle_updated_at();

-- =============================================================================
-- ROW LEVEL SECURITY (RLS)
-- =============================================================================

alter table public.product_evaluations enable row level security;
alter table public.product_comparisons enable row level security;
alter table public.fashion_inspirations enable row level security;
alter table public.weekly_digests enable row level security;

drop policy if exists "Owner manages product_evaluations" on public.product_evaluations;
create policy "Owner manages product_evaluations"
  on public.product_evaluations for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Owner manages product_comparisons" on public.product_comparisons;
create policy "Owner manages product_comparisons"
  on public.product_comparisons for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Owner manages fashion_inspirations" on public.fashion_inspirations;
create policy "Owner manages fashion_inspirations"
  on public.fashion_inspirations for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Owner manages weekly_digests" on public.weekly_digests;
create policy "Owner manages weekly_digests"
  on public.weekly_digests for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
