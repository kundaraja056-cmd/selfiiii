import {
  aiProductComparisonOutputSchema,
  aiProductEvaluationOutputSchema,
  aiWeeklyDigestOutputSchema,
} from '@/lib/schemas';
import type {
  OutfitCombinationSuggestion,
  ProductEvaluationRecord,
  ProductRecord,
} from '@/lib/types';
import { getGeminiModel } from '@/server/ai/geminiConfig';
import type { BuiltStylistContext } from '@/server/ai/promptContext';
import {
  AiServiceError,
  classifyGeminiFailure,
  defaultGeminiCaller,
  extractInteractionJson,
  sanitizeReferencedIds,
  type GeminiInteractionCaller,
} from '@/server/ai/stylistService';

const OUTFIT_COMBO_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    outfit_name: { type: 'string' },
    occasion: { type: 'string' },
    owned_item_ids: { type: 'array', items: { type: 'string' } },
    product_ids: { type: 'array', items: { type: 'string' } },
    additional_pieces: { type: 'array', items: { type: 'string' } },
    styling_note: { type: 'string' },
  },
  required: [
    'outfit_name',
    'occasion',
    'owned_item_ids',
    'product_ids',
    'additional_pieces',
    'styling_note',
  ],
};

const PRODUCT_EVALUATION_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    verdict: { type: 'string' },
    purchase_priority: { type: 'string' },
    colour_compatibility: { type: 'string' },
    style_compatibility: { type: 'string' },
    preference_suitability: { type: 'string' },
    wardrobe_compatibility: { type: 'string' },
    budget_suitability: { type: 'string' },
    versatility: { type: 'string' },
    verdict_reasoning: { type: 'string' },
    limitations: { type: 'string' },
    outfit_combinations: { type: 'array', items: OUTFIT_COMBO_JSON_SCHEMA },
  },
  required: [
    'verdict',
    'purchase_priority',
    'colour_compatibility',
    'style_compatibility',
    'preference_suitability',
    'wardrobe_compatibility',
    'budget_suitability',
    'versatility',
    'verdict_reasoning',
    'limitations',
    'outfit_combinations',
  ],
};

const PRODUCT_COMPARISON_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    recommended_product_id: { type: 'string' },
    recommendation_summary: { type: 'string' },
    reasoning: { type: 'string' },
    price_comparison: { type: 'string' },
    colour_comparison: { type: 'string' },
    style_comparison: { type: 'string' },
    versatility_comparison: { type: 'string' },
    wardrobe_compatibility_comparison: { type: 'string' },
    preferences_comparison: { type: 'string' },
    item_notes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          product_id: { type: 'string' },
          verdict: { type: 'string' },
          strengths: { type: 'array', items: { type: 'string' } },
          drawbacks: { type: 'array', items: { type: 'string' } },
        },
        required: ['product_id', 'verdict', 'strengths', 'drawbacks'],
      },
    },
    limitations: { type: 'string' },
  },
  required: [
    'recommended_product_id',
    'recommendation_summary',
    'reasoning',
    'price_comparison',
    'colour_comparison',
    'style_comparison',
    'versatility_comparison',
    'wardrobe_compatibility_comparison',
    'preferences_comparison',
    'item_notes',
    'limitations',
  ],
};

const WEEKLY_DIGEST_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    week_label: { type: 'string' },
    summary: { type: 'string' },
    recommended_outfits: { type: 'array', items: OUTFIT_COMBO_JSON_SCHEMA },
    new_fashion_ideas: { type: 'array', items: { type: 'string' } },
    products_worth_considering: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          product_id: { type: 'string' },
          verdict: { type: 'string' },
          reason: { type: 'string' },
        },
        required: ['product_id', 'verdict', 'reason'],
      },
    },
    existing_wardrobe_combinations: { type: 'array', items: OUTFIT_COMBO_JSON_SCHEMA },
    potential_wardrobe_gaps: { type: 'array', items: { type: 'string' } },
    limitations: { type: 'string' },
  },
  required: [
    'week_label',
    'summary',
    'recommended_outfits',
    'new_fashion_ideas',
    'products_worth_considering',
    'existing_wardrobe_combinations',
    'potential_wardrobe_gaps',
    'limitations',
  ],
};

