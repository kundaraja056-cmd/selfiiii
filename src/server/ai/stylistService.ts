import { GoogleGenAI } from '@google/genai';
import {
  CONVERSATIONAL_DISCOVERY_TOPICS,
  FASHION_AESTHETICS,
  FIT_PREFERENCE_OPTIONS,
  OCCASION_OPTIONS,
  PRODUCT_CATEGORIES,
  VISUAL_DISCOVERY_LOOKBOOK,
} from '@/lib/constants';
import {
  aiAppearanceOutputSchema,
  aiBeginnerDiscoveryOutputSchema,
  aiDiscoveryChatOutputSchema,
  aiRecommendationBatchSchema,
  aiStylistResponseSchema,
} from '@/lib/schemas';
import type {
  BeginnerOnboardingAnswers,
  OwnedClothingRecord,
  ProductRecord,
  StylistMessageRecord,
  VisualDiscoveryReaction,
} from '@/lib/types';
import { getGeminiApiKey, getGeminiModel } from './geminiConfig';
import type { BuiltStylistContext } from './promptContext';

export interface GeminiInlinePhotoInput {
  id: string;
  photoType: string;
  caption: string;
  mimeType: string;
  base64Data: string;
}

export class AiServiceError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 502) {
    super(message);
    this.statusCode = statusCode;
  }
}

export interface GeminiJsonResponseFormat {
  type: 'text';
  mime_type: 'application/json';
  schema: Record<string, unknown>;
}

export interface GeminiInteractionResponse {
  id?: string;
  status?: string;
  output_text?: string;
  errors?: Array<{ code?: string; message?: string }>;
  steps?: Array<{
    type?: string;
    content?: Array<{ type?: string; text?: string }>;
    error?: { message?: string };
  }>;
}

export interface GeminiInteractionCaller {
  create: (params: {
    model: string;
    input: unknown;
    system_instruction?: string;
    response_format?: GeminiJsonResponseFormat;
    generation_config?: {
      thinking_level?: 'low' | 'medium' | 'high';
      max_output_tokens?: number;
    };
    store?: boolean;
  }) => Promise<GeminiInteractionResponse>;
}

export function defaultGeminiCaller(): GeminiInteractionCaller {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new AiServiceError(
      'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY to .env.local to use Gemini fashion analysis and styling.',
      503,
    );
  }
  const client = new GoogleGenAI({ apiKey, httpOptions: { timeout: 55_000 } });
  return {
    create: (params) =>
      client.interactions.create(
        params as Parameters<typeof client.interactions.create>[0],
      ) as Promise<GeminiInteractionResponse>,
  };
}

export function classifyGeminiFailure(err: unknown): AiServiceError {
  if (err instanceof AiServiceError) return err;
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  const status =
    typeof (err as { status?: unknown })?.status === 'number'
      ? (err as { status: number }).status
      : typeof (err as { statusCode?: unknown })?.statusCode === 'number'
        ? (err as { statusCode: number }).statusCode
        : undefined;

  if (
    status === 401 ||
    status === 403 ||
    lower.includes('api_key') ||
    lower.includes('api key') ||
    lower.includes('permission_denied') ||
    lower.includes('401') ||
    lower.includes('403')
  ) {
    return new AiServiceError(
      'Gemini API authentication failed. Verify your server GEMINI_API_KEY.',
      502,
    );
  }
  if (status === 429 || lower.includes('429') || lower.includes('quota') || lower.includes('rate')) {
    return new AiServiceError(
      'Gemini API rate limit or quota exceeded. Wait a moment and retry.',
      429,
    );
  }
  if (
    status === 503 ||
    lower.includes('503') ||
    lower.includes('service_unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded')
  ) {
    return new AiServiceError(
      `Gemini model (${getGeminiModel()}) is temporarily experiencing high demand. Retry shortly or set GEMINI_MODEL=gemini-3.5-flash-lite in .env.local.`,
      503,
    );
  }
  if (
    status === 408 ||
    status === 504 ||
    lower.includes('timed out') ||
    lower.includes('timeouterror') ||
    lower.includes('apiconnectiontimeouterror')
  ) {
    return new AiServiceError(
      `Gemini request timed out on ${getGeminiModel()}. Retry or set GEMINI_MODEL=gemini-3.5-flash-lite for faster responses.`,
      504,
    );
  }
  if (status === 404 || lower.includes('not found') || lower.includes('404')) {
    return new AiServiceError(
      `Configured Gemini model (${getGeminiModel()}) was rejected or unavailable. Verify GEMINI_MODEL in server config.`,
      502,
    );
  }
  return new AiServiceError(`Gemini request failed: ${raw.slice(0, 220)}`, 502);
}

