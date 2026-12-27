// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  confirmStyleAnalysisSchema,
  generateRecommendationsRequestSchema,
  profilePatchSchema,
  recommendationFeedbackSchema,
  styleAnalysisRequestSchema,
  stylistChatRequestSchema,
} from '@/lib/schemas';
import type {
  AppearanceAnalysisRecord,
  OwnedClothingRecord,
  ProductRecord,
  ProfileRecord,
  StylePreferenceRecord,
  StyleRecommendationRecord,
} from '@/lib/types';
import {
  getGeminiApiKey,
  getGeminiModel,
  isGeminiConfigured,
  resolveGeminiModel,
} from '@/server/ai/geminiConfig';
import { buildStylistContext } from '@/server/ai/promptContext';
import {
  AiServiceError,
  analyzePersonalAppearanceWithGemini,
  chatWithStylistGemini,
  generateFashionRecommendationsGemini,
  stripInferredMeasurements,
  type GeminiInteractionCaller,
} from '@/server/ai/stylistService';

const BASE_PROFILE: ProfileRecord = {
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
  preferred_colours: ['Olive', 'Ivory', 'Navy'],
  shopping_budget_currency: '₹',
  shopping_budget_max_item: 3500,
  shopping_budget_monthly: 12000,
  preferred_brands: ['COS', 'UNIQLO'],
  fit_preferences: ['Relaxed / Straight'],
  favourite_categories: ['Shirts', 'Trousers'],
  preferred_occasions: ['College / Daily Campus', 'Smart Casual'],
  disliked_styles: ['Skinny jeans', 'Neon colours'],
  style_notes: 'Breathable cotton and linen preferred.',
  privacy_settings: {
    share_photos_with_ai: true,
    share_wardrobe_with_ai: true,
    share_products_with_ai: true,
  },
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

const SAMPLE_PRODUCTS: ProductRecord[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    user_id: BASE_PROFILE.id,
    name: 'Relaxed Ecru Linen Overshirt',
    image_path: null,
    external_image_url: 'https://example.com/overshirt.jpg',
    product_url: 'https://example.com/overshirt',
    brand: 'UNIQLO',
    category: 'Shirts',
    colour: 'Ivory',
    price: 2990,
    currency: '₹',
    size: 'M',
    description: 'Relaxed linen blend',
    platform: 'UNIQLO',
    source_type: 'manual',
    is_favourite: true,
    is_inspiration: false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const SAMPLE_OWNED: OwnedClothingRecord[] = [
  {
    id: '22222222-2222-4222-8222-222222222222',
    user_id: BASE_PROFILE.id,
    name: 'Charcoal Pleated Chinos',
    image_path: 'owner/wardrobe/chinos.jpg',
    category: 'Trousers',
    colour: 'Charcoal',
    brand: 'COS',
    size: '32',
    laundry_status: 'Clean',
    last_worn: null,
    wear_count: 3,
    notes: '',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const SAMPLE_PREFS: StylePreferenceRecord[] = [
  {
    id: '33333333-3333-4333-8333-333333333333',
    user_id: BASE_PROFILE.id,
    aesthetic: 'Smart Casual',
    priority: 1,
    notes: '',
    created_at: new Date().toISOString(),
  },
];

describe('Phase 2: Gemini Interactions API, Context Privacy, Stylist & Feedback Schemas', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...origEnv };
  });

  afterEach(() => {
    process.env = origEnv;
  });

  it('validates server-only Gemini configuration, current default model, and deprecated model substitution', () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_API_KEY;
    delete process.env.GEMINI_MODEL;
    expect(isGeminiConfigured()).toBe(false);
    expect(getGeminiApiKey()).toBeNull();
    expect(getGeminiModel()).toBe('gemini-helium');

    process.env.GEMINI_API_KEY = 'test-server-key-value';
    process.env.GEMINI_MODEL = 'gemini-4-neon';
    expect(isGeminiConfigured()).toBe(true);
    expect(resolveGeminiModel()).toEqual({ model: 'gemini-4-neon', substitutedFrom: null });

    // Legacy/deprecated models automatically substitute to gemini-helium with note
    process.env.GEMINI_MODEL = 'gemini-2.5-flash';
    expect(resolveGeminiModel()).toEqual({
      model: 'gemini-helium',
      substitutedFrom: 'gemini-2.5-flash',
    });

    process.env.GEMINI_MODEL = 'gemini-3.6-flash';
    expect(resolveGeminiModel()).toEqual({
      model: 'gemini-helium',
      substitutedFrom: 'gemini-3.6-flash',
    });
  });

  it('respects privacy flags and omits owned wardrobe and products when disabled', () => {
    const restrictedProfile: ProfileRecord = {
      ...BASE_PROFILE,
      privacy_settings: {
        share_photos_with_ai: false,
        share_wardrobe_with_ai: false,
        share_products_with_ai: false,
      },
    };

    const ctx = buildStylistContext({
      profile: restrictedProfile,
      stylePreferences: SAMPLE_PREFS,
      appearanceAnalyses: [],
      products: SAMPLE_PRODUCTS,
      ownedClothing: SAMPLE_OWNED,
      feedbackHistory: [],
      focusProduct: SAMPLE_PRODUCTS[0],
    });

    expect(ctx.validProductIds.size).toBe(0);
    expect(ctx.validOwnedIds.size).toBe(0);
    expect(ctx.missingSignals).toContain('owned wardrobe sharing disabled in Privacy Settings');
    expect(ctx.missingSignals).toContain(
      'saved Discover products sharing disabled in Privacy Settings',
    );
    expect(ctx.contextJson).not.toContain('Charcoal Pleated Chinos');
    expect(ctx.contextJson).not.toContain('Relaxed Ecru Linen Overshirt');
    expect(ctx.contextObject.focus_product_for_evaluation).toBeNull();
  });

  it('prefers confirmed appearance analysis and includes feedback context without attaching raw photos', () => {
    const unconfirmedNewer: AppearanceAnalysisRecord = {
      id: '44444444-4444-4444-8444-444444444449',
      user_id: BASE_PROFILE.id,
      source_photo_ids: [],
      model_used: 'gemini-helium',
      visible_clothing_preferences: ['Draft unconfirmed cue'],
      general_appearance_observations: ['Draft observation'],
      visible_proportions: ['Draft proportion'],
      colours_to_experiment: ['Slate Blue'],
      silhouettes_to_explore: ['Boxy jackets'],
      suitable_aesthetics: ['Minimalist'],
      reasoning: 'Draft',
      limitations: 'Draft',
      owner_confirmed: false,
      owner_corrections: '',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const confirmedAnalysis: AppearanceAnalysisRecord = {
      id: '44444444-4444-4444-8444-444444444444',
      user_id: BASE_PROFILE.id,
      source_photo_ids: [],
      model_used: 'gemini-helium',
      visible_clothing_preferences: ['Clean camp collars'],
      general_appearance_observations: ['Neutral warm lighting'],
      visible_proportions: ['Balanced shoulder line'],
      colours_to_experiment: ['Sage', 'Espresso'],
      silhouettes_to_explore: ['Relaxed straight trousers'],
      suitable_aesthetics: ['Old Money', 'Minimalist'],
      reasoning: 'Matches earth palette.',
      limitations: 'Indoor lighting limits tone accuracy.',
      owner_confirmed: true,
      owner_corrections: 'Prefer slightly cropped jackets.',
      created_at: new Date(Date.now() - 60_000).toISOString(),
      updated_at: new Date(Date.now() - 60_000).toISOString(),
    };

    const feedbackRec: StyleRecommendationRecord = {
      id: '55555555-5555-4555-8555-555555555555',
      user_id: BASE_PROFILE.id,
      source: 'recommendation_engine',
      recommendation_type: 'outfit',
      title: 'Distressed Ripped Skinny Denim',
      category: 'Jeans',
      occasion: 'College',
      aesthetic: 'Streetwear',
      suggested_colours: ['Washed Cyan'],
      reasoning: 'Sample prior item',
      pairing_notes: '',
      estimated_budget: '₹3,000',
      limitations: '',
      confidence_level: 'low',
      referenced_product_ids: [],
      referenced_owned_ids: [],
      feedback_status: 'rejected',
      feedback_note: 'Too distressed and tight.',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const ctx = buildStylistContext({
      profile: BASE_PROFILE,
      stylePreferences: SAMPLE_PREFS,
      appearanceAnalyses: [unconfirmedNewer, confirmedAnalysis],
      products: SAMPLE_PRODUCTS,
      ownedClothing: SAMPLE_OWNED,
      feedbackHistory: [feedbackRec],
    });

    expect(ctx.validProductIds.has(SAMPLE_PRODUCTS[0].id)).toBe(true);
    expect(ctx.validOwnedIds.has(SAMPLE_OWNED[0].id)).toBe(true);
    expect(ctx.contextJson).toContain('Prefer slightly cropped jackets.');
    expect(ctx.contextJson).not.toContain('Draft unconfirmed cue');
    expect(ctx.contextJson).toContain('Distressed Ripped Skinny Denim');
    expect((ctx.contextObject.privacy_permissions as Record<string, unknown>).raw_photos_attached).toBe(
      false,
    );
  });

  it('runs multimodal appearance analysis via Interactions API with store=false and strips inferred measurements', async () => {
    const ctx = buildStylistContext({
      profile: BASE_PROFILE,
      stylePreferences: SAMPLE_PREFS,
      appearanceAnalyses: [],
      products: SAMPLE_PRODUCTS,
      ownedClothing: SAMPLE_OWNED,
      feedbackHistory: [],
    });

    const captured: { params?: Record<string, unknown> } = {};
    const mockCaller: GeminiInteractionCaller = {
      create: async (params) => {
        captured.params = params as Record<string, unknown>;
        return {
          status: 'completed',
          output_text: JSON.stringify({
            visible_clothing_preferences: ['Structured cotton collars', 'Minimal contrast layering'],
            general_appearance_observations: [
              'Well-balanced warm skin contrast with olive and off-white',
            ],
            visible_proportions: [
              'Relaxed shoulder drape works well with high-rise straight bottoms',
              'Waist: 32 inches',
              'Clothing size: M',
            ],
            colours_to_experiment: ['Sage', 'Espresso', 'Warm Stone'],
            silhouettes_to_explore: ['Boxy overshirts', 'Pleated straight trousers'],
            suitable_aesthetics: ['Smart Casual', 'Old Money', 'Minimalist'],
            reasoning: 'Earth-toned neutrals harmonize with warm undertones without forcing rigid styling.',
            limitations:
              'Head-to-toe footwear proportion not visible in portrait framing; measurements never estimated.',
          }),
        };
      },
    };

    const out = await analyzePersonalAppearanceWithGemini(
      {
        context: ctx,
        photos: [
          {
            id: '66666666-6666-4666-8666-666666666666',
            photoType: 'front',
            caption: 'Natural window light',
            mimeType: 'image/jpeg',
            base64Data: 'dGVzdA==',
          },
        ],
        focusNotes: 'College smart casual ideas',
      },
      mockCaller,
    );

    expect(captured.params?.model).toBe('gemini-helium');
    expect(captured.params?.store).toBe(false);
    expect((captured.params?.response_format as Record<string, unknown>)?.mime_type).toBe(
      'application/json',
    );
    expect(out.analysis.colours_to_experiment).toContain('Sage');
    expect(out.analysis.suitable_aesthetics).toContain('Old Money');
    expect(out.analysis.visible_proportions).toEqual([
      'Relaxed shoulder drape works well with high-rise straight bottoms',
    ]);
  });

  it('handles Stylist Chat via Interactions API, enforces store=false, preserves multi-turn steps, and strips fabricated IDs', async () => {
    const ctx = buildStylistContext({
      profile: BASE_PROFILE,
      stylePreferences: SAMPLE_PREFS,
      appearanceAnalyses: [],
      products: SAMPLE_PRODUCTS,
      ownedClothing: SAMPLE_OWNED,
      feedbackHistory: [],
      focusProduct: SAMPLE_PRODUCTS[0],
    });

    let capturedInput: unknown;
    const mockCaller: GeminiInteractionCaller = {
      create: async (params) => {
        capturedInput = params.input;
        return {
          status: 'completed',
          output_text: JSON.stringify({
            reply:
              'For college, pair your Charcoal Pleated Chinos with the Relaxed Ecru Linen Overshirt (₹2,990, comfortably within your ₹3,500 budget).',
            clarification_needed: '',
            referenced_product_ids: [
              SAMPLE_PRODUCTS[0].id,
              '99999999-9999-4999-8999-999999999999',
            ],
            referenced_owned_ids: [SAMPLE_OWNED[0].id, 'fake-owned-id'],
            recommendations: [
              {
                title: 'College Breathable Smart-Casual Set',
                recommendation_type: 'outfit',
                category: 'Shirts',
                occasion: 'College / Daily Campus',
                aesthetic: 'Smart Casual',
                suggested_colours: ['Ivory', 'Charcoal'],
                reasoning: 'Matches relaxed fit preference and ₹3,500 per-item ceiling.',
                pairing_notes: 'Wear open over an ivory crew tee with your Charcoal Pleated Chinos.',
                estimated_budget: '₹2,990 for saved overshirt',
                limitations: 'Linen wrinkles during long commutes.',
                confidence_level: 'high',
                referenced_product_ids: [SAMPLE_PRODUCTS[0].id, 'fake-id-123'],
                referenced_owned_ids: [SAMPLE_OWNED[0].id],
              },
            ],
          }),
        };
      },
    };

    const res = await chatWithStylistGemini(
      {
        context: ctx,
        history: [
          {
            id: 'h1',
            user_id: BASE_PROFILE.id,
            session_id: 's1',
            role: 'user',
            content: 'Hi stylist',
            referenced_product_ids: [],
            referenced_owned_ids: [],
            recommendation_ids: [],
            model_used: '',
            created_at: new Date().toISOString(),
          },
          {
            id: 'h2',
            user_id: BASE_PROFILE.id,
            session_id: 's1',
            role: 'assistant',
            content: 'Hello! How can I help with your wardrobe today?',
            referenced_product_ids: [],
            referenced_owned_ids: [],
            recommendation_ids: [],
            model_used: 'gemini-helium',
            created_at: new Date().toISOString(),
          },
        ],
        userMessage: 'What should I wear to college and is this overshirt worth considering?',
        focusProduct: SAMPLE_PRODUCTS[0],
      },
      mockCaller,
    );

    const steps = capturedInput as Array<{ type: string; content: Array<{ text: string }> }>;
    expect(steps).toHaveLength(3);
    expect(steps[0].type).toBe('user_input');
    expect(steps[1].type).toBe('model_output');
    expect(steps[2].type).toBe('user_input');
    expect(res.result.referenced_product_ids).toEqual([SAMPLE_PRODUCTS[0].id]);
    expect(res.result.referenced_owned_ids).toEqual([SAMPLE_OWNED[0].id]);
    expect(res.result.recommendations[0].referenced_product_ids).toEqual([SAMPLE_PRODUCTS[0].id]);
  });

  it('exercises all 7 fashion question scenarios cleanly without fabricating missing profile details', async () => {
    const bareProfileCtx = buildStylistContext({
      profile: {
        ...BASE_PROFILE,
        height: '',
        preferred_sizes: {},
        preferred_colours: [],
        fit_preferences: [],
        preferred_occasions: [],
        shopping_budget_max_item: null,
      },
      stylePreferences: [],
      appearanceAnalyses: [],
      products: [],
      ownedClothing: [],
      feedbackHistory: [],
    });

    const questions = [
      'What should I wear to college?',
      'What colours should I try?',
      'Which shirt would complement my style?',
      'Suggest a smart-casual outfit.',
      'What type of jeans should I explore?',
      'Is this product worth considering?',
      'Which shoes match my outfit?',
    ];

    for (const q of questions) {
      let seenPrompt = '';
      const caller: GeminiInteractionCaller = {
        create: async ({ input }) => {
          const steps = input as Array<{ content: Array<{ text: string }> }>;
          seenPrompt = steps[steps.length - 1].content[0].text;
          return {
            status: 'completed',
            output_text: JSON.stringify({
              reply: `Tailored guidance for "${q}" based only on available profile notes.`,
              clarification_needed:
                'Preferred aesthetics, colours, clothing sizes, and per-item budget are currently unset.',
              referenced_product_ids: [],
              referenced_owned_ids: [],
              recommendations: [],
            }),
          };
        },
      };

      const res = await chatWithStylistGemini(
        {
          context: bareProfileCtx,
          history: [],
          userMessage: q,
        },
        caller,
      );

      expect(seenPrompt).toContain(q);
      expect(seenPrompt).toContain('"missing_profile_information"');
      expect(seenPrompt).toContain('clothing sizes');
      expect(seenPrompt).toContain('per-item budget');
      expect(res.result.reply).toContain(q);
      expect(res.result.clarification_needed.length).toBeGreaterThan(0);
    }
  });

  it('extracts JSON from model_output steps fallback and classifies API/status failures cleanly', async () => {
    const ctx = buildStylistContext({
      profile: BASE_PROFILE,
      stylePreferences: SAMPLE_PREFS,
      appearanceAnalyses: [],
      products: SAMPLE_PRODUCTS,
      ownedClothing: SAMPLE_OWNED,
      feedbackHistory: [],
    });

    const stepFallbackCaller: GeminiInteractionCaller = {
      create: async () => ({
        status: 'completed',
        steps: [
          {
            type: 'model_output',
            content: [
              {
                type: 'text',
                text: JSON.stringify({
                  recommendations: [
                    {
                      title: 'Espresso Suede Penny Loafers',
                      recommendation_type: 'garment',
                      category: 'Shoes',
                      occasion: 'Smart Casual',
                      aesthetic: 'Old Money',
                      suggested_colours: ['Espresso'],
                      reasoning: 'Pairs cleanly with Charcoal Pleated Chinos.',
                      pairing_notes: 'Wear with no-show socks.',
                      estimated_budget: 'Within ₹3,500 ceiling',
                      limitations: 'Suede needs dry weather care.',
                      confidence_level: 'high',
                      referenced_product_ids: [],
                      referenced_owned_ids: [SAMPLE_OWNED[0].id],
                    },
                  ],
                }),
              },
            ],
          },
        ],
      }),
    };

    const recOut = await generateFashionRecommendationsGemini(
      {
        context: ctx,
        occasion: 'Smart Casual',
        category: 'Shoes',
        focusNotes: '',
        count: 1,
      },
      stepFallbackCaller,
    );
    expect(recOut.recommendations).toHaveLength(1);
    expect(recOut.recommendations[0].referenced_owned_ids).toEqual([SAMPLE_OWNED[0].id]);

    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_API_KEY;
    await expect(
      generateFashionRecommendationsGemini({
        context: ctx,
        occasion: 'Smart Casual',
        category: 'Shoes',
        focusNotes: '',
        count: 2,
      }),
    ).rejects.toMatchObject({ statusCode: 503 });

    const quotaCaller: GeminiInteractionCaller = {
      create: async () => {
        throw new Error('429 Resource exhausted quota exceeded');
      },
    };
    await expect(
      generateFashionRecommendationsGemini(
        { context: ctx, occasion: '', category: '', focusNotes: '', count: 2 },
        quotaCaller,
      ),
    ).rejects.toMatchObject({ statusCode: 429 });

    const overloadCaller: GeminiInteractionCaller = {
      create: async () => {
        throw new Error('503 service_unavailable: gemini-helium is experiencing high demand');
      },
    };
    await expect(
      generateFashionRecommendationsGemini(
        { context: ctx, occasion: '', category: '', focusNotes: '', count: 2 },
        overloadCaller,
      ),
    ).rejects.toMatchObject({ statusCode: 503 });

    const timeoutCaller: GeminiInteractionCaller = {
      create: async () => {
        throw new Error('Request timed out after 55000ms');
      },
    };
    await expect(
      generateFashionRecommendationsGemini(
        { context: ctx, occasion: '', category: '', focusNotes: '', count: 2 },
        timeoutCaller,
      ),
    ).rejects.toMatchObject({ statusCode: 504 });

    const failedStatusCaller: GeminiInteractionCaller = {
      create: async () => ({
        status: 'failed',
        errors: [{ code: 'internal', message: 'Upstream failure' }],
      }),
    };
    await expect(
      chatWithStylistGemini(
        { context: ctx, history: [], userMessage: 'Which shoes match?' },
        failedStatusCaller,
      ),
    ).rejects.toBeInstanceOf(AiServiceError);

    const badJsonCaller: GeminiInteractionCaller = {
      create: async () => ({ status: 'completed', output_text: 'not valid json {' }),
    };
    await expect(
      chatWithStylistGemini(
        { context: ctx, history: [], userMessage: 'Which shoes match?' },
        badJsonCaller,
      ),
    ).rejects.toBeInstanceOf(AiServiceError);
  });

  it('validates Phase 2 request schemas, strips measurement guesses, and verifies SQL migration RLS', () => {
    expect(stripInferredMeasurements(['Balanced posture', 'Chest: 40 inches', 'Height: 178 cm'])).toEqual([
      'Balanced posture',
    ]);

    const deduped = styleAnalysisRequestSchema.safeParse({
      photoIds: [
        '11111111-1111-4111-8111-111111111111',
        '11111111-1111-4111-8111-111111111111',
      ],
    });
    expect(deduped.success).toBe(true);
    if (deduped.success) {
      expect(deduped.data.photoIds).toHaveLength(1);
    }

    expect(styleAnalysisRequestSchema.safeParse({ photoIds: [] }).success).toBe(false);
    expect(
      confirmStyleAnalysisSchema.safeParse({
        analysisId: '11111111-1111-4111-8111-111111111111',
        owner_confirmed: true,
        owner_corrections: 'Prefer relaxed trousers',
      }).success,
    ).toBe(true);
    expect(stylistChatRequestSchema.safeParse({ message: '' }).success).toBe(false);
    expect(generateRecommendationsRequestSchema.safeParse({ count: 4 }).success).toBe(true);
    expect(
      recommendationFeedbackSchema.safeParse({ feedback_status: 'rejected', feedback_note: 'Too loud' })
        .success,
    ).toBe(true);
    expect(
      profilePatchSchema.safeParse({ privacy_settings: { share_photos_with_ai: true } }).success,
    ).toBe(true);
    expect(profilePatchSchema.safeParse({}).success).toBe(false);

    const sqlPath = path.resolve(
      process.cwd(),
      'supabase/migrations/0002_phase2_ai_stylist.sql',
    );
    const sql = fs.readFileSync(sqlPath, 'utf8');
    expect(sql).toContain('alter table public.appearance_analyses enable row level security;');
    expect(sql).toContain('alter table public.style_recommendations enable row level security;');
    expect(sql).toContain('alter table public.stylist_messages enable row level security;');
  });
});
