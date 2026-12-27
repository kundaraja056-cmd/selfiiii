import React from 'react';
import { AppShell } from '@/components/AppShell';
import { StyleAnalysisClient } from '@/components/ai/StyleAnalysisClient';
import { getGeminiModel, isGeminiConfigured } from '@/server/ai/geminiConfig';
import { getAuthenticatedPageContext } from '@/server/auth/getPageSession';
import {
  getProfileBundle,
  listAppearanceAnalyses,
  listStyleRecommendations,
} from '@/server/db/supabaseRepo';

export const dynamic = 'force-dynamic';

export default async function StyleAnalysisPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const resolvedParams = searchParams ? await searchParams : {};
  const defaultTab =
    resolvedParams.tab === 'style-profile' ? 'style-profile' : 'appearance';

  const { supabase, user, email } = await getAuthenticatedPageContext();
  const [profileBundle, analyses, recommendations] = await Promise.all([
    getProfileBundle(supabase, user.id),
    listAppearanceAnalyses(supabase, user.id).catch(() => []),
    listStyleRecommendations(supabase, user.id).catch(() => []),
  ]);

  return (
    <AppShell ownerName={profileBundle.profile?.name} ownerEmail={email}>
      <StyleAnalysisClient
        userId={user.id}
        geminiConfigured={isGeminiConfigured()}
        geminiModel={getGeminiModel()}
        initialProfile={profileBundle.profile}
        initialPhotos={profileBundle.photos}
        initialPreferences={profileBundle.style_preferences}
        initialAnalyses={analyses}
        initialRecommendations={recommendations}
        defaultTab={defaultTab}
      />
    </AppShell>
  );
}
