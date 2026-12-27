import { NextRequest, NextResponse } from 'next/server';
import {
  BEGINNER_FIT_CHOICES,
  BEGINNER_OCCASION_CHOICES,
  PRODUCT_CATEGORIES,
} from '@/lib/constants';
import {
  styleDirectionActionSchema,
  styleDiscoveryRequestSchema,
} from '@/lib/schemas';
import type {
  AppearanceAnalysisRecord,
  PreferenceProvenanceMap,
} from '@/lib/types';
import { isGeminiConfigured } from '@/server/ai/geminiConfig';
import { buildStylistContext } from '@/server/ai/promptContext';
import {
  AiServiceError,
  discoverBeginnerStyleWithGemini,
  type GeminiInlinePhotoInput,
} from '@/server/ai/stylistService';
import {
  authErrorResponse,
  ensureOwnerProfile,
  requireAuthenticatedOwner,
} from '@/server/auth/requireOwner';
import {
  applyStyleDirectionDecision,
  createAppearanceAnalysis,
  downloadPrivatePhotosBase64,
  getProfileBundle,
  listAppearanceAnalyses,
  listOwnedClothing,
  listProducts,
  listStyleDiscoveryDirections,
  listStyleRecommendations,
  listVisualDiscoveryReactions,
  saveStyleDiscoveryDirections,
  updateProfileBundle,
} from '@/server/db/supabaseRepo';

function mergeWithProvenance(
  existing: string[],
  userPicked: string[],
  aiSuggested: string[],
  provenanceRecord: Record<string, 'confirmed' | 'ai_suggested'> = {},
): { values: string[]; provenance: Record<string, 'confirmed' | 'ai_suggested'> } {
  const prov: Record<string, 'confirmed' | 'ai_suggested'> = { ...provenanceRecord };
  const merged = new Set<string>(existing);

  for (const item of userPicked) {
    const clean = item.trim();
    if (!clean) continue;
    merged.add(clean);
    prov[clean] = 'confirmed';
  }

  for (const item of aiSuggested) {
    const clean = item.trim();
    if (!clean) continue;
    if (!merged.has(clean)) {
      merged.add(clean);
      if (prov[clean] !== 'confirmed') {
        prov[clean] = 'ai_suggested';
      }
    }
  }

  return {
    values: Array.from(merged),
    provenance: prov,
  };
}

