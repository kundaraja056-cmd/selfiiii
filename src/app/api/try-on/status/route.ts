import { NextResponse } from 'next/server';
import { authErrorResponse, requireAuthenticatedOwner } from '@/server/auth/requireOwner';
import { getMonthlyTryOnSpendUsd, getProfileBundle } from '@/server/db/supabaseRepo';
import {
  getDefaultConfiguredProviderId,
  isAnyTryOnProviderConfigured,
  listProviderCatalogStatus,
} from '@/server/tryon/providerRegistry';
import { DEFAULT_TRYON_MONTHLY_BUDGET_USD } from '@/server/tryon/tryonService';

export async function GET() {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  try {
    const [bundle, monthlySpend] = await Promise.all([
      getProfileBundle(auth.supabase, auth.user.id),
      getMonthlyTryOnSpendUsd(auth.supabase, auth.user.id).catch(() => 0),
    ]);

    const monthlyBudget =
      bundle.profile?.tryon_monthly_budget != null
        ? Number(bundle.profile.tryon_monthly_budget)
        : DEFAULT_TRYON_MONTHLY_BUDGET_USD;

    return NextResponse.json({
      configured: isAnyTryOnProviderConfigured(),
      default_provider: getDefaultConfiguredProviderId(),
      providers: listProviderCatalogStatus(),
      monthly_spend_usd: monthlySpend,
      monthly_budget_usd: monthlyBudget,
      max_resolution: bundle.profile?.tryon_max_resolution ?? '1024',
      share_photos_with_tryon:
        bundle.profile?.privacy_settings?.share_photos_with_tryon === true,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to inspect try-on status.' },
      { status: 500 },
    );
  }
}
