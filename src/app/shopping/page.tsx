import React from 'react';
import { AppShell } from '@/components/AppShell';
import { ShoppingAgentClient } from '@/components/shopping/ShoppingAgentClient';
import { getGeminiModel, isGeminiConfigured } from '@/server/ai/geminiConfig';
import { getAuthenticatedPageContext } from '@/server/auth/getPageSession';
import {
  getProfileBundle,
  listFashionInspirations,
  listOwnedClothing,
  listProductComparisons,
  listProductEvaluations,
  listProducts,
  listWeeklyDigests,
} from '@/server/db/supabaseRepo';
import { calculateShoppingBudgetSummary } from '@/server/shopping/budgetEngine';

export const dynamic = 'force-dynamic';

type ShoppingTab = 'evaluate' | 'compare' | 'budget' | 'discovery' | 'weekly';

export default async function ShoppingAgentPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string; productId?: string }>;
}) {
  const resolvedParams = searchParams ? await searchParams : {};
  const { supabase, user, email } = await getAuthenticatedPageContext();

  const [
    profileBundle,
    products,
    owned,
    evaluations,
    comparisons,
    inspirations,
    digests,
  ] = await Promise.all([
    getProfileBundle(supabase, user.id),
    listProducts(supabase, user.id),
    listOwnedClothing(supabase, user.id),
    listProductEvaluations(supabase, user.id).catch(() => []),
    listProductComparisons(supabase, user.id).catch(() => []),
    listFashionInspirations(supabase, user.id).catch(() => []),
    listWeeklyDigests(supabase, user.id).catch(() => []),
  ]);

  const budget = calculateShoppingBudgetSummary(
    profileBundle.profile,
    products,
    evaluations,
  );

  const validTabs = new Set<ShoppingTab>([
    'evaluate',
    'compare',
    'budget',
    'discovery',
    'weekly',
  ]);
  const defaultTab: ShoppingTab = validTabs.has(resolvedParams.tab as ShoppingTab)
    ? (resolvedParams.tab as ShoppingTab)
    : 'evaluate';

  const initialProductId =
    resolvedParams.productId && products.some((p) => p.id === resolvedParams.productId)
      ? resolvedParams.productId
      : products[0]?.id;

  return (
    <AppShell ownerName={profileBundle.profile?.name} ownerEmail={email}>
      <ShoppingAgentClient
        geminiConfigured={isGeminiConfigured()}
        geminiModel={getGeminiModel()}
        initialProfile={profileBundle.profile}
        initialProducts={products}
        initialOwned={owned}
        initialEvaluations={evaluations}
        initialComparisons={comparisons}
        initialInspirations={inspirations}
        initialDigests={digests}
        initialBudget={budget}
        defaultTab={defaultTab}
        initialProductId={initialProductId}
      />
    </AppShell>
  );
}
