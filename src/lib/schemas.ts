import { z } from 'zod';
import {
  FEEDBACK_STATUSES,
  LAUNDRY_STATUSES,
  PRODUCT_CATEGORIES,
} from './constants';

export const clothingCategorySchema = z.enum(
  PRODUCT_CATEGORIES as unknown as [string, ...string[]],
);

export const laundryStatusSchema = z.enum(
  LAUNDRY_STATUSES as unknown as [string, ...string[]],
);

export const feedbackStatusSchema = z.enum(
  FEEDBACK_STATUSES as unknown as [string, ...string[]],
);

export const profilePhotoTypeSchema = z.enum([
  'profile',
  'full_body',
  'front',
  'side',
  'other',
]);

export const magicLinkSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
});

export const preferenceSourceSchema = z.enum(['confirmed', 'ai_suggested']);

export const preferenceProvenanceMapSchema = z.object({
  aesthetics: z.record(preferenceSourceSchema).optional(),
  colours: z.record(preferenceSourceSchema).optional(),
  fits: z.record(preferenceSourceSchema).optional(),
  occasions: z.record(preferenceSourceSchema).optional(),
  categories: z.record(preferenceSourceSchema).optional(),
});

export const visualReactionTypeSchema = z.enum(['love', 'dislike', 'similar', 'unsure']);

export const visualDiscoveryReactionSchema = z.object({
  card_id: z.string().trim().min(1).max(120),
  title: z.string().trim().min(1).max(140),
  style_tag: z.string().trim().min(1).max(80),
  reaction: visualReactionTypeSchema,
  colours: z.array(z.string().trim().min(1).max(40)).max(8).default([]),
  fit_label: z.string().trim().max(80).default(''),
  occasions: z.array(z.string().trim().min(1).max(80)).max(6).default([]),
  image_url: z.string().trim().max(1500).optional(),
  updated_at: z.string().optional(),
});

export const beginnerOnboardingAnswersSchema = z.object({
  occasions: z.array(z.string().trim().min(1).max(80)).default([]),
  fit_feels: z.array(z.string().trim().min(1).max(80)).default([]),
  liked_colours: z.array(z.string().trim().min(1).max(40)).default([]),
  disliked_colours_or_styles: z.array(z.string().trim().min(1).max(80)).default([]),
  impression_goals: z.array(z.string().trim().min(1).max(100)).default([]),
  budget_tier: z.string().trim().max(40).default(''),
  daily_lifestyle_note: z.string().trim().max(600).default(''),
  current_habits: z.string().trim().max(400).optional(),
  inspirations_note: z.string().trim().max(400).optional(),
  skipped_questions: z.array(z.string().trim().max(40)).default([]),
  answered_topics: z.array(z.string().trim().max(50)).optional(),
  skipped_topics: z.array(z.string().trim().max(50)).optional(),
  discovery_session_id: z.string().uuid().nullable().optional(),
  visual_reactions: z.array(visualDiscoveryReactionSchema).max(40).optional(),
  completed_at: z.string().nullable().optional(),
});

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80),
  height: z.string().trim().max(40).default(''),
  weight: z.string().trim().max(40).nullable().optional(),
  chest: z.string().trim().max(30).nullable().optional(),
  waist: z.string().trim().max(30).nullable().optional(),
  shoulders: z.string().trim().max(30).nullable().optional(),
  inseam: z.string().trim().max(30).nullable().optional(),
  collar: z.string().trim().max(30).nullable().optional(),
  preferred_sizes: z
    .object({
      top: z.string().trim().max(30).optional(),
      bottom: z.string().trim().max(30).optional(),
      shoes: z.string().trim().max(30).optional(),
      jacket: z.string().trim().max(30).optional(),
    })
    .default({}),
  skin_tone: z.string().trim().max(100).default(''),
  preferred_colours: z.array(z.string().trim().min(1).max(40)).default([]),
  shopping_budget_currency: z.string().trim().min(1).max(5).default('₹'),
  shopping_budget_max_item: z.number().nonnegative().nullable().default(null),
  shopping_budget_monthly: z.number().nonnegative().nullable().default(null),
  preferred_brands: z.array(z.string().trim().min(1).max(60)).default([]),
  fit_preferences: z.array(z.string().trim().min(1).max(60)).optional(),
  favourite_categories: z.array(z.string().trim().min(1).max(40)).optional(),
  preferred_occasions: z.array(z.string().trim().min(1).max(60)).optional(),
  disliked_styles: z.array(z.string().trim().min(1).max(80)).optional(),
  style_notes: z.string().trim().max(1000).optional(),
  privacy_settings: z
    .object({
      share_photos_with_ai: z.boolean().default(false),
      share_wardrobe_with_ai: z.boolean().default(false),
      share_products_with_ai: z.boolean().optional(),
      share_photos_with_tryon: z.boolean().optional(),
    })
    .default({ share_photos_with_ai: false, share_wardrobe_with_ai: false }),
  tryon_monthly_budget: z.number().nonnegative().max(1000).nullable().optional(),
  tryon_max_resolution: z.enum(['768', '1024', '1536']).optional(),
  onboarding_answers: beginnerOnboardingAnswersSchema.nullable().optional(),
  preference_provenance: preferenceProvenanceMapSchema.nullable().optional(),
  aesthetics: z.array(z.string().trim().min(1).max(80)).default([]),
});

