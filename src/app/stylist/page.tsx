import React from 'react';
import { AppShell } from '@/components/AppShell';
import { StylistClient } from '@/components/ai/StylistClient';
import { getGeminiModel, isGeminiConfigured } from '@/server/ai/geminiConfig';
import { buildStylistContext } from '@/server/ai/promptContext';
import { getAuthenticatedPageContext } from '@/server/auth/getPageSession';
import {
  getProfileBundle,
  listAppearanceAnalyses,
  listOwnedClothing,
  listProducts,
  listStyleDiscoveryDirections,
  listStyleRecommendations,
  listStylistMessages,
  listVisualDiscoveryReactions,
} from '@/server/db/supabaseRepo';

export const dynamic = 'force-dynamic';

export default async function StylistPage({
  searchParams,
}: {
  searchParams?: Promise<{ productId?: string; ownedId?: string; tab?: string }>;
}) {
  const resolvedParams = searchParams ? await searchParams : {};
  const { supabase, user, email } = await getAuthenticatedPageContext();
  const [
    profileBundle,
    products,
    owned,
    analyses,
    recommendations,
    messages,
    directions,
  ] = await Promise.all([
    getProfileBundle(supabase, user.id),
    listProducts(supabase, user.id),
    listOwnedClothing(supabase, user.id),
    listAppearanceAnalyses(supabase, user.id).catch(() => []),
    listStyleRecommendations(supabase, user.id).catch(() => []),
    listStylistMessages(supabase, user.id, undefined, { mode: 'stylist' }).catch(() => []),
    listStyleDiscoveryDirections(supabase, user.id).catch(() => []),
  ]);

  const visualReactions = await listVisualDiscoveryReactions(
    supabase,
    user.id,
    profileBundle.profile,
  ).catch(() => []);

  const context = buildStylistContext({
    profile: profileBundle.profile,
    stylePreferences: profileBundle.style_preferences,
    appearanceAnalyses: analyses,
    products,
    ownedClothing: owned,
    feedbackHistory: recommendations,
    visualReactions,
    styleDirections: directions,
  });

  const requestedProductId = resolvedParams.productId;
  const initialFocusProductId =
    requestedProductId && products.some((p) => p.id === requestedProductId)
      ? requestedProductId
      : 'none';
  const defaultTab = resolvedParams.tab === 'engine' ? 'engine' : 'chat';

  return (
    <AppShell ownerName={profileBundle.profile?.name} ownerEmail={email}>
      <StylistClient
        geminiConfigured={isGeminiConfigured()}
        geminiModel={getGeminiModel()}
        initialProfile={profileBundle.profile}
        initialProducts={products}
        initialOwned={owned}
        initialMessages={messages}
        initialRecommendations={recommendations}
        missingSignals={context.missingSignals}
        initialFocusProductId={initialFocusProductId}
        defaultTab={defaultTab}
      />
    </AppShell>
  );
}
