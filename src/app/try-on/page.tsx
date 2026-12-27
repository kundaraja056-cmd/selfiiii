import React from 'react';
import { AppShell } from '@/components/AppShell';
import { TryOnClient } from '@/components/tryon/TryOnClient';
import { getAuthenticatedPageContext } from '@/server/auth/getPageSession';
import {
  getMonthlyTryOnSpendUsd,
  getProfileBundle,
  listProducts,
  listTryOnJobs,
} from '@/server/db/supabaseRepo';
import {
  getDefaultConfiguredProviderId,
  listProviderCatalogStatus,
} from '@/server/tryon/providerRegistry';

export const dynamic = 'force-dynamic';

export default async function TryOnPage({
  searchParams,
}: {
  searchParams?: Promise<{ productId?: string }>;
}) {
  const resolvedParams = searchParams ? await searchParams : {};
  const { supabase, user, email } = await getAuthenticatedPageContext();

  const [profileBundle, products, jobs, monthlySpend] = await Promise.all([
    getProfileBundle(supabase, user.id),
    listProducts(supabase, user.id),
    listTryOnJobs(supabase, user.id).catch(() => []),
    getMonthlyTryOnSpendUsd(supabase, user.id).catch(() => 0),
  ]);

  const providers = listProviderCatalogStatus();
  const defaultProviderId = getDefaultConfiguredProviderId();
  const requestedProductId = resolvedParams.productId;
  const initialProductId =
    requestedProductId && products.some((p) => p.id === requestedProductId)
      ? requestedProductId
      : undefined;

  return (
    <AppShell ownerName={profileBundle.profile?.name} ownerEmail={email}>
      <TryOnClient
        providers={providers}
        defaultProviderId={defaultProviderId}
        initialProfile={profileBundle.profile}
        initialPhotos={profileBundle.photos}
        initialProducts={products}
        initialJobs={jobs}
        initialMonthlySpendUsd={monthlySpend}
        initialProductId={initialProductId}
      />
    </AppShell>
  );
}