export const profilePatchSchema = z
  .object({
    privacy_settings: z
      .object({
        share_photos_with_ai: z.boolean().optional(),
        share_wardrobe_with_ai: z.boolean().optional(),
        share_products_with_ai: z.boolean().optional(),
        share_photos_with_tryon: z.boolean().optional(),
      })
      .optional(),
    tryon_monthly_budget: z.number().nonnegative().max(1000).nullable().optional(),
    tryon_max_resolution: z.enum(['768', '1024', '1536']).optional(),
    add_aesthetic: z.string().trim().min(1).max(80).optional(),
    add_colour: z.string().trim().min(1).max(40).optional(),
    add_disliked_style: z.string().trim().min(1).max(80).optional(),
    confirm_preference: z
      .object({
        kind: z.enum(['aesthetics', 'colours', 'fits', 'occasions', 'categories']),
        value: z.string().trim().min(1).max(80),
      })
      .optional(),
    dismiss_preference: z
      .object({
        kind: z.enum(['aesthetics', 'colours', 'fits', 'occasions', 'categories']),
        value: z.string().trim().min(1).max(80),
      })
      .optional(),
  })
  .refine(
    (d) =>
      Boolean(
        d.privacy_settings ||
          d.tryon_monthly_budget !== undefined ||
          d.tryon_max_resolution ||
          d.add_aesthetic ||
          d.add_colour ||
          d.add_disliked_style ||
          d.confirm_preference ||
          d.dismiss_preference,
      ),
    { message: 'Provide at least one profile update field.' },
  );

export const createProductSchema = z
  .object({
    name: z.string().trim().min(1, 'Product name is required').max(140),
    image_path: z.string().trim().nullable().optional(),
    external_image_url: z.string().trim().max(1500).default(''),
    product_url: z.string().trim().max(1500).default(''),
    brand: z.string().trim().max(80).default(''),
    category: clothingCategorySchema.default('Other'),
    colour: z.string().trim().max(50).default(''),
    price: z.number().nonnegative().nullable().default(null),
    currency: z.string().trim().min(1).max(5).default('₹'),
    size: z.string().trim().max(40).default(''),
    description: z.string().trim().max(2000).default(''),
    platform: z.string().trim().max(80).default('Manual'),
    source_type: z.enum(['url', 'photo', 'screenshot', 'manual']).default('manual'),
    is_favourite: z.boolean().default(false),
    is_inspiration: z.boolean().default(false),
  })
  .refine(
    (data) => Boolean(data.image_path || data.external_image_url),
    {
      message: 'Please upload a product photograph/screenshot or provide an image URL',
      path: ['image_path'],
    },
  );

