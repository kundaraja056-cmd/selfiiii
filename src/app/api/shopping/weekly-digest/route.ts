import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { isGeminiConfigured } from '@/server/ai/geminiConfig';
import { buildStylistContext } from '@/server/ai/promptContext';
import { AiServiceError } from '@/server/ai/stylistService';
import {
  authErrorResponse,
  ensureOwnerProfile,
  requireAuthenticatedOwner,
} from '@/server/auth/requireOwner';
import {
  deleteWeeklyDigest,
  getProfileBundle,
  listAppearanceAnalyses,
  listOwnedClothing,
  listProductEvaluations,
  listProducts,
  listStyleRecommendations,
  listWeeklyDigests,
  saveWeeklyDigest,
} from '@/server/db/supabaseRepo';
import { generateWeeklyFashionDigestWithGemini } from '@/server/shopping/shoppingService';

const weeklyDigestRequestSchema = z.object({
  weekLabel: z.string().trim().max(80).optional(),
});

export async function GET() {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  try {
    const digests = await listWeeklyDigests(auth.supabase, auth.user.id);
    return NextResponse.json({ digests });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load weekly digests.' },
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
          'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY to .env.local to generate your Weekly Fashion Summary.',
      },
      { status: 503 },
    );
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsed = weeklyDigestRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid weekly digest request.' },
      { status: 400 },
    );
  }

  try {
    await ensureOwnerProfile(auth.supabase, auth.user);
    const [profileBundle, analyses, products, owned, feedbackHistory, evaluations] =
      await Promise.all([
        getProfileBundle(auth.supabase, auth.user.id),
        listAppearanceAnalyses(auth.supabase, auth.user.id),
        listProducts(auth.supabase, auth.user.id),
        listOwnedClothing(auth.supabase, auth.user.id),
        listStyleRecommendations(auth.supabase, auth.user.id),
        listProductEvaluations(auth.supabase, auth.user.id).catch(() => []),
      ]);

    const context = buildStylistContext({
      profile: profileBundle.profile,
      stylePreferences: profileBundle.style_preferences,
      appearanceAnalyses: analyses,
      products,
      ownedClothing: owned,
      feedbackHistory,
    });

    const { modelUsed, digest } = await generateWeeklyFashionDigestWithGemini({
      context,
      evaluations,
      weekLabel: parsed.data.weekLabel,
    });

    const saved = await saveWeeklyDigest(auth.supabase, auth.user.id, {
      week_label: digest.week_label,
      summary: digest.summary,
      recommended_outfits: digest.recommended_outfits,
      new_fashion_ideas: digest.new_fashion_ideas,
      products_worth_considering: digest.products_worth_considering,
      existing_wardrobe_combinations: digest.existing_wardrobe_combinations,
      potential_wardrobe_gaps: digest.potential_wardrobe_gaps,
      limitations: digest.limitations,
      model_used: modelUsed,
    });

    return NextResponse.json({ digest: saved }, { status: 201 });
  } catch (err) {
    if (err instanceof AiServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to generate weekly summary.' },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  const id = request.nextUrl.searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'Digest id is required.' }, { status: 400 });
  }

  try {
    await deleteWeeklyDigest(auth.supabase, auth.user.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete weekly digest.' },
      { status: 404 },
    );
  }
}
