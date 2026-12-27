import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { stylistChatRequestSchema } from '@/lib/schemas';
import type { ConfidenceLevel, RecommendationType } from '@/lib/types';
import { isGeminiConfigured } from '@/server/ai/geminiConfig';
import { buildStylistContext } from '@/server/ai/promptContext';
import { AiServiceError, chatWithStylistGemini } from '@/server/ai/stylistService';
import {
  authErrorResponse,
  ensureOwnerProfile,
  requireAuthenticatedOwner,
} from '@/server/auth/requireOwner';
import {
  appendStylistMessages,
  clearStylistMessages,
  getProfileBundle,
  listAppearanceAnalyses,
  listOwnedClothing,
  listProducts,
  listStyleDiscoveryDirections,
  listStyleRecommendations,
  listStylistMessages,
  listVisualDiscoveryReactions,
  saveStyleRecommendations,
} from '@/server/db/supabaseRepo';

export async function GET(request: NextRequest) {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  const sessionId = request.nextUrl.searchParams.get('sessionId') ?? undefined;
  try {
    const [messages, recommendations] = await Promise.all([
      listStylistMessages(auth.supabase, auth.user.id, sessionId, { mode: 'stylist' }),
      listStyleRecommendations(auth.supabase, auth.user.id),
    ]);
    return NextResponse.json({ messages, recommendations });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load stylist session.' },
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
          'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY to .env.local to chat with AI Personal Stylist.',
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

  const parsed = stylistChatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid chat message.' },
      { status: 400 },
    );
  }

  const sessionId = parsed.data.sessionId ?? crypto.randomUUID();

  try {
    await ensureOwnerProfile(auth.supabase, auth.user);
    const [
      profileBundle,
      analyses,
      products,
      owned,
      recommendations,
      history,
      directions,
    ] = await Promise.all([
      getProfileBundle(auth.supabase, auth.user.id),
      listAppearanceAnalyses(auth.supabase, auth.user.id),
      listProducts(auth.supabase, auth.user.id),
      listOwnedClothing(auth.supabase, auth.user.id),
      listStyleRecommendations(auth.supabase, auth.user.id),
      listStylistMessages(auth.supabase, auth.user.id, sessionId, { mode: 'stylist' }),
      listStyleDiscoveryDirections(auth.supabase, auth.user.id).catch(() => []),
    ]);

    const visualReactions = await listVisualDiscoveryReactions(
      auth.supabase,
      auth.user.id,
      profileBundle.profile,
    ).catch(() => []);

    const shareProducts =
      profileBundle.profile?.privacy_settings?.share_products_with_ai !== false;
    const shareWardrobe =
      profileBundle.profile?.privacy_settings?.share_wardrobe_with_ai === true;

    if (parsed.data.focusProductId && !shareProducts) {
      return NextResponse.json(
        {
          error:
            'Saved Discover product sharing is currently disabled in your Privacy Settings. Enable it before evaluating a saved product.',
        },
        { status: 403 },
      );
    }

    if (parsed.data.focusOwnedId && !shareWardrobe) {
      return NextResponse.json(
        {
          error:
            'Owned wardrobe sharing is currently disabled in your Privacy Settings. Enable it before styling a specific closet piece.',
        },
        { status: 403 },
      );
    }

    const focusProduct =
      parsed.data.focusProductId && shareProducts
        ? products.find((p) => p.id === parsed.data.focusProductId) ?? null
        : null;

    const focusOwned =
      parsed.data.focusOwnedId && shareWardrobe
        ? owned.find((o) => o.id === parsed.data.focusOwnedId) ?? null
        : null;

    const context = buildStylistContext({
      profile: profileBundle.profile,
      stylePreferences: profileBundle.style_preferences,
      appearanceAnalyses: analyses,
      products,
      ownedClothing: owned,
      feedbackHistory: recommendations,
      focusProduct,
      focusOwned,
      visualReactions,
      styleDirections: directions,
    });

    const { modelUsed, result } = await chatWithStylistGemini({
      context,
      history,
      userMessage: parsed.data.message,
      focusProduct,
      focusOwned,
    });

    const savedRecs = await saveStyleRecommendations(
      auth.supabase,
      auth.user.id,
      result.recommendations.map((rec) => ({
        source: 'stylist_chat' as const,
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

    const insertedMessages = await appendStylistMessages(auth.supabase, auth.user.id, [
      {
        session_id: sessionId,
        role: 'user',
        content: parsed.data.message,
        referenced_product_ids: focusProduct ? [focusProduct.id] : [],
        referenced_owned_ids: focusOwned ? [focusOwned.id] : [],
        recommendation_ids: [],
        model_used: '',
      },
      {
        session_id: sessionId,
        role: 'assistant',
        content: result.clarification_needed
          ? `${result.reply}\n\nNote on missing info: ${result.clarification_needed}`
          : result.reply,
        referenced_product_ids: result.referenced_product_ids,
        referenced_owned_ids: result.referenced_owned_ids,
        recommendation_ids: savedRecs.map((r) => r.id),
        model_used: modelUsed,
      },
    ]);

    return NextResponse.json({
      sessionId,
      messages: insertedMessages,
      newRecommendations: savedRecs,
      missing_signals: context.missingSignals,
    });
  } catch (err) {
    if (err instanceof AiServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to reach AI Stylist.' },
      { status: 500 },
    );
  }
}

export async function DELETE() {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  try {
    await clearStylistMessages(auth.supabase, auth.user.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to clear chat history.' },
      { status: 500 },
    );
  }
}