export const updateProductSchema = z.object({
  name: z.string().trim().min(1).max(140).optional(),
  image_path: z.string().trim().nullable().optional(),
  external_image_url: z.string().trim().max(1500).optional(),
  product_url: z.string().trim().max(1500).optional(),
  brand: z.string().trim().max(80).optional(),
  category: clothingCategorySchema.optional(),
  colour: z.string().trim().max(50).optional(),
  price: z.number().nonnegative().nullable().optional(),
  currency: z.string().trim().min(1).max(5).optional(),
  size: z.string().trim().max(40).optional(),
  description: z.string().trim().max(2000).optional(),
  platform: z.string().trim().max(80).optional(),
  is_favourite: z.boolean().optional(),
  is_inspiration: z.boolean().optional(),
  purchase_priority: z.enum(['high', 'medium', 'low']).optional(),
  planned_for_month: z.boolean().optional(),
});

export const createOwnedClothingSchema = z.object({
  name: z.string().trim().min(1, 'Garment name is required').max(140),
  image_path: z.string().trim().min(1, 'Clothing photograph is required'),
  category: clothingCategorySchema,
  colour: z.string().trim().max(50).default(''),
  brand: z.string().trim().max(80).default(''),
  size: z.string().trim().max(40).default(''),
  laundry_status: laundryStatusSchema.default('Clean'),
  notes: z.string().trim().max(1000).default(''),
});

export const updateOwnedClothingSchema = z.object({
  name: z.string().trim().min(1).max(140).optional(),
  image_path: z.string().trim().optional(),
  category: clothingCategorySchema.optional(),
  colour: z.string().trim().max(50).optional(),
  brand: z.string().trim().max(80).optional(),
  size: z.string().trim().max(40).optional(),
  laundry_status: laundryStatusSchema.optional(),
  notes: z.string().trim().max(1000).optional(),
  mark_worn_today: z.boolean().optional(),
});

export const createCollectionSchema = z.object({
  name: z.string().trim().min(1, 'Collection name is required').max(80),
  description: z.string().trim().max(400).default(''),
});

export const updateCollectionSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(400).optional(),
});

export const collectionItemMutationSchema = z
  .object({
    collection_id: z.string().uuid('Invalid collection id'),
    product_id: z.string().uuid().nullable().optional(),
    owned_clothing_id: z.string().uuid().nullable().optional(),
    note: z.string().trim().max(300).default(''),
  })
  .refine(
    (d) =>
      (Boolean(d.product_id) && !d.owned_clothing_id) ||
      (!d.product_id && Boolean(d.owned_clothing_id)),
    { message: 'Provide either product_id or owned_clothing_id' },
  );

export const scrapeUrlSchema = z.object({
  url: z.string().trim().url('Please enter a valid http:// or https:// URL'),
});

// =============================================================================
// PHASE 2: PERSONAL AI FASHION STYLIST SCHEMAS & STRUCTURED AI OUTPUT VALIDATORS
// =============================================================================

export const styleAnalysisRequestSchema = z.object({
  photoIds: z
    .array(z.string().uuid('Invalid photograph ID'))
    .min(1, 'Select at least 1 photograph to analyze')
    .max(4, 'Select at most 4 photographs per analysis to minimize private image transfer')
    .transform((ids) => Array.from(new Set(ids))),
  focusNotes: z.string().trim().max(400).default(''),
});

export const confirmStyleAnalysisSchema = z.object({
  analysisId: z.string().uuid('Invalid analysis ID'),
  owner_confirmed: z.boolean(),
  owner_corrections: z.string().trim().max(1000).default(''),
  visible_clothing_preferences: z.array(z.string().trim().min(1).max(180)).optional(),
  general_appearance_observations: z.array(z.string().trim().min(1).max(260)).optional(),
  visible_proportions: z.array(z.string().trim().min(1).max(220)).optional(),
  colours_to_experiment: z.array(z.string().trim().min(1).max(80)).optional(),
  silhouettes_to_explore: z.array(z.string().trim().min(1).max(180)).optional(),
  suitable_aesthetics: z.array(z.string().trim().min(1).max(80)).optional(),
});

export const stylistChatRequestSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, 'Please ask a styling question')
    .max(1500, 'Question must be under 1,500 characters'),
  sessionId: z.string().uuid().optional(),
  focusProductId: z.string().uuid().nullable().optional(),
  focusOwnedId: z.string().uuid().nullable().optional(),
});

