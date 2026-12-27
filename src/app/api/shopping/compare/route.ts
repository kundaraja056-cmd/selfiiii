import { NextRequest, NextResponse } from 'next/server';
import { compareProductsRequestSchema } from '@/lib/schemas';
import { isGeminiConfigured } from '@/server/ai/geminiConfig';
import { buildStylistContext } from '@/server/ai/promptContext';
import { AiServiceError } from '@/server/ai/stylistService';
import {
  authErrorResponse,
  ensureOwnerProfile,
  requireAuthenticatedOwner,
} from '@/server/auth/requireOwner';
import {
  deleteProductComparison,
  getProfileBundle,
  listAppearanceAnalyses,
  listOwnedClothing,
  listProductComparisons,
  listProducts,
  listStyleRecommendations,
  saveProductComparison,
} from '@/server/db/supabaseRepo';
import { compareProductsWithGemini } from '@/server/shopping/shoppingService';

export async function GET() {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  try {
    const comparisons = await listProductComparisons(auth.supabase, auth.user.id);
    return NextResponse.json({ comparisons });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load comparisons.' },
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
          'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY to .env.local to compare products.',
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

  const parsed = compareProductsRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Select 2–4 valid products to compare.' },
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

    const productsToCompare = parsed.data.productIds
      .map((id) => products.find((p) => p.id === id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));

    if (productsToCompare.length < 2) {
      return NextResponse.json(
        { error: 'At least 2 saved products must exist in your Discover archive.' },
        { status: 404 },
      );
    }

    const context = buildStylistContext({
      profile: profileBundle.profile,
      stylePreferences: profileBundle.style_preferences,
      appearanceAnalyses: analyses,
      products,
      ownedClothing: owned,
      feedbackHistory,
    });

    const { modelUsed, comparison } = await compareProductsWithGemini({
      context,
      productsToCompare,
    });

    const saved = await saveProductComparison(auth.supabase, auth.user.id, {
      product_ids: productsToCompare.map((p) => p.id),
      recommended_product_id: comparison.recommended_product_id,
      recommendation_summary: comparison.recommendation_summary,
      reasoning: comparison.reasoning,
      price_comparison: comparison.price_comparison,
      colour_comparison: comparison.colour_comparison,
      style_comparison: comparison.style_comparison,
      versatility_comparison: comparison.versatility_comparison,
      wardrobe_compatibility_comparison: comparison.wardrobe_compatibility_comparison,
      preferences_comparison: comparison.preferences_comparison,
      item_notes: comparison.item_notes,
      limitations: comparison.limitations,
      model_used: modelUsed,
    });

    return NextResponse.json({ comparison: saved }, { status: 201 });
  } catch (err) {
    if (err instanceof AiServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to compare products.' },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  const id = request.nextUrl.searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'Comparison id is required.' }, { status: 400 });
  }

  try {
    await deleteProductComparison(auth.supabase, auth.user.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete comparison.' },
      { status: 404 },
    );
  }
}
