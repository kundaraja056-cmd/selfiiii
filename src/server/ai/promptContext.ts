import type {
  AppearanceAnalysisRecord,
  OwnedClothingRecord,
  ProductRecord,
  ProfileRecord,
  StyleDirectionRecord,
  StylePreferenceRecord,
  StyleRecommendationRecord,
  VisualDiscoveryReaction,
} from '@/lib/types';

export interface BuildStylistContextInput {
  profile: ProfileRecord | null;
  stylePreferences: StylePreferenceRecord[];
  appearanceAnalyses: AppearanceAnalysisRecord[];
  products: ProductRecord[];
  ownedClothing: OwnedClothingRecord[];
  feedbackHistory: StyleRecommendationRecord[];
  focusProduct?: ProductRecord | null;
  focusOwned?: OwnedClothingRecord | null;
  visualReactions?: VisualDiscoveryReaction[];
  styleDirections?: StyleDirectionRecord[];
}

export interface BuiltStylistContext {
  contextObject: Record<string, unknown>;
  contextJson: string;
  validProductIds: Set<string>;
  validOwnedIds: Set<string>;
  missingSignals: string[];
}

export function buildStylistContext(
  input: BuildStylistContextInput,
): BuiltStylistContext {
  const { profile, stylePreferences, appearanceAnalyses, products, ownedClothing, feedbackHistory } =
    input;

  const shareWardrobe = profile?.privacy_settings?.share_wardrobe_with_ai === true;
  const shareProducts = profile?.privacy_settings?.share_products_with_ai !== false;

  // Prefer the most recent owner-confirmed analysis; fall back to newest draft if none confirmed.
  const latestAnalysis =
    appearanceAnalyses.find((a) => a.owner_confirmed) ?? appearanceAnalyses[0] ?? null;

  const sharedProducts = shareProducts ? products.slice(0, 60) : [];
  const sharedOwned = shareWardrobe ? ownedClothing.slice(0, 60) : [];

  const validProductIds = new Set(sharedProducts.map((p) => p.id));
  const validOwnedIds = new Set(sharedOwned.map((o) => o.id));

  const missingSignals: string[] = [];
  if (!profile?.name) missingSignals.push('owner display name');
  if (!profile?.height) missingSignals.push('height');
  const hasAnySize = Boolean(
    profile?.preferred_sizes?.top ||
      profile?.preferred_sizes?.bottom ||
      profile?.preferred_sizes?.shoes ||
      profile?.preferred_sizes?.jacket,
  );
  if (!hasAnySize) missingSignals.push('clothing sizes');
  if (stylePreferences.length === 0) missingSignals.push('preferred aesthetics');
  if (!profile?.preferred_colours?.length) missingSignals.push('preferred colours');
  if (!profile?.fit_preferences?.length) missingSignals.push('clothing fit preferences');
  if (!profile?.preferred_occasions?.length) missingSignals.push('preferred occasions');
  if (profile?.shopping_budget_max_item == null) missingSignals.push('per-item budget');
  if (!shareWardrobe) {
    missingSignals.push('owned wardrobe sharing disabled in Privacy Settings');
  } else if (ownedClothing.length === 0) {
    missingSignals.push('owned wardrobe items');
  }
  if (!shareProducts) {
    missingSignals.push('saved Discover products sharing disabled in Privacy Settings');
  } else if (products.length === 0) {
    missingSignals.push('saved Discover products');
  }

  const positiveFeedback = feedbackHistory
    .filter((r) => r.feedback_status === 'liked' || r.feedback_status === 'saved')
    .slice(0, 15)
    .map((r) => ({
      title: r.title,
      status: r.feedback_status,
      category: r.category,
      occasion: r.occasion,
      aesthetic: r.aesthetic,
      colours: r.suggested_colours,
      note: r.feedback_note || undefined,
    }));

  const negativeFeedback = feedbackHistory
    .filter((r) => r.feedback_status === 'disliked' || r.feedback_status === 'rejected')
    .slice(0, 15)
    .map((r) => ({
      title: r.title,
      status: r.feedback_status,
      category: r.category,
      occasion: r.occasion,
      aesthetic: r.aesthetic,
      colours: r.suggested_colours,
      note: r.feedback_note || undefined,
    }));

  const contextObject: Record<string, unknown> = {
    privacy_permissions: {
      wardrobe_shared: shareWardrobe,
      saved_products_shared: shareProducts,
      raw_photos_attached: false,
    },
    missing_profile_information: missingSignals,
    owner_style_profile: profile
      ? {
          name: profile.name || 'Owner',
          height_user_entered: profile.height || null,
          skin_tone_user_selected: profile.skin_tone || null,
          user_entered_sizes: profile.preferred_sizes ?? {},
          preferred_aesthetics: stylePreferences.map((s) => s.aesthetic),
          preferred_colours: profile.preferred_colours ?? [],
          fit_preferences: profile.fit_preferences ?? [],
          favourite_categories: profile.favourite_categories ?? [],
          preferred_occasions: profile.preferred_occasions ?? [],
          disliked_styles: profile.disliked_styles ?? [],
          style_notes: profile.style_notes || '',
          preferred_brands: profile.preferred_brands ?? [],
          beginner_onboarding_context: profile.onboarding_answers ?? null,
          preference_provenance: profile.preference_provenance ?? null,
          aesthetic_sources: stylePreferences.map((s) => ({
            aesthetic: s.aesthetic,
            source: s.notes === 'ai_suggested' ? 'ai_suggested' : 'confirmed',
          })),
          shopping_budget: {
            currency: profile.shopping_budget_currency,
            max_per_item: profile.shopping_budget_max_item,
            monthly_target: profile.shopping_budget_monthly,
          },
        }
      : null,
    latest_appearance_analysis: latestAnalysis
      ? {
          owner_confirmed: latestAnalysis.owner_confirmed,
          owner_corrections: latestAnalysis.owner_corrections || null,
          visible_clothing_preferences: latestAnalysis.visible_clothing_preferences,
          general_appearance_observations: latestAnalysis.general_appearance_observations,
          visible_proportions: latestAnalysis.visible_proportions,
          colours_to_experiment: latestAnalysis.colours_to_experiment,
          silhouettes_to_explore: latestAnalysis.silhouettes_to_explore,
          suitable_aesthetics: latestAnalysis.suitable_aesthetics,
        }
      : null,
    saved_discover_products: sharedProducts.map((p) => ({
      id: p.id,
      name: p.name,
      brand: p.brand || p.platform,
      category: p.category,
      colour: p.colour,
      price: p.price,
      currency: p.currency,
      size: p.size || null,
      description: p.description.slice(0, 220),
      is_favourite: p.is_favourite,
      is_inspiration: p.is_inspiration,
    })),
    owned_wardrobe_items: sharedOwned.map((o) => ({
      id: o.id,
      name: o.name,
      category: o.category,
      colour: o.colour,
      brand: o.brand || null,
      size: o.size || null,
      laundry_status: o.laundry_status,
      notes: o.notes.slice(0, 140),
    })),
    focus_product_for_evaluation:
      input.focusProduct && shareProducts
        ? {
            id: input.focusProduct.id,
            name: input.focusProduct.name,
            brand: input.focusProduct.brand || input.focusProduct.platform,
            category: input.focusProduct.category,
            colour: input.focusProduct.colour,
            price: input.focusProduct.price,
            currency: input.focusProduct.currency,
            size: input.focusProduct.size,
            description: input.focusProduct.description,
          }
        : null,
    focus_owned_garment_to_style:
      input.focusOwned && shareWardrobe
        ? {
            id: input.focusOwned.id,
            name: input.focusOwned.name,
            category: input.focusOwned.category,
            colour: input.focusOwned.colour,
            brand: input.focusOwned.brand || null,
            size: input.focusOwned.size || null,
            laundry_status: input.focusOwned.laundry_status,
            notes: input.focusOwned.notes,
          }
        : null,
    visual_discovery_reactions: (input.visualReactions ?? []).map((v) => ({
      title: v.title,
      style_tag: v.style_tag,
      reaction: v.reaction,
      colours: v.colours,
      fit_label: v.fit_label,
    })),
    style_directions_history: (input.styleDirections ?? []).slice(0, 8).map((d) => ({
      title: d.title,
      aesthetic: d.aesthetic,
      status: d.status,
      colours: d.modified_colours.length > 0 ? d.modified_colours : d.recommended_colours,
      fit: d.modified_fit || d.fit_suggestion,
      user_feedback_note: d.user_feedback_note || undefined,
    })),
    feedback_history_context: {
      note: 'Contextual signals from owner feedback (never used for model training).',
      liked_or_saved: positiveFeedback,
      disliked_or_rejected: negativeFeedback,
    },
  };

  return {
    contextObject,
    contextJson: JSON.stringify(contextObject),
    validProductIds,
    validOwnedIds,
    missingSignals,
  };
}