export async function GET() {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  try {
    const [bundle, directions, analyses] = await Promise.all([
      getProfileBundle(auth.supabase, auth.user.id),
      listStyleDiscoveryDirections(auth.supabase, auth.user.id).catch(() => []),
      listAppearanceAnalyses(auth.supabase, auth.user.id).catch(() => []),
    ]);
    return NextResponse.json({ bundle, directions, analyses });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load discovery state.' },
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
          'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY to .env.local to discover style directions.',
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

  const parsed = styleDiscoveryRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid onboarding submission.' },
      { status: 400 },
    );
  }

  try {
    await ensureOwnerProfile(auth.supabase, auth.user);
    const [profileBundle, analyses, products, owned, feedbackHistory, existingDirections] =
      await Promise.all([
        getProfileBundle(auth.supabase, auth.user.id),
        listAppearanceAnalyses(auth.supabase, auth.user.id).catch(() => []),
        listProducts(auth.supabase, auth.user.id),
        listOwnedClothing(auth.supabase, auth.user.id),
        listStyleRecommendations(auth.supabase, auth.user.id).catch(() => []),
        listStyleDiscoveryDirections(auth.supabase, auth.user.id).catch(() => []),
      ]);
    const visualReactions = await listVisualDiscoveryReactions(
      auth.supabase,
      auth.user.id,
      profileBundle.profile,
    ).catch(() => []);

    let photos: GeminiInlinePhotoInput[] = [];
    if (parsed.data.usePhotos && parsed.data.photoIds.length > 0) {
      if (profileBundle.profile?.privacy_settings?.share_photos_with_ai !== true) {
        return NextResponse.json(
          {
            error:
              'Please turn on photo analysis permission before including private photos in Discover My Style.',
          },
          { status: 403 },
        );
      }
      photos = await downloadPrivatePhotosBase64(
        auth.supabase,
        auth.user.id,
        parsed.data.photoIds,
      );
    }

    const context = buildStylistContext({
      profile: profileBundle.profile,
      stylePreferences: profileBundle.style_preferences,
      appearanceAnalyses: analyses,
      products,
      ownedClothing: owned,
      feedbackHistory,
      visualReactions:
        parsed.data.onboardingAnswers.visual_reactions ?? visualReactions,
      styleDirections: existingDirections,
    });

    const budgetLabel =
      parsed.data.budgetMaxItem != null
        ? `Up to ${parsed.data.budgetCurrency}${parsed.data.budgetMaxItem.toLocaleString()} per garment${
            parsed.data.budgetMonthly != null
              ? ` (${parsed.data.budgetCurrency}${parsed.data.budgetMonthly.toLocaleString()} / month)`
              : ''
          }`
        : parsed.data.onboardingAnswers.budget_tier || 'Flexible / not set yet';

    const { modelUsed, discovery } = await discoverBeginnerStyleWithGemini({
      context,
      onboardingAnswers: parsed.data.onboardingAnswers,
      visualReactions:
        parsed.data.onboardingAnswers.visual_reactions ?? visualReactions,
      photos,
      budgetLabel,
      skipToAi: parsed.data.skipToAi,
      requestAlternatives: parsed.data.requestAlternatives,
    });

    let savedAnalysis: AppearanceAnalysisRecord | null = null;
    const obs = discovery.photo_observations;
    const hasPhotoObservations =
      photos.length > 0 &&
      (obs.visible_clothing_preferences.length > 0 ||
        obs.general_appearance_observations.length > 0 ||
        obs.visible_proportions.length > 0);

    if (hasPhotoObservations) {
      savedAnalysis = await createAppearanceAnalysis(auth.supabase, auth.user.id, {
        source_photo_ids: photos.map((p) => p.id),
        model_used: modelUsed,
        visible_clothing_preferences: obs.visible_clothing_preferences,
        general_appearance_observations: obs.general_appearance_observations,
        visible_proportions: obs.visible_proportions,
        colours_to_experiment: discovery.suggested_initial_preferences.colours,
        silhouettes_to_explore: discovery.suggested_initial_preferences.fits,
        suitable_aesthetics: discovery.suggested_initial_preferences.aesthetics,
        reasoning: discovery.welcome_note,
        limitations: obs.limitations,
      });
    }

    // Populate user-confirmed choices + clearly separated AI-suggested initial preferences
    const existingProfile = profileBundle.profile;
    const existingProv = (existingProfile?.preference_provenance ?? {}) as PreferenceProvenanceMap;

    const userOccasions = parsed.data.onboardingAnswers.occasions.map(
      (o) => BEGINNER_OCCASION_CHOICES.find((c) => c.id === o || c.mappedOccasion === o)?.mappedOccasion ?? o,
    );
    const userFits = parsed.data.onboardingAnswers.fit_feels.map(
      (f) => BEGINNER_FIT_CHOICES.find((c) => c.id === f || c.mappedFit === f)?.mappedFit ?? f,
    );

    const aestheticsMerged = mergeWithProvenance(
      profileBundle.style_preferences.map((s) => s.aesthetic),
      [],
      discovery.suggested_initial_preferences.aesthetics,
      existingProv.aesthetics,
    );
    const coloursMerged = mergeWithProvenance(
      existingProfile?.preferred_colours ?? [],
      parsed.data.onboardingAnswers.liked_colours,
      discovery.suggested_initial_preferences.colours,
      existingProv.colours,
    );
    const fitsMerged = mergeWithProvenance(
      existingProfile?.fit_preferences ?? [],
      userFits,
      discovery.suggested_initial_preferences.fits,
      existingProv.fits,
    );
    const occasionsMerged = mergeWithProvenance(
      existingProfile?.preferred_occasions ?? [],
      userOccasions,
      discovery.suggested_initial_preferences.occasions,
      existingProv.occasions,
    );
    const validSuggestedCategories = discovery.suggested_initial_preferences.categories.filter((c) =>
      PRODUCT_CATEGORIES.includes(c as (typeof PRODUCT_CATEGORIES)[number]),
    );
    const categoriesMerged = mergeWithProvenance(
      existingProfile?.favourite_categories ?? [],
      [],
      validSuggestedCategories.length > 0
        ? validSuggestedCategories
        : discovery.suggested_initial_preferences.categories,
      existingProv.categories,
    );

    const nextDisliked = Array.from(
      new Set([
        ...(existingProfile?.disliked_styles ?? []),
        ...parsed.data.onboardingAnswers.disliked_colours_or_styles,
      ]),
    );

    const nextBundle = parsed.data.saveAnswersToProfile
      ? await updateProfileBundle(auth.supabase, auth.user.id, auth.email, {
          name: existingProfile?.name || 'Owner',
          height: existingProfile?.height ?? '',
          weight: existingProfile?.weight ?? null,
          chest: existingProfile?.chest ?? null,
          waist: existingProfile?.waist ?? null,
          shoulders: existingProfile?.shoulders ?? null,
          inseam: existingProfile?.inseam ?? null,
          collar: existingProfile?.collar ?? null,
          preferred_sizes: existingProfile?.preferred_sizes ?? {},
          skin_tone: existingProfile?.skin_tone ?? '',
          preferred_colours: coloursMerged.values,
          shopping_budget_currency:
            parsed.data.budgetCurrency ||
            existingProfile?.shopping_budget_currency ||
            '₹',
          shopping_budget_max_item:
            parsed.data.budgetMaxItem ?? existingProfile?.shopping_budget_max_item ?? null,
          shopping_budget_monthly:
            parsed.data.budgetMonthly ?? existingProfile?.shopping_budget_monthly ?? null,
          preferred_brands: existingProfile?.preferred_brands ?? [],
          fit_preferences: fitsMerged.values,
          favourite_categories: categoriesMerged.values,
          preferred_occasions: occasionsMerged.values,
          disliked_styles: nextDisliked,
          style_notes:
            parsed.data.onboardingAnswers.daily_lifestyle_note.trim() ||
            existingProfile?.style_notes ||
            '',
          tryon_monthly_budget: existingProfile?.tryon_monthly_budget,
          tryon_max_resolution: existingProfile?.tryon_max_resolution,
          onboarding_answers: {
            ...parsed.data.onboardingAnswers,
            completed_at: new Date().toISOString(),
          },
          preference_provenance: {
            aesthetics: aestheticsMerged.provenance,
            colours: coloursMerged.provenance,
            fits: fitsMerged.provenance,
            occasions: occasionsMerged.provenance,
            categories: categoriesMerged.provenance,
          },
          privacy_settings: existingProfile?.privacy_settings ?? {
            share_photos_with_ai: false,
            share_wardrobe_with_ai: false,
            share_products_with_ai: true,
            share_photos_with_tryon: false,
          },
          aesthetics: aestheticsMerged.values,
        })
      : profileBundle;

    const directions = await saveStyleDiscoveryDirections(
      auth.supabase,
      auth.user.id,
      {
        directions: discovery.style_directions,
        occasions: occasionsMerged.values,
        sourceAnalysisId: savedAnalysis?.id ?? null,
        modelUsed,
      },
    );

    return NextResponse.json(
      {
        discovery,
        directions,
        savedAnalysis,
        bundle: nextBundle,
      },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof AiServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to discover style directions.' },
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

  const parsed = styleDirectionActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid style direction update.' },
      { status: 400 },
    );
  }

  try {
    await ensureOwnerProfile(auth.supabase, auth.user);
    const result = await applyStyleDirectionDecision(
      auth.supabase,
      auth.user.id,
      auth.email,
      parsed.data,
    );
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Could not update style direction.' },
      { status: 400 },
    );
  }
}