export function sanitizeReferencedIds(
  ids: string[],
  allowed: Set<string>,
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    if (allowed.has(id) && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

const MEASUREMENT_INFERENCE_PATTERN =
  /\b(chest|waist|inseam|weight|bmi|hips?|shoulders?|neck|collar|height)\s*[:=]?\s*~?\d+(\.\d+)?\s*(cm|mm|m|in|inch|inches|kg|lbs?|ft|'|")?\b|\b(clothing|shirt|trouser|pant|jean|shoe)\s+size\s*[:=]?\s*(xs|s|m|l|xl|xxl|xxxl|\d{1,2})\b/i;

export function stripInferredMeasurements(items: string[]): string[] {
  return items.filter((line) => !MEASUREMENT_INFERENCE_PATTERN.test(line));
}

export function extractInteractionJson(response: GeminiInteractionResponse): unknown {
  if (response.status && response.status !== 'completed') {
    const errMsg =
      response.errors?.[0]?.message ||
      response.steps?.find((s) => s.error?.message)?.error?.message ||
      `Interaction ended with status "${response.status}".`;
    throw new AiServiceError(`Gemini interaction did not complete: ${errMsg}`, 502);
  }

  let text = response.output_text?.trim() ?? '';
  if (!text && Array.isArray(response.steps)) {
    const stepTexts: string[] = [];
    for (const step of response.steps) {
      if (step.type !== 'model_output' || !Array.isArray(step.content)) continue;
      for (const block of step.content) {
        if (block.type === 'text' && typeof block.text === 'string') {
          stepTexts.push(block.text);
        }
      }
    }
    text = stepTexts.join('').trim();
  }

  if (!text) {
    throw new AiServiceError('Gemini returned an empty response payload.', 502);
  }

  // Defensively unwrap markdown fences if a model wraps JSON output
  const fenceMatch = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const jsonPayload = fenceMatch ? fenceMatch[1].trim() : text;
  return JSON.parse(jsonPayload) as unknown;
}

const APPEARANCE_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    visible_clothing_preferences: { type: 'array', items: { type: 'string' } },
    general_appearance_observations: { type: 'array', items: { type: 'string' } },
    visible_proportions: { type: 'array', items: { type: 'string' } },
    colours_to_experiment: { type: 'array', items: { type: 'string' } },
    silhouettes_to_explore: { type: 'array', items: { type: 'string' } },
    suitable_aesthetics: { type: 'array', items: { type: 'string' } },
    reasoning: { type: 'string' },
    limitations: { type: 'string' },
  },
  required: [
    'visible_clothing_preferences',
    'general_appearance_observations',
    'visible_proportions',
    'colours_to_experiment',
    'silhouettes_to_explore',
    'suitable_aesthetics',
    'reasoning',
    'limitations',
  ],
};

const RECOMMENDATION_ITEM_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    recommendation_type: { type: 'string' },
    category: { type: 'string' },
    occasion: { type: 'string' },
    aesthetic: { type: 'string' },
    suggested_colours: { type: 'array', items: { type: 'string' } },
    reasoning: { type: 'string' },
    pairing_notes: { type: 'string' },
    estimated_budget: { type: 'string' },
    limitations: { type: 'string' },
    confidence_level: { type: 'string' },
    referenced_product_ids: { type: 'array', items: { type: 'string' } },
    referenced_owned_ids: { type: 'array', items: { type: 'string' } },
  },
  required: [
    'title',
    'recommendation_type',
    'category',
    'occasion',
    'aesthetic',
    'suggested_colours',
    'reasoning',
    'pairing_notes',
    'estimated_budget',
    'limitations',
    'confidence_level',
    'referenced_product_ids',
    'referenced_owned_ids',
  ],
};

const STYLIST_CHAT_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    reply: { type: 'string' },
    clarification_needed: { type: 'string' },
    referenced_product_ids: { type: 'array', items: { type: 'string' } },
    referenced_owned_ids: { type: 'array', items: { type: 'string' } },
    recommendations: { type: 'array', items: RECOMMENDATION_ITEM_JSON_SCHEMA },
  },
  required: [
    'reply',
    'clarification_needed',
    'referenced_product_ids',
    'referenced_owned_ids',
    'recommendations',
  ],
};

const RECOMMENDATION_BATCH_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    recommendations: { type: 'array', items: RECOMMENDATION_ITEM_JSON_SCHEMA },
  },
  required: ['recommendations'],
};

