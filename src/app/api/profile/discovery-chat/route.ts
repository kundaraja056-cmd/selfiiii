import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  BEGINNER_FIT_CHOICES,
  CONVERSATIONAL_DISCOVERY_TOPICS,
  computeCoveredDiscoveryTopics,
} from '@/lib/constants';
import { discoveryChatTurnRequestSchema } from '@/lib/schemas';
import type { PreferenceProvenanceMap } from '@/lib/types';
import { isGeminiConfigured } from '@/server/ai/geminiConfig';
import { buildStylistContext } from '@/server/ai/promptContext';
import {
  AiServiceError,
  conductConversationalDiscoveryTurn,
} from '@/server/ai/stylistService';
import {
  authErrorResponse,
  ensureOwnerProfile,
  requireAuthenticatedOwner,
} from '@/server/auth/requireOwner';
import {
  appendStylistMessages,
  getProfileBundle,
  listAppearanceAnalyses,
  listOwnedClothing,
  listProducts,
  listStyleDiscoveryDirections,
  listStyleRecommendations,
  listStylistMessages,
  listVisualDiscoveryReactions,
  updateProfileBundle,
} from '@/server/db/supabaseRepo';

export async function GET() {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  try {
    const bundle = await getProfileBundle(auth.supabase, auth.user.id);
    const sessionId = bundle.profile?.onboarding_answers?.discovery_session_id ?? undefined;
    const messages = await listStylistMessages(auth.supabase, auth.user.id, sessionId, {
      mode: 'discovery',
    });
    const covered = computeCoveredDiscoveryTopics(bundle.profile, messages);

    return NextResponse.json({
      sessionId: sessionId ?? messages[0]?.session_id ?? null,
      messages,
      answeredTopics: covered.answered,
      skippedTopics: covered.skipped,
      topics: CONVERSATIONAL_DISCOVERY_TOPICS,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load discovery conversation.' },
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
          'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in .env.local to use Conversational Discovery.',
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

  const parsed = discoveryChatTurnRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid discovery chat request.' },
      { status: 400 },
    );
  }

  if (parsed.data.action === 'reply' && !parsed.data.message.trim()) {
    return NextResponse.json({ error: 'Enter a reply or tap Skip Question.' }, { status: 400 });
  }

  try {
    await ensureOwnerProfile(auth.supabase, auth.user);
    const [profileBundle, analyses, products, owned, recs, directions] = await Promise.all([
      getProfileBundle(auth.supabase, auth.user.id),
      listAppearanceAnalyses(auth.supabase, auth.user.id).catch(() => []),
      listProducts(auth.supabase, auth.user.id).catch(() => []),
      listOwnedClothing(auth.supabase, auth.user.id).catch(() => []),
      listStyleRecommendations(auth.supabase, auth.user.id).catch(() => []),
      listStyleDiscoveryDirections(auth.supabase, auth.user.id).catch(() => []),
    ]);

    const sessionId =
      parsed.data.sessionId ??
      profileBundle.profile?.onboarding_answers?.discovery_session_id ??
      crypto.randomUUID();

    const [history, visualReactions] = await Promise.all([
      listStylistMessages(auth.supabase, auth.user.id, sessionId, { mode: 'discovery' }),
      listVisualDiscoveryReactions(auth.supabase, auth.user.id, profileBundle.profile).catch(
        () => [],
      ),
    ]);

    const covered = computeCoveredDiscoveryTopics(profileBundle.profile, history);
    const context = buildStylistContext({
      profile: profileBundle.profile,
      stylePreferences: profileBundle.style_preferences,
      appearanceAnalyses: analyses,
      products,
      ownedClothing: owned,
      feedbackHistory: recs,
      visualReactions,
      styleDirections: directions,
    });

    const { modelUsed, turn } = await conductConversationalDiscoveryTurn({
      context,
      history,
      userMessage: parsed.data.message,
      action: parsed.data.action,
      skipTopicId: parsed.data.skipTopicId,
      answeredTopics: covered.answered,
      skippedTopics: covered.skipped,
    });

    const assistantDisplay = [
      turn.stylist_message,
      turn.plain_explanation_note ? `(${turn.plain_explanation_note})` : '',
      turn.next_question || '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const messagesToAppend =
      parsed.data.action === 'start'
        ? [
            {
              session_id: sessionId,
              role: 'assistant' as const,
              content: assistantDisplay,
              referenced_product_ids: [],
              referenced_owned_ids: [],
              recommendation_ids: [],
              model_used: `discovery:${modelUsed}`,
            },
          ]
        : [
            {
              session_id: sessionId,
              role: 'user' as const,
              content:
                parsed.data.action === 'skip'
                  ? `Skipped question (${parsed.data.skipTopicId || 'current'})`
                  : parsed.data.message,
              referenced_product_ids: [],
              referenced_owned_ids: [],
              recommendation_ids: [],
              model_used: 'discovery:user',
            },
            {
              session_id: sessionId,
              role: 'assistant' as const,
              content: assistantDisplay,
              referenced_product_ids: [],
              referenced_owned_ids: [],
              recommendation_ids: [],
              model_used: `discovery:${modelUsed}`,
            },
          ];

    const appended = await appendStylistMessages(auth.supabase, auth.user.id, messagesToAppend);

    // Update learned answers safely (new AI extractions stay marked 'ai_suggested' until confirmed)
    const p = profileBundle.profile;
    const prevProv = (p?.preference_provenance ?? {}) as PreferenceProvenanceMap;
    const ext = turn.extracted_suggestions;

    const addAiSuggestions = (
      existing: string[],
      incoming: string[],
      provMap: Record<string, 'confirmed' | 'ai_suggested'> = {},
    ) => {
      const nextProv = { ...provMap };
      const set = new Set(existing);
      for (const item of incoming) {
        const clean = item.trim();
        if (!clean) continue;
        if (!set.has(clean)) {
          set.add(clean);
          if (nextProv[clean] !== 'confirmed') nextProv[clean] = 'ai_suggested';
        }
      }
      return { values: Array.from(set), prov: nextProv };
    };

    const mappedExtractedFits = ext.fit_feels.map(
      (f) => BEGINNER_FIT_CHOICES.find((c) => c.id === f || c.mappedFit === f)?.mappedFit ?? f,
    );

    const occasionsMerged = addAiSuggestions(
      p?.preferred_occasions ?? [],
      ext.occasions,
      prevProv.occasions,
    );
    const fitsMerged = addAiSuggestions(
      p?.fit_preferences ?? [],
      mappedExtractedFits,
      prevProv.fits,
    );
    const coloursMerged = addAiSuggestions(
      p?.preferred_colours ?? [],
      ext.liked_colours,
      prevProv.colours,
    );

    const nextAnswered = Array.from(
      new Set([
        ...covered.answered,
        ...(turn.answered_topic_id ? [turn.answered_topic_id] : []),
      ]),
    );
    const nextSkipped = Array.from(
      new Set([
        ...covered.skipped,
        ...(parsed.data.action === 'skip' && parsed.data.skipTopicId
          ? [parsed.data.skipTopicId]
          : []),
      ]),
    );

    const prevAnswers = p?.onboarding_answers ?? {
      occasions: [],
      fit_feels: [],
      liked_colours: [],
      disliked_colours_or_styles: [],
      impression_goals: [],
      budget_tier: '',
      daily_lifestyle_note: '',
      skipped_questions: [],
    };

    const nextBundle = await updateProfileBundle(auth.supabase, auth.user.id, auth.email, {
      name: p?.name || 'Owner',
      height: p?.height ?? '',
      weight: p?.weight ?? null,
      chest: p?.chest ?? null,
      waist: p?.waist ?? null,
      shoulders: p?.shoulders ?? null,
      inseam: p?.inseam ?? null,
      collar: p?.collar ?? null,
      preferred_sizes: p?.preferred_sizes ?? {},
      skin_tone: p?.skin_tone ?? '',
      preferred_colours: coloursMerged.values,
      shopping_budget_currency: p?.shopping_budget_currency ?? '₹',
      shopping_budget_max_item: ext.budget_max_item ?? p?.shopping_budget_max_item ?? null,
      shopping_budget_monthly: ext.budget_monthly ?? p?.shopping_budget_monthly ?? null,
      preferred_brands: p?.preferred_brands ?? [],
      fit_preferences: fitsMerged.values,
      favourite_categories: p?.favourite_categories ?? [],
      preferred_occasions: occasionsMerged.values,
      disliked_styles: Array.from(
        new Set([...(p?.disliked_styles ?? []), ...ext.disliked_colours_or_styles]),
      ),
      style_notes: ext.daily_lifestyle_note || p?.style_notes || '',
      tryon_monthly_budget: p?.tryon_monthly_budget,
      tryon_max_resolution: p?.tryon_max_resolution,
      onboarding_answers: {
        ...prevAnswers,
        occasions: occasionsMerged.values,
        fit_feels: fitsMerged.values,
        liked_colours: coloursMerged.values,
        disliked_colours_or_styles: Array.from(
          new Set([
            ...(prevAnswers.disliked_colours_or_styles ?? []),
            ...ext.disliked_colours_or_styles,
          ]),
        ),
        impression_goals: Array.from(
          new Set([...(prevAnswers.impression_goals ?? []), ...ext.impression_goals]),
        ),
        daily_lifestyle_note:
          ext.daily_lifestyle_note || prevAnswers.daily_lifestyle_note || '',
        current_habits: ext.current_habits || prevAnswers.current_habits || '',
        inspirations_note: ext.inspirations_note || prevAnswers.inspirations_note || '',
        answered_topics: nextAnswered,
        skipped_topics: nextSkipped,
        discovery_session_id: sessionId,
        visual_reactions: visualReactions,
      },
      preference_provenance: {
        ...prevProv,
        occasions: occasionsMerged.prov,
        fits: fitsMerged.prov,
        colours: coloursMerged.prov,
      },
      privacy_settings: p?.privacy_settings ?? {
        share_photos_with_ai: false,
        share_wardrobe_with_ai: false,
        share_products_with_ai: true,
        share_photos_with_tryon: false,
      },
      aesthetics: profileBundle.style_preferences.map((s) => s.aesthetic),
    });

    return NextResponse.json({
      sessionId,
      messages: appended,
      turn,
      answeredTopics: nextAnswered,
      skippedTopics: nextSkipped,
      bundle: nextBundle,
    });
  } catch (err) {
    if (err instanceof AiServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Discovery chat failed.' },
      { status: 500 },
    );
  }
}