export const generateRecommendationsRequestSchema = z.object({
  occasion: z.string().trim().max(80).default(''),
  category: z.string().trim().max(60).default(''),
  focusNotes: z.string().trim().max(500).default(''),
  count: z.number().int().min(1).max(6).default(4),
});

export const recommendationFeedbackSchema = z.object({
  feedback_status: feedbackStatusSchema,
  feedback_note: z.string().trim().max(300).optional(),
});

// Strict AI Output Validation Schemas (never trust unvalidated LLM output)
export const aiAppearanceOutputSchema = z.object({
  visible_clothing_preferences: z.array(z.string().trim().min(1)).max(8).default([]),
  general_appearance_observations: z.array(z.string().trim().min(1)).max(8).default([]),
  visible_proportions: z.array(z.string().trim().min(1)).max(6).default([]),
  colours_to_experiment: z.array(z.string().trim().min(1)).min(1).max(10),
  silhouettes_to_explore: z.array(z.string().trim().min(1)).min(1).max(8),
  suitable_aesthetics: z.array(z.string().trim().min(1)).min(1).max(8),
  reasoning: z.string().trim().min(1),
  limitations: z.string().trim().min(1),
});

export const aiRecommendationItemSchema = z.object({
  title: z.string().trim().min(1).max(160),
  recommendation_type: z
    .enum(['outfit', 'garment', 'colour', 'silhouette', 'product_eval', 'aesthetic'])
    .default('outfit'),
  category: z.string().trim().max(60).default('Other'),
  occasion: z.string().trim().max(80).default(''),
  aesthetic: z.string().trim().max(80).default(''),
  suggested_colours: z.array(z.string().trim().min(1).max(50)).max(6).default([]),
  reasoning: z.string().trim().min(1).max(1200),
  pairing_notes: z.string().trim().max(800).default(''),
  estimated_budget: z.string().trim().max(120).default(''),
  limitations: z.string().trim().max(600).default(''),
  confidence_level: z.enum(['high', 'medium', 'low']).default('medium'),
  referenced_product_ids: z.array(z.string().trim()).max(8).default([]),
  referenced_owned_ids: z.array(z.string().trim()).max(8).default([]),
});

export const aiRecommendationBatchSchema = z.object({
  recommendations: z.array(aiRecommendationItemSchema).min(1).max(6),
});

export const aiStylistResponseSchema = z.object({
  reply: z.string().trim().min(1),
  clarification_needed: z.string().trim().max(400).default(''),
  referenced_product_ids: z.array(z.string().trim()).max(10).default([]),
  referenced_owned_ids: z.array(z.string().trim()).max(10).default([]),
  recommendations: z.array(aiRecommendationItemSchema).max(4).default([]),
});

// =============================================================================
// PHASE 3: PHOTOREALISTIC VIRTUAL TRY-ON SCHEMAS
// =============================================================================

export const tryOnProviderIdSchema = z.enum([
  'fal_vton',
  'fal_fashn',
  'fal_kling',
  'fashn_direct',
  'replicate_idm_vton',
]);

export const tryOnCategorySchema = z.enum([
  'upper_body',
  'lower_body',
  'full_body',
  'auto',
]);

export const tryOnPhotoTypeSchema = z.enum(['auto', 'flat_lay', 'on_model']);

export const createTryOnJobSchema = z
  .object({
    profilePhotoId: z.string().uuid('Select a valid profile photograph'),
    garmentSource: z.enum(['discover_product', 'manual_upload', 'screenshot']),
    productId: z.string().uuid('Invalid product ID').nullable().optional(),
    garmentImagePath: z.string().trim().nullable().optional(),
    garmentName: z.string().trim().max(140).default(''),
    garmentCategory: tryOnCategorySchema.default('auto'),
    garmentPhotoType: tryOnPhotoTypeSchema.default('auto'),
    providerId: tryOnProviderIdSchema.optional(),
    maxResolution: z.union([z.literal(768), z.literal(1024), z.literal(1536)]).default(1024),
    confirmed: z.literal(true, {
      errorMap: () => ({
        message: 'Explicit generation confirmation is required before calling a paid try-on provider.',
      }),
    }),
    disclaimerAcknowledged: z.literal(true, {
      errorMap: () => ({
        message: 'Acknowledge that try-on outputs are AI visualizations, not proof of physical fit.',
      }),
    }),
    allowDuplicate: z.boolean().default(false),
  })
  .refine(
    (d) =>
      (d.garmentSource === 'discover_product' && Boolean(d.productId)) ||
      ((d.garmentSource === 'manual_upload' || d.garmentSource === 'screenshot') &&
        Boolean(d.garmentImagePath)),
    {
      message: 'Select a saved Discover product or upload a clothing photograph / screenshot.',
      path: ['garmentSource'],
    },
  );