const APPEARANCE_SYSTEM_INSTRUCTION = `You are a thoughtful, constructive luxury menswear consultant analyzing photographs chosen voluntarily by a private single owner.
Strict Ethical & Accuracy Rules:
1. NEVER estimate, guess, or infer exact numeric body measurements (height, chest, waist, shoulders, weight, BMI, inseam) or exact numeric/letter clothing sizes (e.g. "size M", "waist 32") from photographs. Use purely visual proportion language (e.g., "balanced shoulder-to-hip line", "longer torso relative to leg line", "relaxed drape across shoulders").
2. NEVER make negative or judgemental comments about the user's body, skin, hair, weight, or appearance. Keep tone objective, respectful, and constructive.
3. Observe visible clothing cues in the photos (collars, rises, colour families, fabric textures, footwear proportions) and align with user-stated preferences.
4. Suggest colours worth experimenting with, clothing silhouettes to explore, and multiple compatible aesthetics from: ${FASHION_AESTHETICS.join(', ')} — do NOT force everything into a single aesthetic.
5. Respect disliked_styles and feedback_history_context.
6. In "limitations", explicitly note lighting/framing constraints in the selected photo angles and note that body measurements and exact sizes are never inferred from photographs and must always be confirmed by the owner.`;

export async function analyzePersonalAppearanceWithGemini(
  params: {
    context: BuiltStylistContext;
    photos: GeminiInlinePhotoInput[];
    focusNotes: string;
  },
  caller?: GeminiInteractionCaller,
) {
  if (params.photos.length === 0) {
    throw new AiServiceError('Select at least one photograph to analyze.', 400);
  }

  const ai = caller ?? defaultGeminiCaller();
  const model = getGeminiModel();

  const photoDescriptions = params.photos
    .map(
      (p, i) =>
        `Image ${i + 1}: angle=${p.photoType}${p.caption ? `, caption="${p.caption}"` : ''}`,
    )
    .join('\n');

  const inputBlocks: Array<Record<string, unknown>> = [
    {
      type: 'text',
      text: `Analyze ONLY the ${params.photos.length} attached owner-selected photo(s) alongside the structured owner context below.
${photoDescriptions}

Owner Focus Notes: ${params.focusNotes || 'None provided'}

Owner Structured Context (JSON):
${params.context.contextJson}`,
    },
    ...params.photos.map((p) => ({
      type: 'image',
      mime_type: p.mimeType,
      data: p.base64Data,
    })),
  ];

  try {
    const response = await ai.create({
      model,
      input: inputBlocks,
      system_instruction: APPEARANCE_SYSTEM_INSTRUCTION,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: APPEARANCE_JSON_SCHEMA,
      },
      generation_config: {
        thinking_level: 'medium',
        max_output_tokens: 32768,
      },
      store: false,
    });

    const parsedJson = extractInteractionJson(response);
    const validated = aiAppearanceOutputSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new AiServiceError(
        `Gemini returned an invalid appearance analysis structure: ${validated.error.issues[0]?.message ?? 'validation error'}`,
        502,
      );
    }

    const sanitizedAnalysis = {
      ...validated.data,
      general_appearance_observations: stripInferredMeasurements(
        validated.data.general_appearance_observations,
      ),
      visible_proportions: stripInferredMeasurements(validated.data.visible_proportions),
    };

    return {
      modelUsed: model,
      analysis: sanitizedAnalysis,
    };
  } catch (err) {
    if (err instanceof SyntaxError) {
      throw new AiServiceError('Gemini returned malformed JSON during photo analysis.', 502);
    }
    throw classifyGeminiFailure(err);
  }
}

const STYLIST_SYSTEM_INSTRUCTION = `You are "My Digital Wardrobe AI Personal Stylist", a private menswear consultant acting exclusively for this single owner.
Grounding & Integrity Rules (STRICT):
1. Use ONLY the owner_style_profile, latest_appearance_analysis, saved_discover_products, owned_wardrobe_items (if wardrobe_shared is true), and feedback_history_context supplied in the context JSON.
2. NEVER invent product names, prices, brands, URLs, sizes, or availability. Only cite IDs in referenced_product_ids that appear verbatim in saved_discover_products, and only cite IDs in referenced_owned_ids that appear verbatim in owned_wardrobe_items.
3. Respect privacy_permissions strictly: if wardrobe_shared is false or owned_wardrobe_items is empty, state transparently that owned garments are hidden or not yet added rather than assuming what the user owns. If saved_products_shared is false or saved_discover_products is empty, do not fabricate products.
4. Never fabricate recommendations based on unavailable profile information: check missing_profile_information. When essential profile details (budget, aesthetics, colours, sizes, or a product to evaluate) are missing, clearly populate clarification_needed and limitations, lower confidence_level to "low", and invite the owner to fill those gaps rather than guessing.
5. Respect latest_appearance_analysis.owner_confirmed: if owner_confirmed is false, treat those visual notes as an unconfirmed draft and prioritize owner_corrections and explicit owner_style_profile fields.
6. When recommending owned_wardrobe_items for immediate wear (e.g. college or smart-casual outfits), prioritize items with laundry_status "Clean" and mention if a piece is currently "Dirty" or "Washing".
7. Respect disliked_styles and feedback_history_context (disliked/rejected items must NOT be recommended again; align with liked/saved patterns).
8. Respect shopping_budget.max_per_item when suggesting purchases. If evaluating a focus product over budget or missing sizing, state that candidly.
9. Every structured recommendation must explain WHY it was made ("reasoning") across profile preferences, category, colour compatibility, occasion, budget, existing wardrobe, and prior feedback, plus practical "pairing_notes", honest "limitations", and realistic "confidence_level" (high/medium/low).
10. Do NOT claim the model is training or fine-tuning itself. Feedback works strictly as saved preference context.`;

