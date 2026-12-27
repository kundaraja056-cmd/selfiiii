-- My Digital Wardrobe — Phase 3: Photorealistic Virtual Try-On
-- Adds cost-control profile columns and asynchronous tryon_jobs tracking table with strict RLS.

-- 1. EXTEND PROFILES WITH TRY-ON COST & RESOLUTION CONTROLS
alter table public.profiles
  add column if not exists tryon_monthly_budget numeric(12,2) default 2.00,
  add column if not exists tryon_max_resolution text not null default '1024';

-- 2. VIRTUAL TRY-ON JOBS (Provider-independent async lifecycle, cost tracking & saved results)
create table if not exists public.tryon_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  profile_photo_id uuid not null references public.profile_photos(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  garment_source text not null
    check (garment_source in ('discover_product', 'manual_upload', 'screenshot')),
  garment_image_path text,
  garment_external_url text not null default '',
  garment_name text not null default '',
  garment_category text not null default 'auto'
    check (garment_category in ('upper_body', 'lower_body', 'full_body', 'auto')),
  garment_photo_type text not null default 'auto'
    check (garment_photo_type in ('auto', 'flat_lay', 'on_model')),
  provider_id text not null,
  provider_model text not null default '',
  provider_job_id text not null default '',
  provider_status_url text not null default '',
  provider_response_url text not null default '',
  provider_cancel_url text not null default '',
  request_fingerprint text not null default '',
  max_resolution integer not null default 1024,
  estimated_cost_usd numeric(10,4) not null default 0,
  actual_cost_usd numeric(10,4),
  status text not null default 'queued'
    check (status in ('queued', 'processing', 'completed', 'failed', 'cancelled')),
  error_message text not null default '',
  result_image_path text,
  is_saved boolean not null default false,
  user_confirmed boolean not null default true,
  disclaimer_acknowledged boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tryon_jobs_user_created
  on public.tryon_jobs (user_id, created_at desc);

create index if not exists idx_tryon_jobs_user_fingerprint
  on public.tryon_jobs (user_id, request_fingerprint, created_at desc);

drop trigger if exists trg_tryon_jobs_updated_at on public.tryon_jobs;
create trigger trg_tryon_jobs_updated_at
  before update on public.tryon_jobs
  for each row execute function public.handle_updated_at();

-- =============================================================================
-- ROW LEVEL SECURITY (RLS)
-- =============================================================================

alter table public.tryon_jobs enable row level security;

drop policy if exists "Owner manages tryon_jobs" on public.tryon_jobs;
create policy "Owner manages tryon_jobs"
  on public.tryon_jobs for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
