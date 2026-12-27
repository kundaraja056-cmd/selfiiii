// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  compareProductsRequestSchema,
  createInspirationSchema,
  evaluateProductRequestSchema,
} from '@/lib/schemas';
import type {
  OwnedClothingRecord,
  ProductEvaluationRecord,
  ProductRecord,
  ProfileRecord,
  StylePreferenceRecord,
} from '@/lib/types';
import { buildStylistContext } from '@/server/ai/promptContext';
import type { GeminiInteractionCaller } from '@/server/ai/stylistService';
import { calculateShoppingBudgetSummary } from '@/server/shopping/budgetEngine';
import {
  compareProductsWithGemini,
  evaluateProductWithGemini,
  generateWeeklyFashionDigestWithGemini,
} from '@/server/shopping/shoppingService';

const OWNER_PROFILE: ProfileRecord = {
  id: '00000000-0000-4000-8000-000000000001',
  owner_email: 'owner@atelier.com',
  name: 'Aarav',
  height: '180 cm',
  weight: null,
  chest: null,
  waist: null,
  shoulders: null,
  inseam: null,
  collar: null,
  preferred_sizes: { top: 'M', bottom: '32', shoes: 'UK 9' },
  skin_tone: 'Medium — Warm Undertone',
  preferred_colours: ['White', 'Ivory', 'Navy', 'Olive'],
  shopping_budget_currency: '₹',
  shopping_budget_max_item: 3500,
  shopping_budget_monthly: 8000,
  preferred_brands: ['UNIQLO', 'COS'],
  fit_preferences: ['Relaxed / Straight'],
  favourite_categories: ['T-shirts', 'Jeans', 'Shoes'],
  preferred_occasions: ['College / Daily Campus', 'Smart Casual'],
  disliked_styles: ['Neon colours', 'Skinny jeans'],
  style_notes: 'Clean everyday basics.',
  privacy_settings: {
    share_photos_with_ai: true,
    share_wardrobe_with_ai: true,
    share_products_with_ai: true,
  },
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

const PRODUCTS: ProductRecord[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    user_id: OWNER_PROFILE.id,
    name: 'White Oversized Heavyweight T-shirt',
    image_path: null,
    external_image_url: 'https://example.com/tee.jpg',
    display_image_url: 'https://example.com/tee.jpg',
    product_url: 'https://example.com/tee',
    brand: 'UNIQLO',
    category: 'T-shirts',
    colour: 'White',
    price: 1490,
    currency: '₹',
    size: 'M',
    description: 'Relaxed drop-shoulder heavyweight cotton',
    platform: 'UNIQLO',
    source_type: 'url',
    is_favourite: true,
    is_inspiration: false,
    purchase_priority: 'high',
    planned_for_month: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    user_id: OWNER_PROFILE.id,
    name: 'Neon Oversized Graphic Hoodie',
    image_path: null,
    external_image_url: 'https://example.com/hoodie.jpg',
    display_image_url: 'https://example.com/hoodie.jpg',
    product_url: '',
    brand: 'StreetBrand',
    category: 'Hoodies',
    colour: 'Neon Lime',
    price: 4500,
    currency: '₹',
    size: 'M',
    description: 'Bright neon print',
    platform: 'Manual',
    source_type: 'manual',
    is_favourite: false,
    is_inspiration: false,
    purchase_priority: 'low',
    planned_for_month: false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    user_id: OWNER_PROFILE.id,
    name: 'Unpriced Vintage Suede Loafer',
    image_path: null,
    external_image_url: 'https://example.com/loafer.jpg',
    display_image_url: 'https://example.com/loafer.jpg',
    product_url: '',
    brand: 'Vintage',
    category: 'Shoes',
    colour: 'Espresso',
    price: null,
    currency: '₹',
    size: 'UK 9',
    description: '',
    platform: 'Screenshot',
    source_type: 'screenshot',
    is_favourite: false,
    is_inspiration: true,
    purchase_priority: 'medium',
    planned_for_month: false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const OWNED: OwnedClothingRecord[] = [
  {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    user_id: OWNER_PROFILE.id,
    name: 'Blue Straight-Fit Jeans',
    image_path: 'owner/wardrobe/jeans.jpg',
    display_image_url: 'https://signed.local/jeans.jpg',
    category: 'Jeans',
    colour: 'Indigo Blue',
    brand: 'Levi’s',
    size: '32',
    laundry_status: 'Clean',
    last_worn: null,
    wear_count: 4,
    notes: '',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    user_id: OWNER_PROFILE.id,
    name: 'White Minimalist Sneakers',
    image_path: 'owner/wardrobe/sneakers.jpg',
    display_image_url: 'https://signed.local/sneakers.jpg',
    category: 'Shoes',
    colour: 'White',
    brand: 'Veja',
    size: 'UK 9',
    laundry_status: 'Clean',
    last_worn: null,
    wear_count: 10,
    notes: '',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const PREFS: StylePreferenceRecord[] = [
  {
    id: '44444444-4444-4444-8444-444444444444',
    user_id: OWNER_PROFILE.id,
    aesthetic: 'Minimalist',
    priority: 1,
    notes: '',
    created_at: new Date().toISOString(),
  },
];

describe('Phase 4: Shopping Agent Evaluation, Budget, Comparison, Discovery & Weekly Assistant', () => {
  it('evaluates a saved product with BUY/CONSIDER/SKIP verdict, 7 dimensions, and sanitized owned outfit pairings', async () => {
    const ctx = buildStylistContext({
      profile: OWNER_PROFILE,
      stylePreferences: PREFS,
      appearanceAnalyses: [],
      products: PRODUCTS,
      ownedClothing: OWNED,
      feedbackHistory: [],
      focusProduct: PRODUCTS[0],
    });

    let systemText = '';
    const mockCaller: GeminiInteractionCaller = {
      create: async (params) => {
        systemText = params.system_instruction ?? '';
        return {
          status: 'completed',
          output_text: JSON.stringify({
            verdict: 'BUY',
            purchase_priority: 'high',
            colour_compatibility: 'Crisp white sits inside your core White/Ivory palette.',
            style_compatibility: 'Matches Minimalist relaxed-fit preferences.',
            preference_suitability: 'Relaxed cut aligns with your stated fit preferences.',
            wardrobe_compatibility: 'Pairs directly with your Blue Straight-Fit Jeans and White Minimalist Sneakers.',
            budget_suitability: '₹1,490 is well within your ₹3,500 per-item ceiling.',
            versatility: 'High year-round layering utility across campus and smart-casual outfits.',
            verdict_reasoning: 'Strong match on palette, relaxed fit, wardrobe synergy, and budget.',
            limitations: 'Heavyweight cotton may feel warm in peak midday heat.',
            outfit_combinations: [
              {
                outfit_name: 'Clean Campus Monochrome Base',
                occasion: 'College / Daily Campus',
                owned_item_ids: [OWNED[0].id, OWNED[1].id, 'fabricated-owned-id'],
                product_ids: [PRODUCTS[0].id],
                additional_pieces: ['Minimal watch'],
                styling_note: 'Half-tuck or wear relaxed over straight indigo denim with white sneakers.',
              },
            ],
          }),
        };
      },
    };

    const res = await evaluateProductWithGemini(
      { context: ctx, product: PRODUCTS[0] },
      mockCaller,
    );

    expect(systemText).toMatch(/NEVER make unsupported claims about how attractive/i);
    expect(res.evaluation.verdict).toBe('BUY');
    expect(res.evaluation.outfit_combinations[0].owned_item_ids).toEqual([OWNED[0].id, OWNED[1].id]);
    expect(res.evaluation.outfit_combinations[0].additional_pieces).toEqual(['Minimal watch']);
  });

  it('computes accurate Shopping Budget totals, remaining budget, and never invents unrecorded prices', () => {
    const evals: ProductEvaluationRecord[] = [
      {
        id: 'ev-1',
        user_id: OWNER_PROFILE.id,
        product_id: PRODUCTS[0].id,
        verdict: 'BUY',
        purchase_priority: 'high',
        colour_compatibility: '',
        style_compatibility: '',
        preference_suitability: '',
        wardrobe_compatibility: '',
        budget_suitability: '',
        versatility: '',
        verdict_reasoning: '',
        limitations: '',
        outfit_combinations: [],
        model_used: 'gemini-helium',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: 'ev-2',
        user_id: OWNER_PROFILE.id,
        product_id: PRODUCTS[1].id,
        verdict: 'SKIP',
        purchase_priority: 'low',
        colour_compatibility: '',
        style_compatibility: '',
        preference_suitability: '',
        wardrobe_compatibility: '',
        budget_suitability: '',
        versatility: '',
        verdict_reasoning: '',
        limitations: '',
        outfit_combinations: [],
        model_used: 'gemini-helium',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ];

    const summary = calculateShoppingBudgetSummary(OWNER_PROFILE, PRODUCTS, evals);

    expect(summary.monthly_budget).toBe(8000);
    expect(summary.max_per_item).toBe(3500);
    expect(summary.priced_count).toBe(2);
    expect(summary.unpriced_count).toBe(1);
    expect(summary.wishlist_total_primary).toBe(5990); // 1490 + 4500 (never invents price for PRODUCTS[2])
    expect(summary.planned_total_primary).toBe(1490);
    expect(summary.high_priority_total_primary).toBe(1490);
    expect(summary.estimated_remaining_after_planned).toBe(6510);
    expect(summary.estimated_remaining_after_wishlist).toBe(2010);

    // Items sorted by priority (high first) and unpriced remains null
    expect(summary.items[0].product_id).toBe(PRODUCTS[0].id);
    expect(summary.items[0].within_item_cap).toBe(true);
    const unpricedRow = summary.items.find((i) => i.product_id === PRODUCTS[2].id);
    expect(unpricedRow?.price).toBeNull();
    expect(unpricedRow?.within_item_cap).toBeNull();
    const overCapRow = summary.items.find((i) => i.product_id === PRODUCTS[1].id);
    expect(overCapRow?.within_item_cap).toBe(false);
  });

  it('compares two or more products across all 6 dimensions and strips invalid winner IDs', async () => {
    const ctx = buildStylistContext({
      profile: OWNER_PROFILE,
      stylePreferences: PREFS,
      appearanceAnalyses: [],
      products: PRODUCTS,
      ownedClothing: OWNED,
      feedbackHistory: [],
    });

    await expect(
      compareProductsWithGemini({ context: ctx, productsToCompare: [PRODUCTS[0]] }),
    ).rejects.toMatchObject({ statusCode: 400 });

    const mockCaller: GeminiInteractionCaller = {
      create: async () => ({
        status: 'completed',
        output_text: JSON.stringify({
          recommended_product_id: PRODUCTS[0].id,
          recommendation_summary: 'Choose White Oversized Heavyweight T-shirt over Neon Hoodie.',
          reasoning: 'Better budget fit, higher wardrobe compatibility, avoids disliked neon.',
          price_comparison: '₹1,490 vs ₹4,500 (₹3,010 lower and within ₹3,500 item cap).',
          colour_comparison: 'White fits core palette; Neon Lime conflicts with disliked styles.',
          style_comparison: 'Minimalist clean lines vs loud graphic streetwear.',
          versatility_comparison: 'White tee layers under any overshirt or jacket.',
          wardrobe_compatibility_comparison: 'Pairs immediately with owned Blue Jeans & White Sneakers.',
          preferences_comparison: 'Respects relaxed fit and avoids neon dislike.',
          item_notes: [
            {
              product_id: PRODUCTS[0].id,
              verdict: 'BUY',
              strengths: ['Under budget', 'High versatility'],
              drawbacks: ['Needs regular laundering'],
            },
            {
              product_id: PRODUCTS[1].id,
              verdict: 'SKIP',
              strengths: ['Warm fleece'],
              drawbacks: ['Over item cap', 'Neon colour is in disliked styles'],
            },
            {
              product_id: 'non-compared-id',
              verdict: 'BUY',
              strengths: [],
              drawbacks: [],
            },
          ],
          limitations: 'Based strictly on recorded product descriptions and pricing.',
        }),
      }),
    };

    const res = await compareProductsWithGemini(
      { context: ctx, productsToCompare: [PRODUCTS[0], PRODUCTS[1]] },
      mockCaller,
    );

    expect(res.comparison.recommended_product_id).toBe(PRODUCTS[0].id);
    expect(res.comparison.item_notes).toHaveLength(2);
  });

  it('generates Weekly Fashion Assistant digest grounded strictly in stored IDs', async () => {
    const ctx = buildStylistContext({
      profile: OWNER_PROFILE,
      stylePreferences: PREFS,
      appearanceAnalyses: [],
      products: PRODUCTS,
      ownedClothing: OWNED,
      feedbackHistory: [],
    });

    const mockCaller: GeminiInteractionCaller = {
      create: async () => ({
        status: 'completed',
        output_text: JSON.stringify({
          week_label: 'Week of Dec 26, 2026',
          summary: 'Focus on crisp breathable campus foundations with zero over-budget impulse buys.',
          recommended_outfits: [
            {
              outfit_name: 'Campus Minimal Uniform',
              occasion: 'College / Daily Campus',
              owned_item_ids: [OWNED[0].id, OWNED[1].id],
              product_ids: [PRODUCTS[0].id],
              additional_pieces: ['Minimal watch'],
              styling_note: 'Simple clean lines.',
            },
          ],
          new_fashion_ideas: ['Experiment with tonal ecru + indigo layering'],
          products_worth_considering: [
            {
              product_id: PRODUCTS[0].id,
              verdict: 'BUY',
              reason: 'Pairs with both clean jeans and sneakers under ₹1,500.',
            },
            {
              product_id: 'fabricated-product-id',
              verdict: 'BUY',
              reason: 'Should be filtered out.',
            },
          ],
          existing_wardrobe_combinations: [
            {
              outfit_name: 'Current Clean Denim Combo',
              occasion: 'Weekend Relaxed',
              owned_item_ids: [OWNED[0].id, OWNED[1].id],
              product_ids: [],
              additional_pieces: [],
              styling_note: 'Both items are Clean in your closet.',
            },
          ],
          potential_wardrobe_gaps: ['Lightweight olive or ecru overshirt for smart-casual layering'],
          limitations: 'One saved product (loafer) has no recorded price yet.',
        }),
      }),
    };

    const res = await generateWeeklyFashionDigestWithGemini(
      { context: ctx, evaluations: [] },
      mockCaller,
    );

    expect(res.digest.products_worth_considering).toHaveLength(1);
    expect(res.digest.products_worth_considering[0].product_id).toBe(PRODUCTS[0].id);
    expect(res.digest.existing_wardrobe_combinations[0].owned_item_ids).toEqual([
      OWNED[0].id,
      OWNED[1].id,
    ]);
    expect(res.digest.potential_wardrobe_gaps).toHaveLength(1);
  });

  it('validates Phase 4 Zod schemas and SQL RLS migration', () => {
    expect(
      evaluateProductRequestSchema.safeParse({
        productId: '11111111-1111-4111-8111-111111111111',
      }).success,
    ).toBe(true);
    expect(
      compareProductsRequestSchema.safeParse({
        productIds: ['11111111-1111-4111-8111-111111111111'],
      }).success,
    ).toBe(false);
    expect(
      createInspirationSchema.safeParse({
        title: 'Ecru Summer Look',
        external_image_url: 'https://example.com/look.jpg',
        linked_styles: ['Old Money'],
      }).success,
    ).toBe(true);

    const sqlPath = path.resolve(
      process.cwd(),
      'supabase/migrations/0004_phase4_shopping_agent.sql',
    );
    const sql = fs.readFileSync(sqlPath, 'utf8');
    expect(sql).toContain('alter table public.product_evaluations enable row level security;');
    expect(sql).toContain('alter table public.product_comparisons enable row level security;');
    expect(sql).toContain('alter table public.fashion_inspirations enable row level security;');
    expect(sql).toContain('alter table public.weekly_digests enable row level security;');
  });
});