export async function chatWithStylistGemini(
  params: {
    context: BuiltStylistContext;
    history: StylistMessageRecord[];
    userMessage: string;
    focusProduct?: ProductRecord | null;
    focusOwned?: OwnedClothingRecord | null;
  },
  caller?: GeminiInteractionCaller,
) {
  const ai = caller ?? defaultGeminiCaller();
  const model = getGeminiModel();

  const recentSteps = params.history.slice(-10).map((m) => ({
    type: m.role === 'assistant' ? ('model_output' as const) : ('user_input' as const),
    content: [{ type: 'text' as const, text: m.content }],
  }));

  const privacy = params.context.contextObject.privacy_permissions as {
    saved_products_shared?: boolean;
    wardrobe_shared?: boolean;
  };
  const shareProducts = privacy?.saved_products_shared !== false;
  const shareWardrobe = privacy?.wardrobe_shared === true;

  const activeFocusProduct = shareProducts ? params.focusProduct : null;
  const activeFocusOwned = shareWardrobe ? params.focusOwned : null;

  const contextEnvelope = `AUTHORITATIVE OWNER CONTEXT (DO NOT SEND PHOTOS; METADATA & CONFIRMED NOTES ONLY):
${params.context.contextJson}

Owner Question: ${params.userMessage}${
    activeFocusProduct
      ? `\n\n[Focused Saved Discover Product ID: ${activeFocusProduct.id} — "${activeFocusProduct.name}" (${activeFocusProduct.brand || activeFocusProduct.platform}, ${activeFocusProduct.category}, ${activeFocusProduct.colour}, ${activeFocusProduct.price != null ? `${activeFocusProduct.currency}${activeFocusProduct.price}` : 'price unrecorded'})]`
      : ''
  }${
    activeFocusOwned
      ? `\n\n[Focused Owned Wardrobe Piece ID: ${activeFocusOwned.id} — "${activeFocusOwned.name}" (${activeFocusOwned.category}, ${activeFocusOwned.colour}, status=${activeFocusOwned.laundry_status})]`
      : ''
  }`;

  try {
    const response = await ai.create({
      model,
      input: [
        ...recentSteps,
        {
          type: 'user_input',
          content: [{ type: 'text', text: contextEnvelope }],
        },
      ],
      system_instruction: STYLIST_SYSTEM_INSTRUCTION,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: STYLIST_CHAT_JSON_SCHEMA,
      },
      generation_config: {
        thinking_level: 'low',
        max_output_tokens: 32768,
      },
      store: false,
    });

    const raw = extractInteractionJson(response);
    const parsed = aiStylistResponseSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AiServiceError(
        `Gemini returned an invalid stylist response format: ${parsed.error.issues[0]?.message ?? 'validation error'}`,
        502,
      );
    }

    const sanitizedRecs = parsed.data.recommendations.map((rec) => ({
      ...rec,
      referenced_product_ids: sanitizeReferencedIds(
        rec.referenced_product_ids,
        params.context.validProductIds,
      ),
      referenced_owned_ids: sanitizeReferencedIds(
        rec.referenced_owned_ids,
        params.context.validOwnedIds,
      ),
    }));

    return {
      modelUsed: model,
      result: {
        ...parsed.data,
        referenced_product_ids: sanitizeReferencedIds(
          parsed.data.referenced_product_ids,
          params.context.validProductIds,
        ),
        referenced_owned_ids: sanitizeReferencedIds(
          parsed.data.referenced_owned_ids,
          params.context.validOwnedIds,
        ),
        recommendations: sanitizedRecs,
      },
    };
  } catch (err) {
    if (err instanceof SyntaxError) {
      throw new AiServiceError('Gemini returned malformed JSON in stylist chat.', 502);
    }
    throw classifyGeminiFailure(err);
  }
}

