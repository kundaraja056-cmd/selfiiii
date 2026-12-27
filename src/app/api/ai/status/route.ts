import { NextResponse } from 'next/server';
import {
  isGeminiConfigured,
  resolveGeminiModel,
  SUPPORTED_GEMINI_MODELS,
} from '@/server/ai/geminiConfig';
import { authErrorResponse, requireAuthenticatedOwner } from '@/server/auth/requireOwner';
import { getProfileBundle } from '@/server/db/supabaseRepo';

export async function GET() {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  try {
    const bundle = await getProfileBundle(auth.supabase, auth.user.id);
    const resolved = resolveGeminiModel();
    return NextResponse.json({
      gemini_configured: isGeminiConfigured(),
      model: resolved.model,
      substituted_from: resolved.substitutedFrom,
      supported_models: SUPPORTED_GEMINI_MODELS,
      privacy: bundle.profile?.privacy_settings ?? {
        share_photos_with_ai: false,
        share_wardrobe_with_ai: false,
        share_products_with_ai: true,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to inspect AI status.' },
      { status: 500 },
    );
  }
}