const SHOPPING_AGENT_SYSTEM_INSTRUCTION = `You are "My Digital Wardrobe Personal AI Shopping Agent", a candid, practical menswear buyer acting exclusively for this single owner.
Strict Rules:
1. Base EVERY judgment ONLY on the actual stored owner_style_profile, latest_appearance_analysis, saved_discover_products, owned_wardrobe_items (when wardrobe_shared is true), and feedback_history_context.
2. NEVER invent product prices, discounts, stock availability, fabric specs, or brands. If a product has price=null or missing colour/description, state that transparently in budget_suitability and limitations.
3. NEVER make unsupported claims about how attractive the owner will look (no body or attractiveness flattery). Judge strictly on colour harmony, style alignment, stated fit preferences, versatility, budget, and wardrobe pairing.
4. For outfit combinations: reference ONLY owned_item_ids that exist verbatim in owned_wardrobe_items and product_ids that exist verbatim in saved_discover_products. Put unowned staple items (e.g. "Minimal watch" or "White sneakers" if not logged in owned_wardrobe_items) in additional_pieces rather than pretending they are owned.
5. Respect privacy_permissions: if wardrobe_shared is false or owned_wardrobe_items is empty, state transparently that owned garments are hidden/empty rather than fabricating wardrobe matches.
6. Verdicts:
   - BUY: strong alignment with preferences, colour palette, wardrobe compatibility, and budget.
   - CONSIDER: potentially useful, but carries clear trade-offs (e.g. near/over budget, missing info, partial aesthetic overlap, or duplicate risk).
   - SKIP: conflicts with disliked styles, rejected feedback, budget ceiling, or duplicates existing wardrobe pieces.
7. Do NOT claim the model is training itself.`;

function sanitizeOutfitCombos(
  combos: OutfitCombinationSuggestion[],
  validProductIds: Set<string>,
  validOwnedIds: Set<string>,
): OutfitCombinationSuggestion[] {
  return combos.map((combo) => ({
    ...combo,
    owned_item_ids: sanitizeReferencedIds(combo.owned_item_ids, validOwnedIds),
    product_ids: sanitizeReferencedIds(combo.product_ids, validProductIds),
  }));
}

export async function evaluateProductWithGemini(
  params: {
    context: BuiltStylistContext;
    product: ProductRecord;
  },
  caller?: GeminiInteractionCaller,
) {
  const ai = caller ?? defaultGeminiCaller();
  const model = getGeminiModel();

  const prompt = `Evaluate this saved Discover product for the owner across all 7 shopping dimensions and recommend concrete outfit combinations.

TARGET SAVED PRODUCT:
${JSON.stringify({
  id: params.product.id,
  name: params.product.name,
  brand: params.product.brand || params.product.platform,
  category: params.product.category,
  colour: params.product.colour || null,
  price: params.product.price,
  currency: params.product.currency,
  size: params.product.size || null,
  description: params.product.description || null,
  is_favourite: params.product.is_favourite,
})}

AUTHORITATIVE OWNER CONTEXT (JSON):
${params.context.contextJson}

Return:
- verdict: "BUY" | "CONSIDER" | "SKIP"
- purchase_priority: "high" | "medium" | "low"
- Detailed explanation for: colour_compatibility, style_compatibility, preference_suitability, wardrobe_compatibility, budget_suitability, versatility, verdict_reasoning, and honest limitations.
- 1 to 3 outfit_combinations pairing this product (product_ids: ["${params.product.id}"]) with actual owned_item_ids (when shared) or clearly separated additional_pieces.`;

  try {
    const response = await ai.create({
      model,
      input: prompt,
      system_instruction: SHOPPING_AGENT_SYSTEM_INSTRUCTION,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: PRODUCT_EVALUATION_JSON_SCHEMA,
      },
      generation_config: {
        thinking_level: 'low',
        max_output_tokens: 32768,
      },
      store: false,
    });

    const raw = extractInteractionJson(response);
    const parsed = aiProductEvaluationOutputSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AiServiceError(
        `Gemini returned an invalid product evaluation structure: ${parsed.error.issues[0]?.message ?? 'validation error'}`,
        502,
      );
    }

    const allowedProductScope = new Set(params.context.validProductIds);
    allowedProductScope.add(params.product.id);

    return {
      modelUsed: model,
      evaluation: {
        ...parsed.data,
        outfit_combinations: sanitizeOutfitCombos(
          parsed.data.outfit_combinations,
          allowedProductScope,
          params.context.validOwnedIds,
        ),
      },
    };
  } catch (err) {
    if (err instanceof SyntaxError) {
      throw new AiServiceError('Gemini returned malformed JSON during product evaluation.', 502);
    }
    throw classifyGeminiFailure(err);
  }
}