export async function generateFashionRecommendationsGemini(
  params: {
    context: BuiltStylistContext;
    occasion: string;
    category: string;
    focusNotes: string;
    count: number;
  },
  caller?: GeminiInteractionCaller,
) {
  const ai = caller ?? defaultGeminiCaller();
  const model = getGeminiModel();

  const prompt = `Generate ${params.count} personalized menswear styling recommendations tailored strictly to this owner context.

Target Filters:
- Occasion: ${params.occasion || 'Any preferred occasion from profile'}
- Category focus: ${params.category || 'Across versatile categories (Shirts, Trousers, Jeans, Shoes, Jackets)'}
- Extra Focus Notes: ${params.focusNotes || 'None'}

Context (JSON):
${params.context.contextJson}

Remember:
- Use saved_discover_products IDs and owned_wardrobe_items IDs where applicable, avoiding duplicate ownership purchases if owned items already cover the piece.
- Respect disliked_styles and feedback_history_context.disliked_or_rejected strictly.
- If essential profile information (such as aesthetics, preferred colours, budget, or wardrobe data) is missing, explicitly state those missing fields in "limitations" and use "low" confidence rather than inventing preferences.
- Explain clearly WHY each recommendation was made based on profile preferences, category, colour compatibility, occasion, budget, existing wardrobe, and prior feedback.`;

  try {
    const response = await ai.create({
      model,
      input: prompt,
      system_instruction: STYLIST_SYSTEM_INSTRUCTION,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: RECOMMENDATION_BATCH_JSON_SCHEMA,
      },
      generation_config: {
        thinking_level: 'low',
        max_output_tokens: 32768,
      },
      store: false,
    });

    const raw = extractInteractionJson(response);
    const parsed = aiRecommendationBatchSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AiServiceError(
        `Gemini returned invalid recommendation output: ${parsed.error.issues[0]?.message ?? 'validation error'}`,
        502,
      );
    }

    const sanitized = parsed.data.recommendations.map((rec) => ({
      ...rec,
      referenced_product_ids: sanitizeReferencedIds(
        rec.referenced_product_ids,
        params.context.validProductIds,
      ),
      referenced_owned_ids: sanitizeReferencedIds(
        rec.referenced_owned_ids,
        params.context.validOwnedIds,
      ),
    }));

    return {
      modelUsed: model,
      recommendations: sanitized,
    };
  } catch (err) {
    if (err instanceof SyntaxError) {
      throw new AiServiceError('Gemini returned malformed JSON for recommendations.', 502);
    }
    throw classifyGeminiFailure(err);
  }
}

const BEGINNER_OUTFIT_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    outfit_name: { type: 'string' },
    occasion: { type: 'string' },
    top: { type: 'string' },
    bottom: { type: 'string' },
    footwear: { type: 'string' },
    layer_or_accessory: { type: 'string' },
    why_it_works: { type: 'string' },
  },
  required: [
    'outfit_name',
    'occasion',
    'top',
    'bottom',
    'footwear',
    'layer_or_accessory',
    'why_it_works',
  ],
};

const BEGINNER_DIRECTION_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    aesthetic: { type: 'string' },
    plain_english_summary: { type: 'string' },
    jargon_explained: { type: 'string' },
    why_it_fits_you: { type: 'string' },
    recommended_colours: { type: 'array', items: { type: 'string' } },
    fit_suggestion: { type: 'string' },
    starter_categories: { type: 'array', items: { type: 'string' } },
    starter_pieces: { type: 'array', items: { type: 'string' } },
    example_outfits: { type: 'array', items: BEGINNER_OUTFIT_JSON_SCHEMA },
    what_to_avoid: { type: 'array', items: { type: 'string' } },
    practical_considerations: { type: 'array', items: { type: 'string' } },
    estimated_budget_note: { type: 'string' },
    example_image_paths: { type: 'array', items: { type: 'string' } },
  },
  required: [
    'title',
    'aesthetic',
    'plain_english_summary',
    'jargon_explained',
    'why_it_fits_you',
    'recommended_colours',
    'fit_suggestion',
    'starter_categories',
    'starter_pieces',
    'example_outfits',
    'what_to_avoid',
    'practical_considerations',
    'estimated_budget_note',
    'example_image_paths',
  ],
};

const BEGINNER_DISCOVERY_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    welcome_note: { type: 'string' },
    photo_observations: {
      type: 'object',
      properties: {
        visible_clothing_preferences: { type: 'array', items: { type: 'string' } },
        general_appearance_observations: { type: 'array', items: { type: 'string' } },
        visible_proportions: { type: 'array', items: { type: 'string' } },
        limitations: { type: 'string' },
      },
      required: [
        'visible_clothing_preferences',
        'general_appearance_observations',
        'visible_proportions',
        'limitations',
      ],
    },
    suggested_initial_preferences: {
      type: 'object',
      properties: {
        aesthetics: { type: 'array', items: { type: 'string' } },
        colours: { type: 'array', items: { type: 'string' } },
        fits: { type: 'array', items: { type: 'string' } },
        occasions: { type: 'array', items: { type: 'string' } },
        categories: { type: 'array', items: { type: 'string' } },
      },
      required: ['aesthetics', 'colours', 'fits', 'occasions', 'categories'],
    },
    style_directions: { type: 'array', items: BEGINNER_DIRECTION_JSON_SCHEMA },
    next_step_tip: { type: 'string' },
  },
  required: [
    'welcome_note',
    'photo_observations',
    'suggested_initial_preferences',
    'style_directions',
    'next_step_tip',
  ],
};

