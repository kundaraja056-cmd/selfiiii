import { NextRequest, NextResponse } from 'next/server';
import { generateRecommendationsRequestSchema } from '@/lib/schemas';
import type { ConfidenceLevel, RecommendationType } from '@/lib/types';
import { isGeminiConfigured } from '@/server/ai/geminiConfig';
import { buildStylistContext } from '@/server/ai/promptContext';
import {
  AiServiceError,
  generateFashionRecommendationsGemini,
} from '@/server/ai/stylistService';
import {
  authErrorResponse,
  ensureOwnerProfile,
  requireAuthenticatedOwner,
} from '@/server/auth/requireOwner';
import {
  getProfileBundle,
  listAppearanceAnalyses,
  listOwnedClothing,
  listProducts,
  listStyleDiscoveryDirections,
  listStyleRecommendations,
  listVisualDiscoveryReactions,
  saveStyleRecommendations,
} from '@/server/db/supabaseRepo';

export async function GET() {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  try {
    const recommendations = await listStyleRecommendations(auth.supabase, auth.user.id);
    return NextResponse.json({ recommendations });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load recommendations.' },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  if (!isGeminiConfigured()) {
    return NextResponse.json(
      {
        error:
          'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY to .env.local to generate AI recommendations.',
      },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = generateRecommendationsRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid recommendation request.' },
      { status: 400 },
    );
  }

  try {
    await ensureOwnerProfile(auth.supabase, auth.user);
    const [profileBundle, analyses, products, owned, history, directions] = await Promise.all([
      getProfileBundle(auth.supabase, auth.user.id),
      listAppearanceAnalyses(auth.supabase, auth.user.id),
      listProducts(auth.supabase, auth.user.id),
      listOwnedClothing(auth.supabase, auth.user.id),
      listStyleRecommendations(auth.supabase, auth.user.id),
      listStyleDiscoveryDirections(auth.supabase, auth.user.id).catch(() => []),
    ]);

    const visualReactions = await listVisualDiscoveryReactions(
      auth.supabase,
      auth.user.id,
      profileBundle.profile,
    ).catch(() => []);

    const context = buildStylistContext({
      profile: profileBundle.profile,
      stylePreferences: profileBundle.style_preferences,
      appearanceAnalyses: analyses,
      products,
      ownedClothing: owned,
      feedbackHistory: history,
      visualReactions,
      styleDirections: directions,
    });

    const { recommendations } = await generateFashionRecommendationsGemini({
      context,
      occasion: parsed.data.occasion,
      category: parsed.data.category,
      focusNotes: parsed.data.focusNotes,
      count: parsed.data.count,
    });

    const saved = await saveStyleRecommendations(
      auth.supabase,
      auth.user.id,
      recommendations.map((rec) => ({
        source: 'recommendation_engine' as const,
        recommendation_type: rec.recommendation_type as RecommendationType,
        title: rec.title,
        category: rec.category,
        occasion: rec.occasion,
        aesthetic: rec.aesthetic,
        suggested_colours: rec.suggested_colours,
        reasoning: rec.reasoning,
        pairing_notes: rec.pairing_notes,
        estimated_budget: rec.estimated_budget,
        limitations: rec.limitations,
        confidence_level: rec.confidence_level as ConfidenceLevel,
        referenced_product_ids: rec.referenced_product_ids,
        referenced_owned_ids: rec.referenced_owned_ids,
      })),
    );

    return NextResponse.json(
      {
        recommendations: saved,
        missing_signals: context.missingSignals,
      },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof AiServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to generate recommendations.' },
      { status: 500 },
    );
  }
}
