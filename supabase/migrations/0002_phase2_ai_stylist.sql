-- My Digital Wardrobe — Phase 2: Personal AI Fashion Stylist
-- Extends Phase 1 schema with appearance analyses, structured style profile fields,
-- recommendation history, feedback tracking, and persistent stylist conversations.

-- 1. EXTEND PROFILES WITH STRUCTURED STYLE PROFILE FIELDS
alter table public.profiles
  add column if not exists fit_preferences text[] not null default '{}',
  add column if not exists favourite_categories text[] not null default '{}',
  add column if not exists preferred_occasions text[] not null default '{}',
  add column if not exists disliked_styles text[] not null default '{}',
  add column if not exists style_notes text not null default '';

-- 2. APPEARANCE ANALYSES (Gemini multimodal photo observations + owner corrections)
create table if not exists public.appearance_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  source_photo_ids uuid[] not null default '{}',
  model_used text not null default '',
  visible_clothing_preferences text[] not null default '{}',
  general_appearance_observations text[] not null default '{}',
  visible_proportions text[] not null default '{}',
  colours_to_experiment text[] not null default '{}',
  silhouettes_to_explore text[] not null default '{}',
  suitable_aesthetics text[] not null default '{}',
  reasoning text not null default '',
  limitations text not null default '',
  owner_confirmed boolean not null default false,
  owner_corrections text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_appearance_analyses_user_created
  on public.appearance_analyses (user_id, created_at desc);

-- 3. STYLE RECOMMENDATIONS & FEEDBACK LEARNING CONTEXT
create table if not exists public.style_recommendations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  source text not null default 'recommendation_engine'
    check (source in ('appearance_analysis', 'stylist_chat', 'recommendation_engine')),
  recommendation_type text not null default 'outfit'
    check (recommendation_type in ('outfit', 'garment', 'colour', 'silhouette', 'product_eval', 'aesthetic')),
  title text not null,
  category text not null default 'Other',
  occasion text not null default '',
  aesthetic text not null default '',
  suggested_colours text[] not null default '{}',
  reasoning text not null default '',
  pairing_notes text not null default '',
  estimated_budget text not null default '',
  limitations text not null default '',
  confidence_level text not null default 'medium'
    check (confidence_level in ('high', 'medium', 'low')),
  referenced_product_ids uuid[] not null default '{}',
  referenced_owned_ids uuid[] not null default '{}',
  feedback_status text not null default 'none'
    check (feedback_status in ('none', 'liked', 'disliked', 'saved', 'rejected')),
  feedback_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_style_recommendations_user_created
  on public.style_recommendations (user_id, created_at desc);
create index if not exists idx_style_recommendations_user_feedback
  on public.style_recommendations (user_id, feedback_status);

-- 4. STYLIST CHAT MESSAGES (Persistent owner fashion assistant sessions)
create table if not exists public.stylist_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  session_id uuid not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  referenced_product_ids uuid[] not null default '{}',
  referenced_owned_ids uuid[] not null default '{}',
  recommendation_ids uuid[] not null default '{}',
  model_used text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_stylist_messages_user_session_created
  on public.stylist_messages (user_id, session_id, created_at asc);

-- Updated-at triggers
drop trigger if exists trg_appearance_analyses_updated_at on public.appearance_analyses;
create trigger trg_appearance_analyses_updated_at
  before update on public.appearance_analyses
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_style_recommendations_updated_at on public.style_recommendations;
create trigger trg_style_recommendations_updated_at
  before update on public.style_recommendations
  for each row execute function public.handle_updated_at();

-- =============================================================================
-- ROW LEVEL SECURITY (RLS)
-- =============================================================================

alter table public.appearance_analyses enable row level security;
alter table public.style_recommendations enable row level security;
alter table public.stylist_messages enable row level security;

drop policy if exists "Owner manages appearance_analyses" on public.appearance_analyses;
create policy "Owner manages appearance_analyses"
  on public.appearance_analyses for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Owner manages style_recommendations" on public.style_recommendations;
create policy "Owner manages style_recommendations"
  on public.style_recommendations for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Owner manages stylist_messages" on public.stylist_messages;
create policy "Owner manages stylist_messages"
  on public.stylist_messages for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
