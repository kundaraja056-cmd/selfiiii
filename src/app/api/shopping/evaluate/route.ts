import { NextRequest, NextResponse } from 'next/server';
import { evaluateProductRequestSchema } from '@/lib/schemas';
import { isGeminiConfigured } from '@/server/ai/geminiConfig';
import { buildStylistContext } from '@/server/ai/promptContext';
import { AiServiceError } from '@/server/ai/stylistService';
import {
  authErrorResponse,
  ensureOwnerProfile,
  requireAuthenticatedOwner,
} from '@/server/auth/requireOwner';
import {
  deleteProductEvaluation,
  getProfileBundle,
  listAppearanceAnalyses,
  listOwnedClothing,
  listProductEvaluations,
  listProducts,
  listStyleRecommendations,
  upsertProductEvaluation,
} from '@/server/db/supabaseRepo';
import { evaluateProductWithGemini } from '@/server/shopping/shoppingService';

export async function GET() {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  try {
    const evaluations = await listProductEvaluations(auth.supabase, auth.user.id);
    return NextResponse.json({ evaluations });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load evaluations.' },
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
          'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY to .env.local to run AI product evaluations.',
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

  const parsed = evaluateProductRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid product evaluation request.' },
      { status: 400 },
    );
  }

  try {
    await ensureOwnerProfile(auth.supabase, auth.user);
    const [profileBundle, analyses, products, owned, feedbackHistory] = await Promise.all([
      getProfileBundle(auth.supabase, auth.user.id),
      listAppearanceAnalyses(auth.supabase, auth.user.id),
      listProducts(auth.supabase, auth.user.id),
      listOwnedClothing(auth.supabase, auth.user.id),
      listStyleRecommendations(auth.supabase, auth.user.id),
    ]);

    const product = products.find((p) => p.id === parsed.data.productId);
    if (!product) {
      return NextResponse.json({ error: 'Saved product not found.' }, { status: 404 });
    }

    const context = buildStylistContext({
      profile: profileBundle.profile,
      stylePreferences: profileBundle.style_preferences,
      appearanceAnalyses: analyses,
      products,
      ownedClothing: owned,
      feedbackHistory,
      focusProduct: product,
    });

    const { modelUsed, evaluation } = await evaluateProductWithGemini({
      context,
      product,
    });

    const saved = await upsertProductEvaluation(auth.supabase, auth.user.id, {
      product_id: product.id,
      verdict: evaluation.verdict,
      purchase_priority: evaluation.purchase_priority,
      colour_compatibility: evaluation.colour_compatibility,
      style_compatibility: evaluation.style_compatibility,
      preference_suitability: evaluation.preference_suitability,
      wardrobe_compatibility: evaluation.wardrobe_compatibility,
      budget_suitability: evaluation.budget_suitability,
      versatility: evaluation.versatility,
      verdict_reasoning: evaluation.verdict_reasoning,
      limitations: evaluation.limitations,
      outfit_combinations: evaluation.outfit_combinations,
      model_used: modelUsed,
    });

    return NextResponse.json({ evaluation: saved }, { status: 201 });
  } catch (err) {
    if (err instanceof AiServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to evaluate product.' },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  const id = request.nextUrl.searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'Evaluation id is required.' }, { status: 400 });
  }

  try {
    await deleteProductEvaluation(auth.supabase, auth.user.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete evaluation.' },
      { status: 404 },
    );
  }
}