export const updateTryOnJobSchema = z.object({
  is_saved: z.boolean(),
});

// =============================================================================
// PHASE 4: PERSONAL AI SHOPPING AGENT SCHEMAS & OUTPUT VALIDATORS
// =============================================================================

export const purchasePrioritySchema = z.enum(['high', 'medium', 'low']);
export const productVerdictSchema = z.enum(['BUY', 'CONSIDER', 'SKIP']);

export const evaluateProductRequestSchema = z.object({
  productId: z.string().uuid('Invalid product ID'),
});

export const compareProductsRequestSchema = z.object({
  productIds: z
    .array(z.string().uuid('Invalid product ID'))
    .min(2, 'Select at least 2 products to compare')
    .max(4, 'Compare up to 4 products at a time')
    .transform((ids) => Array.from(new Set(ids))),
});

export const createInspirationSchema = z
  .object({
    title: z.string().trim().min(1, 'Title is required').max(140),
    image_path: z.string().trim().nullable().optional(),
    external_image_url: z.string().trim().max(1500).default(''),
    source_url: z.string().trim().max(1500).default(''),
    linked_styles: z.array(z.string().trim().min(1).max(80)).max(10).default([]),
    linked_product_ids: z.array(z.string().uuid()).max(12).default([]),
    linked_owned_ids: z.array(z.string().uuid()).max(12).default([]),
    notes: z.string().trim().max(1000).default(''),
  })
  .refine((d) => Boolean(d.image_path || d.external_image_url), {
    message: 'Upload an inspiration photograph or provide an image URL',
    path: ['image_path'],
  });

export const updateInspirationSchema = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  linked_styles: z.array(z.string().trim().min(1).max(80)).max(10).optional(),
  linked_product_ids: z.array(z.string().uuid()).max(12).optional(),
  linked_owned_ids: z.array(z.string().uuid()).max(12).optional(),
  notes: z.string().trim().max(1000).optional(),
});

export const aiOutfitCombinationSchema = z.object({
  outfit_name: z.string().trim().min(1).max(140),
  occasion: z.string().trim().max(80).default(''),
  owned_item_ids: z.array(z.string().trim()).max(8).default([]),
  product_ids: z.array(z.string().trim()).max(6).default([]),
  additional_pieces: z.array(z.string().trim().min(1).max(100)).max(6).default([]),
  styling_note: z.string().trim().max(500).default(''),
});

export const aiProductEvaluationOutputSchema = z.object({
  verdict: productVerdictSchema,
  purchase_priority: purchasePrioritySchema.default('medium'),
  colour_compatibility: z.string().trim().min(1).max(600),
  style_compatibility: z.string().trim().min(1).max(600),
  preference_suitability: z.string().trim().min(1).max(600),
  wardrobe_compatibility: z.string().trim().min(1).max(600),
  budget_suitability: z.string().trim().min(1).max(600),
  versatility: z.string().trim().min(1).max(600),
  verdict_reasoning: z.string().trim().min(1).max(1200),
  limitations: z.string().trim().max(600).default(''),
  outfit_combinations: z.array(aiOutfitCombinationSchema).min(1).max(4),
});

