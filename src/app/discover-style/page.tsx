import React from 'react';
import { AppShell } from '@/components/AppShell';
import { DiscoverStyleStudioClient } from '@/components/discover-style/DiscoverStyleStudioClient';
import { computeCoveredDiscoveryTopics } from '@/lib/constants';
import { getGeminiModel, isGeminiConfigured } from '@/server/ai/geminiConfig';
import { getAuthenticatedPageContext } from '@/server/auth/getPageSession';
import {
  getProfileBundle,
  listAppearanceAnalyses,
  listFashionInspirations,
  listProducts,
  listStyleDiscoveryDirections,
  listStylistMessages,
  listVisualDiscoveryReactions,
} from '@/server/db/supabaseRepo';

export const dynamic = 'force-dynamic';

export default async function DiscoverStylePage() {
  const { supabase, user, email } = await getAuthenticatedPageContext();
  const [bundle, directions, analyses, inspirations, products] = await Promise.all([
    getProfileBundle(supabase, user.id),
    listStyleDiscoveryDirections(supabase, user.id).catch(() => []),
    listAppearanceAnalyses(supabase, user.id).catch(() => []),
    listFashionInspirations(supabase, user.id).catch(() => []),
    listProducts(supabase, user.id).catch(() => []),
  ]);

  const sessionId = bundle.profile?.onboarding_answers?.discovery_session_id ?? undefined;
  const [visualReactions, discoveryMessages] = await Promise.all([
    listVisualDiscoveryReactions(supabase, user.id, bundle.profile).catch(() => []),
    listStylistMessages(supabase, user.id, sessionId, { mode: 'discovery' }).catch(() => []),
  ]);
  const covered = computeCoveredDiscoveryTopics(bundle.profile, discoveryMessages);

  return (
    <AppShell ownerName={bundle.profile?.name} ownerEmail={email}>
      <DiscoverStyleStudioClient
        geminiConfigured={isGeminiConfigured()}
        geminiModel={getGeminiModel()}
        initialProfile={bundle.profile}
        initialPhotos={bundle.photos}
        initialPreferences={bundle.style_preferences}
        initialDirections={directions}
        initialAnalyses={analyses}
        initialVisualReactions={visualReactions}
        initialInspirations={inspirations}
        initialProducts={products.filter((p) => Boolean(p.display_image_url))}
        initialDiscoveryMessages={discoveryMessages}
        initialAnsweredTopics={covered.answered}
        initialSkippedTopics={covered.skipped}
      />
    </AppShell>
  );
}
