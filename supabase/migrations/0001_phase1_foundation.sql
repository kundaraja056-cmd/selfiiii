-- My Digital Wardrobe — Phase 1 Foundation Schema & Security Policies
-- PostgreSQL + Supabase Auth + Private Storage + Row Level Security (RLS)

create extension if not exists "pgcrypto";

-- 1. PROFILES (1-to-1 with auth.users for single owner)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  owner_email text not null unique,
  name text not null default '',
  height text not null default '',
  weight text,
  chest text,
  waist text,
  shoulders text,
  inseam text,
  collar text,
  preferred_sizes jsonb not null default '{}'::jsonb,
  skin_tone text not null default '',
  preferred_colours text[] not null default '{}',
  shopping_budget_currency text not null default '₹',
  shopping_budget_max_item numeric(12,2),
  shopping_budget_monthly numeric(12,2),
  preferred_brands text[] not null default '{}',
  privacy_settings jsonb not null default '{"share_photos_with_ai":false,"share_wardrobe_with_ai":false}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. PROFILE PHOTOS (private storage references)
create table if not exists public.profile_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  photo_type text not null check (photo_type in ('profile', 'full_body', 'front', 'side', 'other')),
  storage_path text not null unique,
  caption text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_profile_photos_user_created
  on public.profile_photos (user_id, created_at desc);

-- 3. STYLE PREFERENCES (aesthetics & priority)
create table if not exists public.style_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  aesthetic text not null,
  priority integer not null default 1,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create unique index if not exists idx_style_preferences_user_aesthetic
  on public.style_preferences (user_id, aesthetic);

-- 4. PRODUCTS (Discover / Wishlist — strictly separate from owned_clothing)
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  image_path text,
  external_image_url text not null default '',
  product_url text not null default '',
  brand text not null default '',
  category text not null check (
    category in ('T-shirts', 'Shirts', 'Jeans', 'Trousers', 'Shoes', 'Jackets', 'Hoodies', 'Accessories', 'Other')
  ),
  colour text not null default '',
  price numeric(12,2),
  currency text not null default '₹',
  size text not null default '',
  description text not null default '',
  platform text not null default 'Manual',
  source_type text not null default 'manual' check (source_type in ('url', 'photo', 'screenshot', 'manual')),
  is_favourite boolean not null default false,
  is_inspiration boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_products_user_created
  on public.products (user_id, created_at desc);
create index if not exists idx_products_user_category
  on public.products (user_id, category);
create index if not exists idx_products_user_favourite
  on public.products (user_id, is_favourite);

-- 5. OWNED CLOTHING (Closet inventory — separate from wishlist products)
create table if not exists public.owned_clothing (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  image_path text,
  category text not null check (
    category in ('T-shirts', 'Shirts', 'Jeans', 'Trousers', 'Shoes', 'Jackets', 'Hoodies', 'Accessories', 'Other')
  ),
  colour text not null default '',
  brand text not null default '',
  size text not null default '',
  laundry_status text not null default 'Clean' check (laundry_status in ('Clean', 'Dirty', 'Washing')),
  last_worn timestamptz,
  wear_count integer not null default 0,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_owned_clothing_user_created
  on public.owned_clothing (user_id, created_at desc);
create index if not exists idx_owned_clothing_user_laundry
  on public.owned_clothing (user_id, laundry_status);

-- 6. STYLE COLLECTIONS
create table if not exists public.style_collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_style_collections_user_created
  on public.style_collections (user_id, created_at desc);

-- 7. COLLECTION ITEMS (Links collections to either wishlist products or owned items)
create table if not exists public.collection_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  collection_id uuid not null references public.style_collections(id) on delete cascade,
  product_id uuid references public.products(id) on delete cascade,
  owned_clothing_id uuid references public.owned_clothing(id) on delete cascade,
  note text not null default '',
  created_at timestamptz not null default now(),
  constraint chk_collection_item_target check (
    (product_id is not null and owned_clothing_id is null) or
    (product_id is null and owned_clothing_id is not null)
  )
);

create unique index if not exists idx_collection_items_unique_product
  on public.collection_items (collection_id, product_id)
  where product_id is not null;

create unique index if not exists idx_collection_items_unique_owned
  on public.collection_items (collection_id, owned_clothing_id)
  where owned_clothing_id is not null;

create index if not exists idx_collection_items_user_collection
  on public.collection_items (user_id, collection_id);

-- Updated-at trigger helper
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_products_updated_at on public.products;
create trigger trg_products_updated_at
  before update on public.products
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_owned_clothing_updated_at on public.owned_clothing;
create trigger trg_owned_clothing_updated_at
  before update on public.owned_clothing
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_style_collections_updated_at on public.style_collections;
create trigger trg_style_collections_updated_at
  before update on public.style_collections
  for each row execute function public.handle_updated_at();

-- =============================================================================
-- ROW LEVEL SECURITY (RLS)
-- =============================================================================

alter table public.profiles enable row level security;
alter table public.profile_photos enable row level security;
alter table public.style_preferences enable row level security;
alter table public.products enable row level security;
alter table public.owned_clothing enable row level security;
alter table public.style_collections enable row level security;
alter table public.collection_items enable row level security;

-- Profiles policies
drop policy if exists "Owner selects own profile" on public.profiles;
create policy "Owner selects own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Owner inserts own profile" on public.profiles;
create policy "Owner inserts own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Owner updates own profile" on public.profiles;
create policy "Owner updates own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Owner deletes own profile" on public.profiles;
create policy "Owner deletes own profile"
  on public.profiles for delete
  using (auth.uid() = id);

-- Helper macro pattern: strict user_id = auth.uid() across all child tables
drop policy if exists "Owner manages profile_photos" on public.profile_photos;
create policy "Owner manages profile_photos"
  on public.profile_photos for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Owner manages style_preferences" on public.style_preferences;
create policy "Owner manages style_preferences"
  on public.style_preferences for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Owner manages products" on public.products;
create policy "Owner manages products"
  on public.products for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Owner manages owned_clothing" on public.owned_clothing;
create policy "Owner manages owned_clothing"
  on public.owned_clothing for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Owner manages style_collections" on public.style_collections;
create policy "Owner manages style_collections"
  on public.style_collections for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Owner manages collection_items" on public.collection_items;
create policy "Owner manages collection_items"
  on public.collection_items for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- =============================================================================
-- PRIVATE SUPABASE STORAGE BUCKET & OBJECT POLICIES
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'wardrobe-private',
  'wardrobe-private',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/heic', 'image/heif']
)
on conflict (id) do update
set public = false,
    file_size_limit = 10485760,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/heic', 'image/heif'];

drop policy if exists "Owner reads own private wardrobe media" on storage.objects;
create policy "Owner reads own private wardrobe media"
  on storage.objects for select
  using (
    bucket_id = 'wardrobe-private'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Owner uploads own private wardrobe media" on storage.objects;
create policy "Owner uploads own private wardrobe media"
  on storage.objects for insert
  with check (
    bucket_id = 'wardrobe-private'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Owner updates own private wardrobe media" on storage.objects;
create policy "Owner updates own private wardrobe media"
  on storage.objects for update
  using (
    bucket_id = 'wardrobe-private'
    and auth.uid()::text = (storage.foldername(name))[1]
  )
  with check (
    bucket_id = 'wardrobe-private'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Owner deletes own private wardrobe media" on storage.objects;
create policy "Owner deletes own private wardrobe media"
  on storage.objects for delete
  using (
    bucket_id = 'wardrobe-private'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