export const aiProductComparisonOutputSchema = z.object({
  recommended_product_id: z.string().trim().default(''),
  recommendation_summary: z.string().trim().min(1).max(1000),
  reasoning: z.string().trim().min(1).max(1500),
  price_comparison: z.string().trim().min(1).max(700),
  colour_comparison: z.string().trim().min(1).max(700),
  style_comparison: z.string().trim().min(1).max(700),
  versatility_comparison: z.string().trim().min(1).max(700),
  wardrobe_compatibility_comparison: z.string().trim().min(1).max(700),
  preferences_comparison: z.string().trim().min(1).max(700),
  item_notes: z
    .array(
      z.object({
        product_id: z.string().trim(),
        verdict: productVerdictSchema,
        strengths: z.array(z.string().trim().min(1)).max(5).default([]),
        drawbacks: z.array(z.string().trim().min(1)).max(5).default([]),
      }),
    )
    .max(4)
    .default([]),
  limitations: z.string().trim().max(600).default(''),
});

export const aiWeeklyDigestOutputSchema = z.object({
  week_label: z.string().trim().min(1).max(80),
  summary: z.string().trim().min(1).max(1200),
  recommended_outfits: z.array(aiOutfitCombinationSchema).max(5).default([]),
  new_fashion_ideas: z.array(z.string().trim().min(1).max(300)).max(6).default([]),
  products_worth_considering: z
    .array(
      z.object({
        product_id: z.string().trim(),
        verdict: productVerdictSchema,
        reason: z.string().trim().min(1).max(500),
      }),
    )
    .max(6)
    .default([]),
  existing_wardrobe_combinations: z.array(aiOutfitCombinationSchema).max(5).default([]),
  potential_wardrobe_gaps: z.array(z.string().trim().min(1).max(300)).max(6).default([]),
  limitations: z.string().trim().max(600).default(''),
});

// =============================================================================
// BEGINNER STYLE DISCOVERY ONBOARDING & PERSONAL STYLE DIRECTIONS SCHEMAS
// =============================================================================

export const styleDiscoveryRequestSchema = z.object({
  onboardingAnswers: beginnerOnboardingAnswersSchema,
  budgetCurrency: z.string().trim().min(1).max(5).default('₹'),
  budgetMaxItem: z.number().nonnegative().nullable().default(null),
  budgetMonthly: z.number().nonnegative().nullable().default(null),
  usePhotos: z.boolean().default(false),
  photoIds: z
    .array(z.string().uuid('Invalid photograph ID'))
    .max(4, 'Select up to 4 reference photographs')
    .transform((ids) => Array.from(new Set(ids)))
    .default([]),
  skipToAi: z.boolean().default(false),
  requestAlternatives: z.boolean().default(false),
  saveAnswersToProfile: z.boolean().default(true),
});

export const styleDirectionActionSchema = z.object({
  directionId: z.string().min(1, 'Direction ID is required'),
  action: z.enum(['accept', 'modify', 'combine', 'reject']),
  feedbackNote: z.string().trim().max(400).default(''),
  modifiedColours: z.array(z.string().trim().min(1).max(40)).max(8).optional(),
  modifiedFit: z.string().trim().max(80).optional(),
  combineFromIds: z.array(z.string().min(1)).max(3).optional(),
  customTitle: z.string().trim().max(140).optional(),
  customStarterPieces: z.array(z.string().trim().min(1).max(140)).max(8).optional(),
  addDislikeNoteToProfile: z.boolean().default(true),
});

export const visualDiscoveryActionSchema = z.object({
  reaction: visualDiscoveryReactionSchema,
  requestSimilarReason: z.boolean().default(false),
});

export const discoveryChatTurnRequestSchema = z.object({
  message: z.string().trim().max(800).default(''),
  sessionId: z.string().uuid().optional(),
  skipTopicId: z.string().trim().max(50).optional(),
  action: z.enum(['reply', 'skip', 'start']).default('reply'),
});

