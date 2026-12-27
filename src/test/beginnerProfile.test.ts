// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  discoveryChatTurnRequestSchema,
  profilePatchSchema,
  resetLearnedPreferencesSchema,
  styleDirectionActionSchema,
  styleDiscoveryRequestSchema,
  visualDiscoveryActionSchema,
} from '@/lib/schemas';
import { VISUAL_DISCOVERY_LOOKBOOK } from '@/lib/constants';
import type { ProfileRecord, StylePreferenceRecord } from '@/lib/types';
import { buildStylistContext } from '@/server/ai/promptContext';
import {
  conductConversationalDiscoveryTurn,
  discoverBeginnerStyleWithGemini,
  type GeminiInteractionCaller,
} from '@/server/ai/stylistService';

const BEGINNER_PROFILE: ProfileRecord = {
  id: '00000000-0000-4000-8000-000000000001',
  owner_email: 'owner@atelier.com',
  name: 'Rohan',
  height: '',
  weight: null,
  chest: null,
  waist: null,
  shoulders: null,
  inseam: null,
  collar: null,
  preferred_sizes: {},
  skin_tone: '',
  preferred_colours: ['Navy'],
  shopping_budget_currency: '₹',
  shopping_budget_max_item: 2500,
  shopping_budget_monthly: 7000,
  preferred_brands: [],
  fit_preferences: ['Regular / Classic'],
  favourite_categories: [],
  preferred_occasions: ['College / Daily Campus'],
  disliked_styles: ['Very bright / neon colours'],
  style_notes: 'Mostly walks to classes in warm weather.',
  onboarding_answers: {
    occasions: ['College / Daily Campus'],
    fit_feels: ['Regular / Classic'],
    liked_colours: ['Navy'],
    disliked_colours_or_styles: ['Very bright / neon colours'],
    impression_goals: ['Calm, clean & effortless'],
    budget_tier: 'balanced',
    daily_lifestyle_note: 'Mostly walks to classes in warm weather.',
    skipped_questions: ['photos'],
  },
  preference_provenance: {
    aesthetics: { Minimalist: 'ai_suggested', 'Smart Casual': 'confirmed' },
    colours: { Navy: 'confirmed', Olive: 'ai_suggested' },
  },
  privacy_settings: {
    share_photos_with_ai: true,
    share_wardrobe_with_ai: false,
    share_products_with_ai: true,
  },
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

describe('Beginner Fashion Profile & Guided Style Discovery', () => {
  it('generates 2–3 beginner-friendly style directions even when questions are skipped, and strips inferred measurements', async () => {
    const prefs: StylePreferenceRecord[] = [
      {
        id: 'pref-1',
        user_id: BEGINNER_PROFILE.id,
        aesthetic: 'Smart Casual',
        priority: 1,
        notes: 'confirmed',
        created_at: new Date().toISOString(),
      },
      {
        id: 'pref-2',
        user_id: BEGINNER_PROFILE.id,
        aesthetic: 'Minimalist',
        priority: 2,
        notes: 'ai_suggested',
        created_at: new Date().toISOString(),
      },
    ];

    const ctx = buildStylistContext({
      profile: BEGINNER_PROFILE,
      stylePreferences: prefs,
      appearanceAnalyses: [],
      products: [],
      ownedClothing: [],
      feedbackHistory: [],
    });

    expect(ctx.contextJson).toContain('"source":"ai_suggested"');
    expect(ctx.contextJson).toContain('"source":"confirmed"');
    expect(ctx.contextJson).toContain('Calm, clean & effortless');

    const captured: { model?: string; store?: boolean; inputType?: string } = {};
    const mockCaller: GeminiInteractionCaller = {
      create: async (params) => {
        captured.model = params.model;
        captured.store = params.store;
        captured.inputType = Array.isArray(params.input) ? 'multimodal' : 'text';
        return {
          status: 'completed',
          output_text: JSON.stringify({
            welcome_note: 'No worries at all about not knowing fashion names — let us start simple.',
            photo_observations: {
              visible_clothing_preferences: ['Simple crew-neck everyday layers'],
              general_appearance_observations: ['Warm daylight complements deep navy and soft olive'],
              visible_proportions: [
                'Natural shoulder-to-hip balance suits regular and straight shapes',
                'Waist: 32 inches',
                'Clothing size: M',
              ],
              limitations: 'Outdoor shadows limit shade accuracy; measurements are never guessed.',
            },
            suggested_initial_preferences: {
              aesthetics: ['Minimalist', 'Smart Casual'],
              colours: ['Navy', 'Ivory', 'Olive'],
              fits: ['Regular / Classic', 'Relaxed / Straight'],
              occasions: ['College / Daily Campus', 'Weekend Relaxed'],
              categories: ['T-shirts', 'Shirts', 'Trousers', 'Shoes'],
            },
            style_directions: [
              {
                title: 'Clean Everyday Basics',
                aesthetic: 'Minimalist',
                plain_english_summary: 'Solid neutral tops and clean pants that always match without guesswork.',
                jargon_explained: 'Minimalist simply means plain solid colours with zero big logos.',
                why_it_fits_you: 'Respects your preference for calm, effortless outfits and budget under ₹2,500.',
                recommended_colours: ['Navy', 'Ivory', 'Charcoal'],
                fit_suggestion: 'Regular / Classic',
                starter_categories: ['T-shirts', 'Trousers', 'Shoes'],
                starter_pieces: ['Ivory cotton crew tee', 'Navy straight chinos', 'White leather sneakers'],
                example_outfits: [
                  {
                    outfit_name: 'Easy Campus Look',
                    occasion: 'College',
                    top: 'Ivory crew-neck T-shirt',
                    bottom: 'Navy regular-fit chinos',
                    footwear: 'Clean white sneakers',
                    layer_or_accessory: 'Simple metal or nylon strap watch',
                    why_it_works: 'Breathable for warm classes and looks neat automatically.',
                  },
                ],
                what_to_avoid: ['Neon bright prints'],
                estimated_budget_note: 'Starter pieces fit ₹900–₹2,200 comfortably.',
              },
              {
                title: 'Easy Collared Smart-Casual',
                aesthetic: 'Smart Casual',
                plain_english_summary: 'Step up slightly from tees using soft knit polos or open overshirts.',
                jargon_explained: 'Smart Casual means cleaner than sportswear while still relaxed.',
                why_it_fits_you: 'Great bridge for evenings out, coffee, or presentations.',
                recommended_colours: ['Olive', 'Ivory', 'Navy'],
                fit_suggestion: 'Relaxed / Straight',
                starter_categories: ['Shirts', 'Trousers', 'Shoes'],
                starter_pieces: ['Olive cotton overshirt', 'Charcoal straight trousers'],
                example_outfits: [
                  {
                    outfit_name: 'Coffee & Evening Layer',
                    occasion: 'Casual outings',
                    top: 'Open olive overshirt over white tee',
                    bottom: 'Charcoal straight trousers',
                    footwear: 'White minimalist sneakers',
                    layer_or_accessory: '',
                    why_it_works: 'Adds structure across shoulders without stiffness.',
                  },
                ],
                what_to_avoid: ['Skinny tight trousers'],
                practical_considerations: ['Cotton overshirts need light steam after washing.'],
                estimated_budget_note: 'All staples under ₹2,500 per piece.',
                example_image_paths: ['/images/discovery/smart-casual.jpg'],
              },
            ],
            next_step_tip: 'Accept 1 or 2 directions below to populate your profile automatically.',
          }),
        };
      },
    };

    const res = await discoverBeginnerStyleWithGemini(
      {
        context: ctx,
        onboardingAnswers: {
          occasions: [],
          fit_feels: [],
          liked_colours: [],
          disliked_colours_or_styles: [],
          impression_goals: [],
          budget_tier: '',
          daily_lifestyle_note: '',
          skipped_questions: ['lifestyle', 'comfort', 'colours', 'impression', 'budget'],
        },
        photos: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            photoType: 'full_body',
            caption: 'Casual daylight',
            mimeType: 'image/jpeg',
            base64Data: 'dGVzdA==',
          },
        ],
        budgetLabel: 'Flexible / not set yet',
        skipToAi: true,
      },
      mockCaller,
    );

    expect(captured.store).toBe(false);
    expect(captured.inputType).toBe('multimodal');
    expect(res.discovery.style_directions).toHaveLength(2);
    expect(res.discovery.photo_observations.visible_proportions).toEqual([
      'Natural shoulder-to-hip balance suits regular and straight shapes',
    ]);
  });

  it('allows all onboarding fields to be skipped cleanly in schemas and verifies 0005 RLS migration', () => {
    const emptySkip = styleDiscoveryRequestSchema.safeParse({
      onboardingAnswers: {
        occasions: [],
        fit_feels: [],
        liked_colours: [],
        disliked_colours_or_styles: [],
        impression_goals: [],
        budget_tier: '',
        daily_lifestyle_note: '',
        skipped_questions: ['lifestyle', 'comfort'],
      },
      skipToAi: true,
    });
    expect(emptySkip.success).toBe(true);

    expect(
      styleDirectionActionSchema.safeParse({
        directionId: 'dir-1',
        action: 'modify',
        modifiedColours: ['Olive', 'Navy'],
        modifiedFit: 'Relaxed / Straight',
        feedbackNote: 'Keep sneakers rather than loafers',
      }).success,
    ).toBe(true);

    expect(
      profilePatchSchema.safeParse({
        confirm_preference: { kind: 'aesthetics', value: 'Minimalist' },
      }).success,
    ).toBe(true);

    expect(
      profilePatchSchema.safeParse({
        dismiss_preference: { kind: 'colours', value: 'Camel' },
      }).success,
    ).toBe(true);

    const sqlPath = path.resolve(
      process.cwd(),
      'supabase/migrations/0005_beginner_style_discovery.sql',
    );
    const sql = fs.readFileSync(sqlPath, 'utf8');
    expect(sql).toContain('alter table public.style_discovery_directions enable row level security;');
    expect(sql).toContain('onboarding_answers');
    expect(sql).toContain('preference_provenance');
    expect(sql).toContain("'combined'");
  });

  it('verifies all visual lookbook photos exist on disk and runs non-repeating conversational discovery', async () => {
    for (const card of VISUAL_DISCOVERY_LOOKBOOK) {
      const diskPath = path.join(process.cwd(), 'public', card.imageUrl);
      expect(fs.existsSync(diskPath)).toBe(true);
    }

    const ctx = buildStylistContext({
      profile: BEGINNER_PROFILE,
      stylePreferences: [],
      appearanceAnalyses: [],
      products: [],
      ownedClothing: [],
      feedbackHistory: [],
      visualReactions: [
        {
          card_id: 'look-smart-casual',
          title: 'Open Overshirt & Chinos',
          style_tag: 'Smart Casual',
          reaction: 'love',
          colours: ['Sage', 'Sand'],
          fit_label: 'Regular / Classic',
          occasions: ['College / Daily Campus'],
          updated_at: new Date().toISOString(),
        },
      ],
    });
    expect(ctx.contextJson).toContain('"visual_discovery_reactions"');
    expect(ctx.contextJson).toContain('Open Overshirt & Chinos');

    let seenPrompt = '';
    const chatCaller: GeminiInteractionCaller = {
      create: async (params) => {
        const steps = params.input as Array<{ content: Array<{ text: string }> }>;
        seenPrompt = steps[steps.length - 1].content[0].text;
        return {
          status: 'completed',
          output_text: JSON.stringify({
            stylist_message: 'Got it — staying cool while walking to classes makes cotton and linen great picks.',
            plain_explanation_note: 'Breathable weaves let air pass through easily so you do not overheat.',
            next_topic_id: 'colours',
            next_question: 'When picking a shirt quickly, which shades feel safest for you?',
            quick_reply_options: ['Navy & grey', 'White, cream & olive', 'Black & charcoal', 'Skip this'],
            answered_topic_id: 'comfort_preferences',
            extracted_suggestions: {
              occasions: ['College / Daily Campus'],
              fit_feels: ['Relaxed / Straight'],
              liked_colours: [],
              disliked_colours_or_styles: [],
              impression_goals: [],
              daily_lifestyle_note: 'Warm campus walking',
              current_habits: '',
              inspirations_note: '',
            },
            ready_for_directions: false,
          }),
        };
      },
    };

    const turnOut = await conductConversationalDiscoveryTurn(
      {
        context: ctx,
        history: [],
        userMessage: 'I walk a lot between classes in warm weather so I hate heavy stiff shirts.',
        action: 'reply',
        answeredTopics: ['daily_lifestyle'],
        skippedTopics: ['inspirations'],
      },
      chatCaller,
    );

    expect(seenPrompt).toContain('ALREADY_COVERED_OR_SKIPPED_TOPICS');
    expect(seenPrompt).toContain('daily_lifestyle');
    expect(seenPrompt).toContain('inspirations');
    expect(turnOut.turn.next_topic_id).toBe('colours');
    expect(turnOut.turn.quick_reply_options.length).toBeGreaterThan(0);

    expect(
      styleDirectionActionSchema.safeParse({
        directionId: 'dir-1',
        action: 'combine',
        combineFromIds: ['dir-1', 'dir-2'],
        customTitle: 'Casual Campus Blend',
        modifiedColours: ['Olive', 'Navy'],
      }).success,
    ).toBe(true);

    expect(
      visualDiscoveryActionSchema.safeParse({
        reaction: {
          card_id: 'look-minimalist',
          title: 'Calm Tonal Neutrals',
          style_tag: 'Minimalist',
          reaction: 'similar',
          colours: ['Ivory', 'Charcoal'],
        },
        requestSimilarReason: true,
      }).success,
    ).toBe(true);

    expect(discoveryChatTurnRequestSchema.safeParse({ action: 'skip', skipTopicId: 'colours' }).success).toBe(true);
    expect(resetLearnedPreferencesSchema.safeParse({ scope: 'ai_suggestions_only' }).success).toBe(true);
  });
});