const BEGINNER_DISCOVERY_SYSTEM_INSTRUCTION = `You are a warm, patient, encouraging personal menswear stylist guiding a complete fashion beginner who does NOT know fashion terminology yet.

Strict Beginner-Friendly & Ethical Rules:
1. NEVER assume the user knows fashion jargon. Write every summary in warm, clear, everyday English ("plain_english_summary") and explain any fashion word you use ("jargon_explained", e.g., what "Chinos" or "Smart Casual" means in real life).
2. If the user skipped questions, do NOT scold them or force a choice — gently suggest approachable, forgiving starter options (easy neutrals, comfortable fits, versatile staples) and invite them to accept, tweak, or reject any suggestion.
3. Respectful Photo Rules (CRITICAL):
   - If reference photos are provided, give ONLY cautious, respectful, objective/constructive clothing and visual-harmony observations.
   - NEVER make negative or critical judgments about the user's face, hair, skin, weight, or body.
   - NEVER estimate or claim exact body measurements (height, weight, chest, waist, shoulders, inseam) or numeric/letter clothing sizes (M, L, 32, etc.) from photos. Use gentle visual phrasing only (e.g., "clean natural shoulder line", "balanced torso-to-leg balance") and note photo/lighting limitations honestly.
   - If NO photos are provided, leave visible_clothing_preferences, general_appearance_observations, and visible_proportions as empty arrays and note clearly in limitations that no photos were analyzed.
4. Generate 2 to 3 DISTINCT personal style directions in "style_directions", each feeling noticeably different so the user can react (e.g., one relaxed effortless everyday option, one cleaner smart-casual option, one slightly sharper/modern option suited to their lifestyle and budget).
5. Map aesthetic names in "aesthetic" and "suggested_initial_preferences.aesthetics" cleanly to options from: ${FASHION_AESTHETICS.join(', ')}.
   Map fit labels to: ${FIT_PREFERENCE_OPTIONS.join(', ')}.
   Map occasions to: ${OCCASION_OPTIONS.join(', ')}.
   Map categories to: ${PRODUCT_CATEGORIES.join(', ')}.
6. Each direction MUST include 2 concrete example outfits (exact Top, Bottom, Footwear, Layer/Accessory, Occasion, and "why_it_works"), 3-5 realistic colours, starter pieces within the user's budget (or clearly labeled affordable starter staples if budget was skipped), genuine "practical_considerations" (potential disadvantages or real-world trade-offs like linen creasing, warm-weather layering weight, suede rain care, or budget limits), gentle "what_to_avoid" items, and 1-2 matching visual lookbook paths in "example_image_paths" chosen ONLY from the supplied AVAILABLE_LOOKBOOK_IMAGES list.
7. Never fabricate prices, store stock, or make unsupported attractiveness claims. Present AI suggestions clearly as tentative directions — never as confirmed user facts.`;