export const aiDiscoveryChatOutputSchema = z.object({
  stylist_message: z.string().trim().min(1).max(700),
  plain_explanation_note: z.string().trim().max(300).default(''),
  next_topic_id: z.string().trim().max(50).default(''),
  next_question: z.string().trim().max(350).default(''),
  quick_reply_options: z.array(z.string().trim().min(1).max(80)).max(6).default([]),
  answered_topic_id: z.string().trim().max(50).default(''),
  extracted_suggestions: z
    .object({
      occasions: z.array(z.string().trim().min(1).max(80)).max(5).default([]),
      fit_feels: z.array(z.string().trim().min(1).max(80)).max(4).default([]),
      liked_colours: z.array(z.string().trim().min(1).max(40)).max(6).default([]),
      disliked_colours_or_styles: z.array(z.string().trim().min(1).max(80)).max(6).default([]),
      impression_goals: z.array(z.string().trim().min(1).max(100)).max(4).default([]),
      daily_lifestyle_note: z.string().trim().max(400).default(''),
      current_habits: z.string().trim().max(300).default(''),
      inspirations_note: z.string().trim().max(300).default(''),
      budget_max_item: z.number().nonnegative().nullable().optional(),
      budget_monthly: z.number().nonnegative().nullable().optional(),
    })
    .default({
      occasions: [],
      fit_feels: [],
      liked_colours: [],
      disliked_colours_or_styles: [],
      impression_goals: [],
      daily_lifestyle_note: '',
      current_habits: '',
      inspirations_note: '',
    }),
  ready_for_directions: z.boolean().default(false),
});

export const resetLearnedPreferencesSchema = z.object({
  scope: z.enum(['ai_suggestions_only', 'discovery_reactions_and_chat', 'all_learned']),
});

export const aiStyleDirectionExampleOutfitSchema = z.object({
  outfit_name: z.string().trim().min(1).max(120),
  occasion: z.string().trim().max(80).default(''),
  top: z.string().trim().min(1).max(160),
  bottom: z.string().trim().min(1).max(160),
  footwear: z.string().trim().min(1).max(160),
  layer_or_accessory: z.string().trim().max(160).default(''),
  why_it_works: z.string().trim().min(1).max(400),
});

export const aiStyleDirectionOutputSchema = z.object({
  title: z.string().trim().min(1).max(140),
  aesthetic: z.string().trim().min(1).max(80),
  plain_english_summary: z.string().trim().min(1).max(600),
  jargon_explained: z.string().trim().max(400).default(''),
  why_it_fits_you: z.string().trim().min(1).max(600),
  recommended_colours: z.array(z.string().trim().min(1).max(40)).min(2).max(6),
  fit_suggestion: z.string().trim().min(1).max(80),
  starter_categories: z.array(z.string().trim().min(1).max(40)).min(1).max(5),
  starter_pieces: z.array(z.string().trim().min(1).max(140)).min(2).max(6),
  example_outfits: z.array(aiStyleDirectionExampleOutfitSchema).min(1).max(3),
  what_to_avoid: z.array(z.string().trim().min(1).max(140)).max(4).default([]),
  practical_considerations: z.array(z.string().trim().min(1).max(200)).max(4).default([]),
  estimated_budget_note: z.string().trim().max(200).default(''),
  example_image_paths: z.array(z.string().trim().min(1).max(500)).max(3).default([]),
});

export const aiBeginnerDiscoveryOutputSchema = z.object({
  welcome_note: z.string().trim().min(1).max(600),
  photo_observations: z
    .object({
      visible_clothing_preferences: z.array(z.string().trim().min(1)).max(6).default([]),
      general_appearance_observations: z.array(z.string().trim().min(1)).max(6).default([]),
      visible_proportions: z.array(z.string().trim().min(1)).max(5).default([]),
      limitations: z.string().trim().max(500).default(''),
    })
    .default({
      visible_clothing_preferences: [],
      general_appearance_observations: [],
      visible_proportions: [],
      limitations: '',
    }),
  suggested_initial_preferences: z.object({
    aesthetics: z.array(z.string().trim().min(1).max(80)).min(1).max(4),
    colours: z.array(z.string().trim().min(1).max(40)).min(2).max(7),
    fits: z.array(z.string().trim().min(1).max(80)).min(1).max(3),
    occasions: z.array(z.string().trim().min(1).max(80)).min(1).max(4),
    categories: z.array(z.string().trim().min(1).max(40)).min(1).max(5),
  }),
  style_directions: z.array(aiStyleDirectionOutputSchema).min(2).max(3),
  next_step_tip: z.string().trim().max(400).default(''),
});
