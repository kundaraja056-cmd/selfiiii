import React from 'react';
import { AppShell } from '@/components/AppShell';
import { DiscoverClient } from '@/components/discover/DiscoverClient';
import { isGeminiConfigured } from '@/server/ai/geminiConfig';
import { getAuthenticatedPageContext } from '@/server/auth/getPageSession';
import {
  getProfileBundle,
  listCollectionsWithItems,
  listProductEvaluations,
  listProducts,
} from '@/server/db/supabaseRepo';

export const dynamic = 'force-dynamic';

export default async function DiscoverPage() {
  const { supabase, user, email } = await getAuthenticatedPageContext();
  const [profileBundle, products, collections, evaluations] = await Promise.all([
    getProfileBundle(supabase, user.id),
    listProducts(supabase, user.id),
    listCollectionsWithItems(supabase, user.id),
    listProductEvaluations(supabase, user.id).catch(() => []),
  ]);

  return (
    <AppShell ownerName={profileBundle.profile?.name} ownerEmail={email}>
      <DiscoverClient
        userId={user.id}
        geminiConfigured={isGeminiConfigured()}
        initialProducts={products}
        initialCollections={collections}
        initialEvaluations={evaluations}
      />
    </AppShell>
  );
}