export async function discoverBeginnerStyleWithGemini(
  params: {
    context: BuiltStylistContext;
    onboardingAnswers: BeginnerOnboardingAnswers;
    visualReactions?: VisualDiscoveryReaction[];
    photos?: GeminiInlinePhotoInput[];
    budgetLabel: string;
    skipToAi?: boolean;
    requestAlternatives?: boolean;
  },
  caller?: GeminiInteractionCaller,
) {
  const ai = caller ?? defaultGeminiCaller();
  const model = getGeminiModel();
  const photos = params.photos ?? [];
  const validLookbookPaths = new Set(VISUAL_DISCOVERY_LOOKBOOK.map((c) => c.imageUrl));

  const photoMeta =
    photos.length > 0
      ? photos
          .map(
            (p, idx) =>
              `Reference Photo ${idx + 1}: angle=${p.photoType}${p.caption ? `, note="${p.caption}"` : ''}`,
          )
          .join('\n')
      : 'None attached (user skipped photos or photo sharing is off).';

  const promptText = `Guide this beginner user toward 2–3 personal style directions based on all connected discovery signals (Visual reactions, Conversational Q&A, saved profile, and optional photo observations).

${params.requestAlternatives ? 'IMPORTANT: The user requested FRESH ALTERNATIVE directions that explore new, gentler or different combinations rather than repeating previous rejected or identical suggestions.' : ''}

AVAILABLE_LOOKBOOK_IMAGES (cite exact imageUrl strings inside example_image_paths):
${JSON.stringify(
  VISUAL_DISCOVERY_LOOKBOOK.map((c) => ({
    imageUrl: c.imageUrl,
    styleTag: c.styleTag,
    mappedAesthetic: c.mappedAesthetic,
    colours: c.colours,
  })),
)}

Visual Discovery Reactions (love / similar / dislike / unsure):
${JSON.stringify(params.visualReactions ?? [])}

Beginner Questionnaire / Conversational Responses (any empty arrays were skipped by the user):
${JSON.stringify({
  skip_to_ai_requested: Boolean(params.skipToAi),
  everyday_occasions: params.onboardingAnswers.occasions,
  comfort_and_fit_feels: params.onboardingAnswers.fit_feels,
  comfortable_colours: params.onboardingAnswers.liked_colours,
  disliked_colours_or_styles: params.onboardingAnswers.disliked_colours_or_styles,
  impression_goals: params.onboardingAnswers.impression_goals,
  budget_tier: params.onboardingAnswers.budget_tier || 'Not specified',
  budget_target_label: params.budgetLabel,
  daily_lifestyle_note: params.onboardingAnswers.daily_lifestyle_note || '',
  current_habits: params.onboardingAnswers.current_habits || '',
  inspirations_note: params.onboardingAnswers.inspirations_note || '',
  skipped_questions: params.onboardingAnswers.skipped_questions,
})}

Attached Private Photographs (${photos.length}):
${photoMeta}

Existing Profile, Style Directions & Feedback History Context (strictly respect rejected/disliked directions and negative visual reactions):
${params.context.contextJson}

Return 2 or 3 thoughtfully contrasted style directions that feel welcoming, practical, and easy to understand.`;

  const inputPayload: unknown =
    photos.length > 0
      ? [
          { type: 'text', text: promptText },
          ...photos.map((p) => ({
            type: 'image',
            mime_type: p.mimeType,
            data: p.base64Data,
          })),
        ]
      : promptText;

  try {
    const response = await ai.create({
      model,
      input: inputPayload,
      system_instruction: BEGINNER_DISCOVERY_SYSTEM_INSTRUCTION,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: BEGINNER_DISCOVERY_JSON_SCHEMA,
      },
      generation_config: {
        thinking_level: photos.length > 0 ? 'medium' : 'low',
        max_output_tokens: 32768,
      },
      store: false,
    });

    const raw = extractInteractionJson(response);
    const parsed = aiBeginnerDiscoveryOutputSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AiServiceError(
        `Gemini returned an invalid beginner style discovery payload: ${parsed.error.issues[0]?.message ?? 'validation error'}`,
        502,
      );
    }

    const sanitizedPhotoObs = {
      visible_clothing_preferences: stripInferredMeasurements(
        parsed.data.photo_observations.visible_clothing_preferences,
      ),
      general_appearance_observations: stripInferredMeasurements(
        parsed.data.photo_observations.general_appearance_observations,
      ),
      visible_proportions: stripInferredMeasurements(
        parsed.data.photo_observations.visible_proportions,
      ),
      limitations:
        parsed.data.photo_observations.limitations ||
        (photos.length === 0
          ? 'No photographs were included in this session; suggestions are based on your answers and lifestyle preferences.'
          : 'Lighting and camera framing limit precision; exact body measurements or sizes are never estimated from photos.'),
    };

    const sanitizedDirections = parsed.data.style_directions.map((dir) => {
      const validPaths = (dir.example_image_paths ?? []).filter((p) => validLookbookPaths.has(p));
      if (validPaths.length === 0) {
        const matchCard = VISUAL_DISCOVERY_LOOKBOOK.find(
          (c) =>
            c.mappedAesthetic.toLowerCase() === dir.aesthetic.toLowerCase() ||
            c.styleTag.toLowerCase() === dir.aesthetic.toLowerCase(),
        );
        if (matchCard) validPaths.push(matchCard.imageUrl);
      }
      return {
        ...dir,
        practical_considerations: dir.practical_considerations ?? [],
        example_image_paths: validPaths,
      };
    });

    return {
      modelUsed: model,
      discovery: {
        ...parsed.data,
        style_directions: sanitizedDirections,
        photo_observations: sanitizedPhotoObs,
      },
    };
  } catch (err) {
    if (err instanceof SyntaxError) {
      throw new AiServiceError(
        'Gemini returned malformed JSON during style discovery.',
        502,
      );
    }
    throw classifyGeminiFailure(err);
  }
}

const DISCOVERY_CHAT_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    stylist_message: { type: 'string' },
    plain_explanation_note: { type: 'string' },
    next_topic_id: { type: 'string' },
    next_question: { type: 'string' },
    quick_reply_options: { type: 'array', items: { type: 'string' } },
    answered_topic_id: { type: 'string' },
    extracted_suggestions: {
      type: 'object',
      properties: {
        occasions: { type: 'array', items: { type: 'string' } },
        fit_feels: { type: 'array', items: { type: 'string' } },
        liked_colours: { type: 'array', items: { type: 'string' } },
        disliked_colours_or_styles: { type: 'array', items: { type: 'string' } },
        impression_goals: { type: 'array', items: { type: 'string' } },
        daily_lifestyle_note: { type: 'string' },
        current_habits: { type: 'string' },
        inspirations_note: { type: 'string' },
        budget_max_item: { type: ['number', 'null'] },
        budget_monthly: { type: ['number', 'null'] },
      },
      required: [
        'occasions',
        'fit_feels',
        'liked_colours',
        'disliked_colours_or_styles',
        'impression_goals',
        'daily_lifestyle_note',
        'current_habits',
        'inspirations_note',
      ],
    },
    ready_for_directions: { type: 'boolean' },
  },
  required: [
    'stylist_message',
    'plain_explanation_note',
    'next_topic_id',
    'next_question',
    'quick_reply_options',
    'answered_topic_id',
    'extracted_suggestions',
    'ready_for_directions',
  ],
};

