-- My Digital Wardrobe — Phase 5: Beginner-Friendly Style Discovery & Preference Provenance
-- Preserves all Phase 1–4 tables and columns while adding optional beginner onboarding
-- answers, AI-suggested vs user-confirmed provenance, and 2–3 structured style directions.

alter table public.profiles
  add column if not exists onboarding_answers jsonb not null default '{}'::jsonb,
  add column if not exists preference_provenance jsonb not null default '{}'::jsonb;

create table if not exists public.style_discovery_directions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  batch_id uuid not null,
  title text not null,
  aesthetic text not null default '',
  plain_english_summary text not null default '',
  jargon_explained text not null default '',
  why_it_fits_you text not null default '',
  recommended_colours text[] not null default '{}',
  fit_suggestion text not null default '',
  starter_categories text[] not null default '{}',
  starter_pieces text[] not null default '{}',
  example_outfits jsonb not null default '[]'::jsonb,
  what_to_avoid text[] not null default '{}',
  practical_considerations text[] not null default '{}',
  estimated_budget_note text not null default '',
  example_image_paths text[] not null default '{}',
  status text not null default 'suggested'
    check (status in ('suggested', 'accepted', 'modified', 'combined', 'rejected')),
  user_feedback_note text not null default '',
  modified_colours text[] not null default '{}',
  modified_fit text not null default '',
  combined_from_ids uuid[] not null default '{}',
  source_analysis_id uuid references public.appearance_analyses(id) on delete set null,
  recommendation_id uuid references public.style_recommendations(id) on delete set null,
  model_used text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_style_discovery_directions_user_created
  on public.style_discovery_directions (user_id, created_at desc);

create index if not exists idx_style_discovery_directions_user_batch
  on public.style_discovery_directions (user_id, batch_id);

drop trigger if exists trg_style_discovery_directions_updated_at on public.style_discovery_directions;
create trigger trg_style_discovery_directions_updated_at
  before update on public.style_discovery_directions
  for each row execute function public.handle_updated_at();

alter table public.style_discovery_directions enable row level security;

drop policy if exists "Owner manages style_discovery_directions" on public.style_discovery_directions;
create policy "Owner manages style_discovery_directions"
  on public.style_discovery_directions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
