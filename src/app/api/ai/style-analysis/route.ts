import { NextRequest, NextResponse } from 'next/server';
import {
  confirmStyleAnalysisSchema,
  styleAnalysisRequestSchema,
} from '@/lib/schemas';
import { isGeminiConfigured } from '@/server/ai/geminiConfig';
import { buildStylistContext } from '@/server/ai/promptContext';
import {
  AiServiceError,
  analyzePersonalAppearanceWithGemini,
} from '@/server/ai/stylistService';
import {
  authErrorResponse,
  ensureOwnerProfile,
  requireAuthenticatedOwner,
} from '@/server/auth/requireOwner';
import {
  createAppearanceAnalysis,
  deleteAppearanceAnalysis,
  downloadPrivatePhotosBase64,
  getProfileBundle,
  listAppearanceAnalyses,
  listOwnedClothing,
  listProducts,
  listStyleDiscoveryDirections,
  listStyleRecommendations,
  listVisualDiscoveryReactions,
  updateAppearanceAnalysisConfirmation,
} from '@/server/db/supabaseRepo';

export async function GET() {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  try {
    const analyses = await listAppearanceAnalyses(auth.supabase, auth.user.id);
    return NextResponse.json({ analyses });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load style analyses.' },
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
          'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY to .env.local to run photo style analysis.',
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

  const parsed = styleAnalysisRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid photo selection.' },
      { status: 400 },
    );
  }

  try {
    await ensureOwnerProfile(auth.supabase, auth.user);
    const [profileBundle, analyses, products, owned, feedbackHistory, directions] = await Promise.all([
      getProfileBundle(auth.supabase, auth.user.id),
      listAppearanceAnalyses(auth.supabase, auth.user.id),
      listProducts(auth.supabase, auth.user.id),
      listOwnedClothing(auth.supabase, auth.user.id),
      listStyleRecommendations(auth.supabase, auth.user.id),
      listStyleDiscoveryDirections(auth.supabase, auth.user.id).catch(() => []),
    ]);

    if (profileBundle.profile?.privacy_settings?.share_photos_with_ai !== true) {
      return NextResponse.json(
        {
          error:
            'Photo sharing with AI is currently disabled in your Privacy Settings. Opt in before running multimodal photo analysis.',
        },
        { status: 403 },
      );
    }

    const [photos, visualReactions] = await Promise.all([
      downloadPrivatePhotosBase64(auth.supabase, auth.user.id, parsed.data.photoIds),
      listVisualDiscoveryReactions(
        auth.supabase,
        auth.user.id,
        profileBundle.profile,
      ).catch(() => []),
    ]);

    const context = buildStylistContext({
      profile: profileBundle.profile,
      stylePreferences: profileBundle.style_preferences,
      appearanceAnalyses: analyses,
      products,
      ownedClothing: owned,
      feedbackHistory,
      visualReactions,
      styleDirections: directions,
    });

    const { modelUsed, analysis } = await analyzePersonalAppearanceWithGemini({
      context,
      photos,
      focusNotes: parsed.data.focusNotes,
    });

    const saved = await createAppearanceAnalysis(auth.supabase, auth.user.id, {
      source_photo_ids: photos.map((p) => p.id),
      model_used: modelUsed,
      visible_clothing_preferences: analysis.visible_clothing_preferences,
      general_appearance_observations: analysis.general_appearance_observations,
      visible_proportions: analysis.visible_proportions,
      colours_to_experiment: analysis.colours_to_experiment,
      silhouettes_to_explore: analysis.silhouettes_to_explore,
      suitable_aesthetics: analysis.suitable_aesthetics,
      reasoning: analysis.reasoning,
      limitations: analysis.limitations,
    });

    return NextResponse.json({ analysis: saved }, { status: 201 });
  } catch (err) {
    if (err instanceof AiServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to analyze photographs.' },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = confirmStyleAnalysisSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid analysis confirmation payload.' },
      { status: 400 },
    );
  }

  const { analysisId, ...patch } = parsed.data;
  try {
    const analysis = await updateAppearanceAnalysisConfirmation(
      auth.supabase,
      auth.user.id,
      analysisId,
      patch,
    );
    return NextResponse.json({ analysis });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update analysis.' },
      { status: 404 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  const id = request.nextUrl.searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'Analysis id is required.' }, { status: 400 });
  }

  try {
    await deleteAppearanceAnalysis(auth.supabase, auth.user.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete analysis.' },
      { status: 404 },
    );
  }
}
