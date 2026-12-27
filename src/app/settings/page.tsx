import React from 'react';
import { AppShell } from '@/components/AppShell';
import { SettingsClient } from '@/components/settings/SettingsClient';
import { getGeminiModel, isGeminiConfigured } from '@/server/ai/geminiConfig';
import { getAuthenticatedPageContext } from '@/server/auth/getPageSession';
import {
  getProfileBundle,
  listAppearanceAnalyses,
  listCollectionsWithItems,
  listFashionInspirations,
  listOwnedClothing,
  listProductEvaluations,
  listProducts,
  listStyleRecommendations,
  listTryOnJobs,
  listWeeklyDigests,
} from '@/server/db/supabaseRepo';
import {
  getDefaultConfiguredProviderId,
  isAnyTryOnProviderConfigured,
  TRYON_PROVIDER_CATALOG,
} from '@/server/tryon/providerRegistry';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const { supabase, user, email } = await getAuthenticatedPageContext();
  const [
    profileBundle,
    products,
    owned,
    collections,
    analyses,
    recs,
    tryonJobs,
    evals,
    inspirations,
    digests,
  ] = await Promise.all([
    getProfileBundle(supabase, user.id),
    listProducts(supabase, user.id),
    listOwnedClothing(supabase, user.id),
    listCollectionsWithItems(supabase, user.id),
    listAppearanceAnalyses(supabase, user.id).catch(() => []),
    listStyleRecommendations(supabase, user.id).catch(() => []),
    listTryOnJobs(supabase, user.id).catch(() => []),
    listProductEvaluations(supabase, user.id).catch(() => []),
    listFashionInspirations(supabase, user.id).catch(() => []),
    listWeeklyDigests(supabase, user.id).catch(() => []),
  ]);

  const tryonProviderId = getDefaultConfiguredProviderId();

  return (
    <AppShell ownerName={profileBundle.profile?.name} ownerEmail={email}>
      <SettingsClient
        ownerEmail={email}
        geminiConfigured={isGeminiConfigured()}
        geminiModel={getGeminiModel()}
        tryonConfigured={isAnyTryOnProviderConfigured()}
        tryonProviderName={
          tryonProviderId ? TRYON_PROVIDER_CATALOG[tryonProviderId].displayName : null
        }
        initialProfile={profileBundle.profile}
        initialPhotos={profileBundle.photos}
        initialPreferences={profileBundle.style_preferences}
        counts={{
          products: products.length,
          owned: owned.length,
          collections: collections.length,
          analyses: analyses.length,
          recommendations: recs.length,
          tryon_jobs: tryonJobs.length,
          shopping_records: evals.length + inspirations.length + digests.length,
        }}
      />
    </AppShell>
  );
}
