import { NextResponse } from 'next/server';
import {
  getMissingEnvReport,
  getOwnerEmail,
  isSupabaseConfigured,
} from '@/lib/supabase/config';
import { getGeminiModel, isGeminiConfigured } from '@/server/ai/geminiConfig';
import {
  getDefaultConfiguredProviderId,
  isAnyTryOnProviderConfigured,
} from '@/server/tryon/providerRegistry';

export async function GET() {
  const missing = getMissingEnvReport();
  return NextResponse.json({
    ok: true,
    supabase_configured: isSupabaseConfigured(),
    owner_configured: Boolean(getOwnerEmail()),
    missing_env: missing,
    ai_configured: isGeminiConfigured(),
    ai_model: getGeminiModel(),
    tryon_configured: isAnyTryOnProviderConfigured(),
    tryon_provider: getDefaultConfiguredProviderId(),
  });
}