export async function compareProductsWithGemini(
  params: {
    context: BuiltStylistContext;
    productsToCompare: ProductRecord[];
  },
  caller?: GeminiInteractionCaller,
) {
  if (params.productsToCompare.length < 2) {
    throw new AiServiceError('Select at least 2 saved products to compare.', 400);
  }

  const ai = caller ?? defaultGeminiCaller();
  const model = getGeminiModel();
  const comparedIds = new Set(params.productsToCompare.map((p) => p.id));

  const prompt = `Compare these ${params.productsToCompare.length} saved Discover products side-by-side and advise which one is the smartest purchase for this owner (or none if none fits).

PRODUCTS TO COMPARE:
${JSON.stringify(
  params.productsToCompare.map((p) => ({
    id: p.id,
    name: p.name,
    brand: p.brand || p.platform,
    category: p.category,
    colour: p.colour || null,
    price: p.price,
    currency: p.currency,
    size: p.size || null,
    description: p.description || null,
  })),
)}

AUTHORITATIVE OWNER CONTEXT (JSON):
${params.context.contextJson}

Compare explicitly across: price, colour, style, versatility, wardrobe compatibility, and personal preferences. Cite exact product_id values from PRODUCTS TO COMPARE only (or "" for recommended_product_id if none is worth buying).`;

  try {
    const response = await ai.create({
      model,
      input: prompt,
      system_instruction: SHOPPING_AGENT_SYSTEM_INSTRUCTION,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: PRODUCT_COMPARISON_JSON_SCHEMA,
      },
      generation_config: {
        thinking_level: 'medium',
        max_output_tokens: 32768,
      },
      store: false,
    });

    const raw = extractInteractionJson(response);
    const parsed = aiProductComparisonOutputSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AiServiceError(
        `Gemini returned an invalid product comparison structure: ${parsed.error.issues[0]?.message ?? 'validation error'}`,
        502,
      );
    }

    const recommendedProductId = comparedIds.has(parsed.data.recommended_product_id)
      ? parsed.data.recommended_product_id
      : null;

    const itemNotes = parsed.data.item_notes.filter((note) => comparedIds.has(note.product_id));

    return {
      modelUsed: model,
      comparison: {
        ...parsed.data,
        recommended_product_id: recommendedProductId,
        item_notes: itemNotes,
      },
    };
  } catch (err) {
    if (err instanceof SyntaxError) {
      throw new AiServiceError('Gemini returned malformed JSON during product comparison.', 502);
    }
    throw classifyGeminiFailure(err);
  }
}

export async function generateWeeklyFashionDigestWithGemini(
  params: {
    context: BuiltStylistContext;
    evaluations: ProductEvaluationRecord[];
    weekLabel?: string;
  },
  caller?: GeminiInteractionCaller,
) {
  const ai = caller ?? defaultGeminiCaller();
  const model = getGeminiModel();
  const label =
    params.weekLabel ||
    `Week of ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;

  const prompt = `Create the owner's Weekly Fashion Assistant summary for "${label}" using ONLY stored profile, saved products, existing wardrobe, and prior evaluations/feedback.

EXISTING PRODUCT EVALUATIONS:
${JSON.stringify(
  params.evaluations.slice(0, 20).map((e) => ({
    product_id: e.product_id,
    verdict: e.verdict,
    purchase_priority: e.purchase_priority,
    reasoning: e.verdict_reasoning.slice(0, 200),
  })),
)}

AUTHORITATIVE OWNER CONTEXT (JSON):
${params.context.contextJson}

Include:
1. recommended_outfits (practical outfits for the owner's preferred occasions)
2. new_fashion_ideas (fresh directions aligned with aesthetics & colour profile)
3. products_worth_considering (ONLY verified saved_discover_products IDs with actual stored prices)
4. existing_wardrobe_combinations (ONLY verified owned_wardrobe_items IDs when shared; leave empty and explain in limitations if wardrobe sharing is off/empty)
5. potential_wardrobe_gaps (versatile gaps grounded in missing categories relative to preferred occasions)`;

  try {
    const response = await ai.create({
      model,
      input: prompt,
      system_instruction: SHOPPING_AGENT_SYSTEM_INSTRUCTION,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: WEEKLY_DIGEST_JSON_SCHEMA,
      },
      generation_config: {
        thinking_level: 'medium',
        max_output_tokens: 32768,
      },
      store: false,
    });

    const raw = extractInteractionJson(response);
    const parsed = aiWeeklyDigestOutputSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AiServiceError(
        `Gemini returned an invalid weekly fashion summary: ${parsed.error.issues[0]?.message ?? 'validation error'}`,
        502,
      );
    }

    return {
      modelUsed: model,
      digest: {
        ...parsed.data,
        week_label: parsed.data.week_label || label,
        recommended_outfits: sanitizeOutfitCombos(
          parsed.data.recommended_outfits,
          params.context.validProductIds,
          params.context.validOwnedIds,
        ),
        existing_wardrobe_combinations: sanitizeOutfitCombos(
          parsed.data.existing_wardrobe_combinations,
          params.context.validProductIds,
          params.context.validOwnedIds,
        ),
        products_worth_considering: parsed.data.products_worth_considering.filter((p) =>
          params.context.validProductIds.has(p.product_id),
        ),
      },
    };
  } catch (err) {
    if (err instanceof SyntaxError) {
      throw new AiServiceError('Gemini returned malformed JSON during weekly summary.', 502);
    }
    throw classifyGeminiFailure(err);
  }
}