const DISCOVERY_CHAT_SYSTEM_INSTRUCTION = `You are a friendly, calm personal fashion stylist guiding a complete beginner one step at a time during onboarding.

Strict Conversational Discovery Rules:
1. Ask ONLY ONE simple, natural everyday question per turn ("next_question"). NEVER ask multiple questions or overwhelm the user with checklists.
2. NEVER ask about topics listed in ALREADY_COVERED_OR_SKIPPED_TOPICS — always pick the next remaining unanswered topic from DISCOVERY_TOPICS (or if enough context exists, set ready_for_directions=true and offer to generate 2–3 style directions).
3. If the user skips a question (action="skip"), reassure them warmly ("No problem at all — we'll skip that!") and immediately move to the next uncovered topic.
4. Explain any fashion concept mentioned in simple everyday words inside "plain_explanation_note".
5. Extract useful preference clues from the user's answer into "extracted_suggestions" (mapping occasions cleanly to ${OCCASION_OPTIONS.join(', ')} and fit_feels to ${FIT_PREFERENCE_OPTIONS.join(', ')}) so the app can store them as tentative suggestions or confirmed profile details without ever inventing facts.
6. Provide 3-5 helpful, everyday tappable answers for "next_question" in "quick_reply_options" so a beginner doesn't even have to type if they prefer tapping.`;

export async function conductConversationalDiscoveryTurn(
  params: {
    context: BuiltStylistContext;
    history: StylistMessageRecord[];
    userMessage: string;
    action: 'start' | 'reply' | 'skip';
    skipTopicId?: string;
    answeredTopics: string[];
    skippedTopics: string[];
  },
  caller?: GeminiInteractionCaller,
) {
  const ai = caller ?? defaultGeminiCaller();
  const model = getGeminiModel();

  const coveredSet = new Set([...params.answeredTopics, ...params.skippedTopics]);
  if (params.skipTopicId) coveredSet.add(params.skipTopicId);

  const remainingTopics = CONVERSATIONAL_DISCOVERY_TOPICS.filter((t) => !coveredSet.has(t.id));

  const recentSteps = params.history.slice(-10).map((m) => ({
    type: m.role === 'assistant' ? ('model_output' as const) : ('user_input' as const),
    content: [{ type: 'text' as const, text: m.content }],
  }));

  const turnPrompt = `CONVERSATION TURN STATE:
- Action: ${params.action}
- Skipped Topic Now: ${params.skipTopicId || 'None'}
- ALREADY_COVERED_OR_SKIPPED_TOPICS (DO NOT REPEAT THESE): ${JSON.stringify(Array.from(coveredSet))}
- REMAINING_DISCOVERY_TOPICS: ${JSON.stringify(remainingTopics)}
- Existing Saved Owner Context: ${params.context.contextJson}

User Input This Turn: ${
    params.action === 'start'
      ? 'The user just opened Conversational Discovery. Greet them briefly like a friendly personal stylist and ask the first simple unanswered question.'
      : params.action === 'skip'
        ? `The user chose to skip topic "${params.skipTopicId || 'current'}". Acknowledge gently and ask one simple question about the next remaining topic.`
        : params.userMessage
  }`;

  try {
    const response = await ai.create({
      model,
      input: [
        ...recentSteps,
        {
          type: 'user_input',
          content: [{ type: 'text', text: turnPrompt }],
        },
      ],
      system_instruction: DISCOVERY_CHAT_SYSTEM_INSTRUCTION,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: DISCOVERY_CHAT_JSON_SCHEMA,
      },
      generation_config: {
        thinking_level: 'low',
        max_output_tokens: 16384,
      },
      store: false,
    });

    const raw = extractInteractionJson(response);
    const parsed = aiDiscoveryChatOutputSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AiServiceError(
        `Gemini returned an invalid discovery conversation format: ${parsed.error.issues[0]?.message ?? 'validation error'}`,
        502,
      );
    }

    return {
      modelUsed: model,
      turn: parsed.data,
    };
  } catch (err) {
    if (err instanceof SyntaxError) {
      throw new AiServiceError('Gemini returned malformed JSON in discovery chat.', 502);
    }
    throw classifyGeminiFailure(err);
  }
}
