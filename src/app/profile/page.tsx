import React from 'react';
import { AppShell } from '@/components/AppShell';
import { ProfileClient } from '@/components/profile/ProfileClient';
import { getGeminiModel, isGeminiConfigured } from '@/server/ai/geminiConfig';
import { getAuthenticatedPageContext } from '@/server/auth/getPageSession';
import {
  getProfileBundle,
  listAppearanceAnalyses,
  listStyleDiscoveryDirections,
} from '@/server/db/supabaseRepo';

export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  const { supabase, user, email } = await getAuthenticatedPageContext();
  const [bundle, directions, analyses] = await Promise.all([
    getProfileBundle(supabase, user.id),
    listStyleDiscoveryDirections(supabase, user.id).catch(() => []),
    listAppearanceAnalyses(supabase, user.id).catch(() => []),
  ]);

  return (
    <AppShell ownerName={bundle.profile?.name} ownerEmail={email}>
      <ProfileClient
        userId={user.id}
        initialProfile={bundle.profile}
        initialPhotos={bundle.photos}
        initialPreferences={bundle.style_preferences}
        geminiConfigured={isGeminiConfigured()}
        geminiModel={getGeminiModel()}
        initialDirections={directions}
        initialAnalyses={analyses}
      />
    </AppShell>
  );
}
