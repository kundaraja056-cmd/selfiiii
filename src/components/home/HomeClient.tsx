'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Bookmark,
  Camera,
  CheckCircle2,
  Compass,
  Heart,
  Layers,
  Shirt,
  ShoppingBag,
  Sparkles,
  User,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { getColourSwatch } from '@/lib/constants';
import { sanitizeProductsForCache, writeWardrobeCache } from '@/lib/cache/indexedDb';
import { formatDateIST, formatNumberIN } from '@/lib/utils';
import type {
  AppearanceAnalysisRecord,
  ProductRecord,
  ProfilePhotoRecord,
  ProfileRecord,
  StylePreferenceRecord,
  StyleRecommendationRecord,
} from '@/lib/types';
import type { ActivityEntry } from '@/server/db/supabaseRepo';

interface DashboardData {
  profile: ProfileRecord | null;
  photos: ProfilePhotoRecord[];
  style_preferences: StylePreferenceRecord[];
  recent_products: ProductRecord[];
  favourite_inspiration: ProductRecord[];
  latest_analysis?: AppearanceAnalysisRecord | null;
  saved_recommendations?: StyleRecommendationRecord[];
  owned_summary: {
    total: number;
    clean: number;
    dirty: number;
    washing: number;
  };
  counts: {
    saved_products: number;
    favourites: number;
    collections: number;
    profile_photos: number;
    analyses?: number;
    recommendations?: number;
    tryon_jobs?: number;
    evaluations?: number;
    inspirations?: number;
    weekly_digests?: number;
  };
  recent_activity: ActivityEntry[];
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function HomeClient({
  userId,
  initialData,
}: {
  userId: string;
  initialData: DashboardData;
}) {
  const [data] = useState<DashboardData>(initialData);
  const [greeting, setGreeting] = useState('Welcome back');
  const [roadmapModal, setRoadmapModal] = useState<'tryon' | 'stylist' | null>(null);

  useEffect(() => {
    setGreeting(getTimeGreeting());
    if (data.profile) {
      void writeWardrobeCache(userId, 'profile_summary', data.profile);
    }
    void writeWardrobeCache(
      userId,
      'products_catalog',
      sanitizeProductsForCache(data.recent_products),
    );
  }, [data, userId]);

  const primaryPhoto =
    data.photos.find((p) => p.photo_type === 'profile') ??
    data.photos.find((p) => p.photo_type === 'full_body') ??
    data.photos[0] ??
    null;

  const ownerFirstName = data.profile?.name?.trim() || 'Owner';

  return (
    <div className="space-y-10">
      {/* Editorial Header */}
      <section className="flex flex-col gap-6 border-b border-[#E5E0D8] pb-8 md:flex-row md:items-end md:justify-between">
        <div className="space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-[#8C7E6E]">
            Personal Fashion Dossier
          </p>
          <h1 className="font-editorial text-3xl text-[#1C1C1B] sm:text-4xl">
            {greeting}, {ownerFirstName}
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-[#68645C]">
            Your private menswear identity, saved clothing finds, inspiration boards, and owned
            garment catalog in one quiet editorial space.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Button asChild variant="default" size="sm">
            <Link href="/discover-style">
              <Sparkles className="h-4 w-4" />
              Discover My Style
            </Link>
          </Button>
          <Button asChild variant="dark" size="sm">
            <Link href="/discover">
              <Compass className="h-4 w-4" />
              Discover Garment
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/wardrobe">
              <Shirt className="h-4 w-4" />
              Log Owned Item
            </Link>
          </Button>
        </div>
      </section>

      {/* Hero: Profile Photograph + Personal Style Summary */}
      <section className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <Card className="overflow-hidden border-[#E5E0D8] bg-white">
          <div className="aspect-[3/4] w-full bg-[#EFEAE0]">
            {primaryPhoto?.signed_url ? (
              <img
                src={primaryPhoto.signed_url}
                alt={primaryPhoto.caption || 'Owner profile portrait'}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center p-6 text-center">
                <Camera className="h-8 w-8 text-[#8C7E6E]" strokeWidth={1.5} />
                <p className="mt-3 font-editorial text-lg text-[#1C1C1B]">
                  Add Your Portrait
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#68645C]">
                  Upload front, side, and full-body photos securely to your private profile.
                </p>
                <Button asChild size="sm" variant="outline" className="mt-4">
                  <Link href="/profile">Upload Photos</Link>
                </Button>
              </div>
            )}
          </div>
          <div className="flex items-center justify-between border-t border-[#E5E0D8] px-4 py-3 text-xs text-[#68645C]">
            <span>{data.counts.profile_photos} private photo{data.counts.profile_photos === 1 ? '' : 's'}</span>
            <Link href="/profile" className="font-medium text-[#55614C] hover:underline">
              Manage Profile
            </Link>
          </div>
        </Card>

        <Card className="flex flex-col justify-between border-[#E5E0D8] bg-white p-6 sm:p-8">
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#8C7E6E]">
                  Personal Style Summary
                </p>
                <h2 className="font-editorial mt-1 text-2xl text-[#1C1C1B]">
                  Proportions, Palette & Aesthetic
                </h2>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href="/profile">
                  <User className="h-3.5 w-3.5" />
                  Edit Identity
                </Link>
              </Button>
            </div>

            {/* Aesthetics */}
            <div className="space-y-2">
              <p className="text-xs font-medium uppercase tracking-wider text-[#78746C]">
                Preferred Aesthetics
              </p>
              {data.style_preferences.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {data.style_preferences.map((pref) => (
                    <Badge
                      key={pref.id}
                      variant={pref.notes === 'ai_suggested' ? 'taupe' : 'olive'}
                    >
                      {pref.aesthetic}
                      {pref.notes === 'ai_suggested' ? ' (AI Draft)' : ''}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[#78746C]">
                  No style directions chosen yet — try the guided{' '}
                  <Link href="/profile" className="underline">
                    Discover My Style
                  </Link>{' '}
                  walkthrough.
                </p>
              )}
            </div>

            {/* Colours & Sizing */}
            <div className="grid gap-5 border-t border-[#ECE7DE] pt-5 sm:grid-cols-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-[#78746C]">
                  Colour Palette
                </p>
                {data.profile?.preferred_colours && data.profile.preferred_colours.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {data.profile.preferred_colours.slice(0, 6).map((c) => (
                      <span
                        key={c}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E0D8] bg-[#FAF8F4] px-2.5 py-0.5 text-xs text-[#1C1C1B]"
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-black/15"
                          style={{ backgroundColor: getColourSwatch(c) }}
                        />
                        {c}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1.5 text-xs text-[#78746C]">Not set</p>
                )}
              </div>

              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-[#78746C]">
                  Fit Baseline
                </p>
                <p className="mt-1.5 text-sm text-[#1C1C1B]">
                  {data.profile?.height ? `Height: ${data.profile.height}` : 'Height not recorded'}
                </p>
                <p className="text-xs text-[#68645C]">
                  {[
                    data.profile?.preferred_sizes?.top && `Top ${data.profile.preferred_sizes.top}`,
                    data.profile?.preferred_sizes?.bottom &&
                      `Bottom ${data.profile.preferred_sizes.bottom}`,
                    data.profile?.preferred_sizes?.shoes &&
                      `Shoes ${data.profile.preferred_sizes.shoes}`,
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Add clothing sizes in Profile'}
                </p>
              </div>

              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-[#78746C]">
                  Shopping Target
                </p>
                <p className="mt-1.5 text-sm text-[#1C1C1B]">
                  {data.profile?.shopping_budget_max_item != null
                    ? `Up to ${data.profile.shopping_budget_currency}${formatNumberIN(data.profile.shopping_budget_max_item)} / item`
                    : 'No per-item budget set'}
                </p>
                <p className="text-xs text-[#68645C]">
                  {data.profile?.preferred_brands && data.profile.preferred_brands.length > 0
                    ? data.profile.preferred_brands.slice(0, 3).join(', ')
                    : 'No preferred brands listed'}
                </p>
              </div>
            </div>
          </div>

          {/* Real Database Totals */}
          <div className="mt-6 grid grid-cols-2 gap-3 border-t border-[#ECE7DE] pt-5 sm:grid-cols-4">
            <div className="rounded-xl bg-[#F8F6F1] px-3.5 py-3">
              <p className="text-[11px] uppercase tracking-wider text-[#78746C]">Discover</p>
              <p className="font-editorial mt-0.5 text-2xl text-[#1C1C1B]">
                {data.counts.saved_products}
              </p>
            </div>
            <div className="rounded-xl bg-[#F8F6F1] px-3.5 py-3">
              <p className="text-[11px] uppercase tracking-wider text-[#78746C]">Owned</p>
              <p className="font-editorial mt-0.5 text-2xl text-[#1C1C1B]">
                {data.owned_summary.total}
              </p>
            </div>
            <div className="rounded-xl bg-[#F8F6F1] px-3.5 py-3">
              <p className="text-[11px] uppercase tracking-wider text-[#78746C]">Collections</p>
              <p className="font-editorial mt-0.5 text-2xl text-[#1C1C1B]">
                {data.counts.collections}
              </p>
            </div>
            <div className="rounded-xl bg-[#F8F6F1] px-3.5 py-3">
              <p className="text-[11px] uppercase tracking-wider text-[#78746C]">Favourites</p>
              <p className="font-editorial mt-0.5 text-2xl text-[#1C1C1B]">
                {data.counts.favourites}
              </p>
            </div>
          </div>
        </Card>
      </section>

      {/* Phase 2, 3 & 4 Intelligent Modules */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/style-analysis"
          className="group flex items-center justify-between rounded-2xl border border-[#E5E0D8] bg-white p-5 text-left transition-colors hover:border-[#55614C]/60"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-[#55614C]" />
              <span className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#55614C]">
                AI Style Analysis
              </span>
            </div>
            <h3 className="font-editorial text-xl text-[#1C1C1B]">Appearance & Fit Dossier</h3>
            <p className="text-xs text-[#68645C]">
              {data.latest_analysis
                ? data.latest_analysis.owner_confirmed
                  ? `Confirmed analysis · ${data.latest_analysis.suitable_aesthetics.slice(0, 2).join(', ')}`
                  : 'Analysis saved — review & confirm observations'
                : `${data.counts.profile_photos} private photo(s) ready for multimodal analysis`}
            </p>
          </div>
          <ArrowUpRight className="h-5 w-5 shrink-0 text-[#78746C] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </Link>

        <Link
          href="/stylist"
          className="group flex items-center justify-between rounded-2xl border border-[#E5E0D8] bg-white p-5 text-left transition-colors hover:border-[#55614C]/60"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#55614C]" />
              <span className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#55614C]">
                AI Stylist & Engine
              </span>
            </div>
            <h3 className="font-editorial text-xl text-[#1C1C1B]">AI Personal Stylist</h3>
            <p className="text-xs text-[#68645C]">
              Chat with Gemini using your profile & catalog · {data.counts.recommendations ?? 0}{' '}
              recommendation(s)
            </p>
          </div>
          <ArrowUpRight className="h-5 w-5 shrink-0 text-[#78746C] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </Link>

        <Link
          href="/try-on"
          className="group flex items-center justify-between rounded-2xl border border-[#E5E0D8] bg-white p-5 text-left transition-colors hover:border-[#55614C]/60"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#8C7E6E]" />
              <span className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#8C7E6E]">
                Phase 3 Studio
              </span>
            </div>
            <h3 className="font-editorial text-xl text-[#1C1C1B]">Virtual Try-On Studio</h3>
            <p className="text-xs text-[#68645C]">
              Visualize garments on your photos · {data.counts.tryon_jobs ?? 0} try-on run(s)
            </p>
          </div>
          <ArrowUpRight className="h-5 w-5 shrink-0 text-[#78746C] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </Link>

        <Link
          href="/shopping"
          className="group flex items-center justify-between rounded-2xl border border-[#E5E0D8] bg-white p-5 text-left transition-colors hover:border-[#55614C]/60"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShoppingBag className="h-4 w-4 text-[#55614C]" />
              <span className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#55614C]">
                Shopping Agent
              </span>
            </div>
            <h3 className="font-editorial text-xl text-[#1C1C1B]">Buyer Verdicts & Budget</h3>
            <p className="text-xs text-[#68645C]">
              {data.counts.evaluations ?? 0} product verdict(s) · {data.counts.weekly_digests ?? 0}{' '}
              weekly brief(s)
            </p>
          </div>
          <ArrowUpRight className="h-5 w-5 shrink-0 text-[#78746C] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </Link>
      </section>

      {/* Recently Saved Products */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#8C7E6E]">
              Wishlist Archive
            </p>
            <h2 className="font-editorial text-2xl text-[#1C1C1B]">Recently Saved Products</h2>
          </div>
          <Link href="/discover" className="text-xs font-medium text-[#55614C] hover:underline">
            View all in Discover
          </Link>
        </div>

        {data.recent_products.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.recent_products.map((product) => (
              <Card key={product.id} className="overflow-hidden border-[#E5E0D8] bg-white">
                <div className="aspect-[4/5] w-full bg-[#EFEAE0]">
                  {product.display_image_url ? (
                    <img
                      src={product.display_image_url}
                      alt={product.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-[#78746C]">
                      No photograph
                    </div>
                  )}
                </div>
                <CardContent className="space-y-1.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="line-clamp-1 font-medium text-sm text-[#1C1C1B]">
                      {product.name}
                    </p>
                    {product.is_favourite && (
                      <Heart className="h-4 w-4 shrink-0 fill-[#55614C] text-[#55614C]" />
                    )}
                  </div>
                  <p className="text-xs text-[#68645C]">
                    {[product.brand || product.platform, product.category, product.colour]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  {product.price != null && (
                    <p className="text-xs font-medium text-[#1C1C1B]">
                      {product.currency}
                      {formatNumberIN(product.price)}
                    </p>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Card className="border-dashed border-[#D6CEC2] bg-white/70 p-8 text-center">
            <p className="font-editorial text-lg text-[#1C1C1B]">No saved products yet</p>
            <p className="mt-1 text-xs text-[#68645C]">
              Add clothing finds via URL, photograph, screenshot, or manual entry in Discover.
            </p>
            <Button asChild size="sm" variant="dark" className="mt-4">
              <Link href="/discover">Add Your First Product</Link>
            </Button>
          </Card>
        )}
      </section>

      {/* Favourite Fashion Inspiration & Recent Activity */}
      <section className="grid gap-8 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-4">
          <div className="flex items-baseline justify-between">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#8C7E6E]">
                Curated Mood
              </p>
              <h2 className="font-editorial text-2xl text-[#1C1C1B]">
                Favourite Fashion Inspiration
              </h2>
            </div>
            <Link
              href="/style-board"
              className="text-xs font-medium text-[#55614C] hover:underline"
            >
              Open Style Board
            </Link>
          </div>

          {data.favourite_inspiration.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {data.favourite_inspiration.map((item) => (
                <Link
                  key={item.id}
                  href="/style-board"
                  className="group overflow-hidden rounded-2xl border border-[#E5E0D8] bg-white"
                >
                  <div className="aspect-[3/4] bg-[#EFEAE0]">
                    {item.display_image_url ? (
                      <img
                        src={item.display_image_url}
                        alt={item.name}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                    ) : null}
                  </div>
                  <div className="p-2.5">
                    <p className="truncate text-xs font-medium text-[#1C1C1B]">{item.name}</p>
                    <p className="truncate text-[11px] text-[#78746C]">{item.category}</p>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <Card className="border-dashed border-[#D6CEC2] bg-white/70 p-6 text-center">
              <Bookmark className="mx-auto h-5 w-5 text-[#8C7E6E]" />
              <p className="mt-2 text-sm font-medium text-[#1C1C1B]">
                No favourite inspiration pinned yet
              </p>
              <p className="mt-1 text-xs text-[#68645C]">
                Heart items or mark pieces as Fashion Inspiration to pin them to your board.
              </p>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#8C7E6E]">
              Journal
            </p>
            <h2 className="font-editorial text-2xl text-[#1C1C1B]">Recent Activity</h2>
          </div>

          <Card className="border-[#E5E0D8] bg-white">
            <CardContent className="p-4">
              {data.recent_activity.length > 0 ? (
                <ul className="divide-y divide-[#ECE7DE]">
                  {data.recent_activity.map((entry) => (
                    <li key={entry.id} className="flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-1">
                      <div>
                        <p className="text-sm font-medium text-[#1C1C1B]">{entry.label}</p>
                        <p className="text-xs text-[#68645C]">{entry.detail}</p>
                      </div>
                      <span className="shrink-0 text-[11px] text-[#8C7E6E]">
                        {formatDateIST(entry.timestamp)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="py-6 text-center text-xs text-[#78746C]">
                  Your timeline updates automatically as you save garments, upload photos, or curate
                  collections.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Honest Phase 3 Readiness Modal */}
      <Dialog open={roadmapModal !== null} onOpenChange={(o) => !o && setRoadmapModal(null)}>
        <DialogContent className="max-w-md">
          <DialogTitle className="font-editorial text-2xl text-[#1C1C1B]">
            {roadmapModal === 'tryon' ? 'Virtual Try-On Studio — Phase 3' : 'AI Personal Stylist — Phase 2'}
          </DialogTitle>
          <DialogDescription className="mt-2 text-sm leading-relaxed text-[#68645C]">
            {roadmapModal === 'tryon'
              ? 'Virtual Try-On generation is scheduled for Phase 3 so your private reference photos, style analysis, and saved garments are curated safely first.'
              : 'AI Personal Stylist recommendations connect using only the aesthetics, budget, and privacy opt-ins you store here.'}
          </DialogDescription>

          <div className="mt-4 space-y-2.5 rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] p-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-[#1C1C1B]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#55614C]" />
                Reference profile photos
              </span>
              <span className="font-medium text-[#55614C]">{data.counts.profile_photos} saved</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-[#1C1C1B]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#55614C]" />
                Saved discover garments
              </span>
              <span className="font-medium text-[#55614C]">{data.counts.saved_products} saved</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-[#1C1C1B]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#55614C]" />
                AI photo sharing consent
              </span>
              <span className="font-medium text-[#1C1C1B]">
                {data.profile?.privacy_settings?.share_photos_with_ai ? 'Enabled' : 'Disabled'}
              </span>
            </div>
          </div>

          <div className="mt-5 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRoadmapModal(null)}>
              Close
            </Button>
            <Button asChild variant="dark">
              <Link href={roadmapModal === 'tryon' ? '/profile' : '/settings'}>
                Prepare Prerequisites
              </Link>
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
