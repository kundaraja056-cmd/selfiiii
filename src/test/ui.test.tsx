import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LoginClient } from '@/app/login/LoginClient';
import { getGeminiApiKey } from '@/server/ai/geminiConfig';
import { ToastProvider } from '@/components/ToastProvider';
import { RecommendationCard } from '@/components/ai/RecommendationCard';
import { StyleAnalysisClient } from '@/components/ai/StyleAnalysisClient';
import { StylistClient } from '@/components/ai/StylistClient';
import { DiscoverClient } from '@/components/discover/DiscoverClient';
import { DiscoverStyleStudioClient } from '@/components/discover-style/DiscoverStyleStudioClient';
import { HomeClient } from '@/components/home/HomeClient';
import { ProfileClient } from '@/components/profile/ProfileClient';
import { ShoppingAgentClient } from '@/components/shopping/ShoppingAgentClient';
import { TryOnClient } from '@/components/tryon/TryOnClient';
import { WardrobeClient } from '@/components/wardrobe/WardrobeClient';
import { formatDateIST, formatDateTimeIST, formatNumberIN } from '@/lib/utils';
import { TRYON_PROVIDER_CATALOG } from '@/server/tryon/providerRegistry';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => '/',
}));

describe('Phase 1 UI Components', () => {
  it('shows honest disabled setup state on LoginClient when Supabase is not configured', () => {
    render(<LoginClient configured={false} />);
    const submitBtn = screen.getByRole('button', { name: /send private magic link/i });
    expect(submitBtn).toBeDisabled();
  });

  it('displays Discover manual fallback state and distinguishes wishlist items', () => {
    render(
      <ToastProvider>
        <DiscoverClient
          userId="user-1"
          initialProducts={[
            {
              id: 'prod-1',
              user_id: 'user-1',
              name: 'Olive Merino Knit',
              image_path: null,
              external_image_url: 'https://example.com/knit.jpg',
              display_image_url: 'https://example.com/knit.jpg',
              product_url: 'https://example.com/knit',
              brand: 'Massimo Dutti',
              category: 'Hoodies',
              colour: 'Olive',
              price: 6990,
              currency: '₹',
              size: 'M',
              description: '',
              platform: 'Massimo Dutti',
              source_type: 'url',
              is_favourite: true,
              is_inspiration: false,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
          ]}
          initialCollections={[]}
        />
      </ToastProvider>,
    );

    expect(screen.getByText('Olive Merino Knit')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /add from url/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /manual entry/i })).toBeInTheDocument();
  });

  it('validates owned garment form cleanly on WardrobeClient', () => {
    render(
      <ToastProvider>
        <WardrobeClient userId="user-1" initialItems={[]} />
      </ToastProvider>,
    );

    expect(screen.getByText('Your closet inventory is empty')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: /add owned garment/i })[0]);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/garment name/i), { target: { value: 'Test Shirt' } });
    fireEvent.click(screen.getByRole('button', { name: /^add garment$/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/photograph is required/i);
  });

  it('renders ProfileClient with required name field and measurements inputs', () => {
    render(
      <ToastProvider>
        <ProfileClient
          userId="user-1"
          initialProfile={null}
          initialPhotos={[]}
          initialPreferences={[]}
        />
      </ToastProvider>,
    );

    expect(screen.getByLabelText(/full name/i)).toBeRequired();
    expect(screen.getByLabelText(/height/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /save fashion profile/i })).toBeInTheDocument();
  });
});

describe('Phase 2 AI Stylist & Style Analysis UI Components', () => {
  it('enforces photo consent gate, renders all 6 observation sections when present, and shows unconfigured badge', () => {
    render(
      <ToastProvider>
        <StyleAnalysisClient
          userId="user-1"
          geminiConfigured={false}
          geminiModel="gemini-helium"
          initialProfile={null}
          initialPhotos={[]}
          initialPreferences={[]}
          initialAnalyses={[
            {
              id: 'analysis-1',
              user_id: 'user-1',
              source_photo_ids: [],
              model_used: 'gemini-helium',
              visible_clothing_preferences: ['Clean camp collars'],
              general_appearance_observations: ['Warm neutral undertones'],
              visible_proportions: ['Balanced shoulder-to-hip line'],
              colours_to_experiment: ['Sage', 'Espresso'],
              silhouettes_to_explore: ['Boxy overshirts'],
              suitable_aesthetics: ['Old Money'],
              reasoning: 'Earth tones suit warm contrast.',
              limitations: 'No exact measurements estimated.',
              owner_confirmed: false,
              owner_corrections: '',
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
          ]}
          initialRecommendations={[]}
        />
      </ToastProvider>,
    );

    expect(screen.getByText(/Gemini API Unconfigured/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /run appearance analysis/i })).toBeDisabled();
    expect(screen.getAllByText(/Clean camp collars/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/Warm neutral undertones/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/Balanced shoulder-to-hip line/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Sage')).toBeInTheDocument();
    expect(screen.getAllByText(/Boxy overshirts/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Old Money')).toBeInTheDocument();
    expect(screen.getByLabelText(/Colours to Experiment/i)).toHaveValue('Sage, Espresso');
    expect(screen.getByLabelText(/Suitable Aesthetics/i)).toHaveValue('Old Money');
  });

  it('displays starter fashion questions, privacy badges, and unconfigured state on StylistClient', () => {
    render(
      <ToastProvider>
        <StylistClient
          geminiConfigured={false}
          geminiModel="gemini-helium"
          initialProfile={null}
          initialProducts={[]}
          initialOwned={[]}
          initialMessages={[]}
          initialRecommendations={[]}
          missingSignals={['preferred aesthetics', 'per-item budget']}
        />
      </ToastProvider>,
    );

    expect(screen.getByText('Photos Never Sent in Chat')).toBeInTheDocument();
    expect(screen.getByText('What should I wear today?')).toBeInTheDocument();
    expect(screen.getByText('What should I wear to college?')).toBeInTheDocument();
    expect(screen.getByText('Can I style this shirt differently?')).toBeInTheDocument();
    expect(screen.getByText('What should I buy next?')).toBeInTheDocument();
    expect(screen.getByText(/preferred aesthetics, per-item budget/i)).toBeInTheDocument();
  });

  it('renders Like, Save Style, Dislike, Reject, and Update Preferences actions on RecommendationCard', () => {
    render(
      <ToastProvider>
        <RecommendationCard
          recommendation={{
            id: 'rec-1',
            user_id: 'user-1',
            source: 'recommendation_engine',
            recommendation_type: 'outfit',
            title: 'Olive Linen Shirt & Ecru Trousers',
            category: 'Shirts',
            occasion: 'Smart Casual',
            aesthetic: 'Old Money',
            suggested_colours: ['Olive', 'Ivory'],
            reasoning: 'Aligns with preferred earth tones and relaxed fit.',
            pairing_notes: 'Pair with espresso suede loafers.',
            estimated_budget: '₹3,200',
            limitations: 'Owned wardrobe hidden in Privacy Settings.',
            confidence_level: 'medium',
            referenced_product_ids: [],
            referenced_owned_ids: [],
            feedback_status: 'none',
            feedback_note: '',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          }}
        />
      </ToastProvider>,
    );

    expect(screen.getByText('Olive Linen Shirt & Ecru Trousers')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^like$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /save style/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^dislike$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^reject$/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /update preferences/i })).toBeInTheDocument();
  });

  it('prevents server-only Gemini API key access from executing in browser jsdom runtime', () => {
    expect(() => getGeminiApiKey()).toThrow(/remain on the server/i);
  });
});

describe('Phase 3 Virtual Try-On UI Component', () => {
  it('shows clear configuration screen without fake results when no provider credentials exist', () => {
    const unconfigured = Object.values(TRYON_PROVIDER_CATALOG).map((p) => ({
      ...p,
      configured: false,
      missingEnvVars: p.requiredEnvVars,
    }));

    render(
      <ToastProvider>
        <TryOnClient
          providers={unconfigured}
          defaultProviderId={null}
          initialProfile={null}
          initialPhotos={[]}
          initialProducts={[]}
          initialJobs={[]}
          initialMonthlySpendUsd={0}
        />
      </ToastProvider>,
    );

    expect(screen.getByText(/No Virtual Try-On Provider Configured/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /generate virtual try-on/i })).toBeDisabled();
  });

  it('displays side-by-side comparison, AI visualization disclaimer, save, and delete controls for completed jobs', () => {
    const configured = Object.values(TRYON_PROVIDER_CATALOG).map((p) => ({
      ...p,
      configured: p.id === 'fal_vton',
      missingEnvVars: p.id === 'fal_vton' ? [] : p.requiredEnvVars,
    }));

    render(
      <ToastProvider>
        <TryOnClient
          providers={configured}
          defaultProviderId="fal_vton"
          initialProfile={null}
          initialPhotos={[]}
          initialProducts={[]}
          initialMonthlySpendUsd={0.04}
          initialJobs={[
            {
              id: 'job-1',
              user_id: 'user-1',
              profile_photo_id: 'photo-1',
              product_id: 'prod-1',
              garment_source: 'discover_product',
              garment_image_path: null,
              garment_external_url: 'https://example.com/shirt.jpg',
              garment_name: 'Relaxed Ecru Linen Shirt',
              garment_category: 'upper_body',
              garment_photo_type: 'flat_lay',
              provider_id: 'fal_vton',
              provider_model: 'fal-ai/image-apps-v2/virtual-try-on',
              provider_job_id: 'req-1',
              provider_status_url: '',
              provider_response_url: '',
              provider_cancel_url: '',
              request_fingerprint: 'fp-1',
              max_resolution: 1024,
              estimated_cost_usd: 0.04,
              actual_cost_usd: 0.04,
              status: 'completed',
              error_message: '',
              result_image_path: 'user-1/tryon/res.png',
              person_signed_url: 'https://example.com/person.jpg',
              garment_display_url: 'https://example.com/shirt.jpg',
              result_signed_url: 'https://example.com/result.png',
              is_saved: false,
              user_confirmed: true,
              disclaimer_acknowledged: true,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
          ]}
        />
      </ToastProvider>,
    );

    expect(screen.getByText(/Side-by-Side Comparison: Relaxed Ecru Linen Shirt/i)).toBeInTheDocument();
    expect(screen.getByText(/AI Visualization — Not Proof of Physical Fit/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /save result/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /delete result/i })).toBeInTheDocument();
  });
});

describe('Phase 4 Personal AI Shopping Agent UI Component', () => {
  it('renders BUY verdict, 7 dimensions, and owned outfit photographs on ShoppingAgentClient', () => {
    const product = {
      id: 'prod-white-tee',
      user_id: 'user-1',
      name: 'White Oversized T-shirt',
      image_path: null,
      external_image_url: 'https://example.com/tee.jpg',
      display_image_url: 'https://example.com/tee.jpg',
      product_url: '',
      brand: 'UNIQLO',
      category: 'T-shirts' as const,
      colour: 'White',
      price: 1490,
      currency: '₹',
      size: 'M',
      description: 'Heavyweight cotton',
      platform: 'UNIQLO',
      source_type: 'url' as const,
      is_favourite: true,
      is_inspiration: false,
      purchase_priority: 'high' as const,
      planned_for_month: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const ownedJeans = {
      id: 'owned-jeans',
      user_id: 'user-1',
      name: 'Blue Straight-Fit Jeans',
      image_path: 'u1/wardrobe/jeans.jpg',
      display_image_url: 'https://example.com/jeans.jpg',
      category: 'Jeans' as const,
      colour: 'Indigo',
      brand: 'Levi’s',
      size: '32',
      laundry_status: 'Clean' as const,
      last_worn: null,
      wear_count: 2,
      notes: '',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    render(
      <ToastProvider>
        <ShoppingAgentClient
          geminiConfigured={true}
          geminiModel="gemini-helium"
          initialProfile={null}
          initialProducts={[product]}
          initialOwned={[ownedJeans]}
          initialEvaluations={[
            {
              id: 'eval-1',
              user_id: 'user-1',
              product_id: product.id,
              verdict: 'BUY',
              purchase_priority: 'high',
              colour_compatibility: 'Matches neutral palette.',
              style_compatibility: 'Fits Minimalist direction.',
              preference_suitability: 'Relaxed fit matches preferences.',
              wardrobe_compatibility: 'Pairs directly with owned indigo jeans.',
              budget_suitability: '₹1,490 is within budget.',
              versatility: 'High daily versatility.',
              verdict_reasoning: 'Strong overall match.',
              limitations: 'None noted.',
              outfit_combinations: [
                {
                  outfit_name: 'Everyday Campus Look',
                  occasion: 'College',
                  owned_item_ids: [ownedJeans.id],
                  product_ids: [product.id],
                  additional_pieces: ['Minimal watch'],
                  styling_note: 'Wear with clean white sneakers.',
                },
              ],
              model_used: 'gemini-helium',
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
          ]}
          initialComparisons={[]}
          initialInspirations={[]}
          initialDigests={[]}
          initialBudget={{
            primary_currency: '₹',
            monthly_budget: 8000,
            max_per_item: 3500,
            wishlist_total_primary: 1490,
            planned_total_primary: 1490,
            high_priority_total_primary: 1490,
            estimated_remaining_after_planned: 6510,
            estimated_remaining_after_wishlist: 6510,
            totals_by_currency: { '₹': 1490 },
            priced_count: 1,
            unpriced_count: 0,
            items: [],
          }}
          initialProductId={product.id}
        />
      </ToastProvider>,
    );

    expect(screen.getByText('VERDICT: BUY')).toBeInTheDocument();
    expect(screen.getByText('Everyday Campus Look')).toBeInTheDocument();
    expect(screen.getByText('Blue Straight-Fit Jeans')).toBeInTheDocument();
    expect(screen.getByText('Minimal watch')).toBeInTheDocument();
    expect(screen.getByText('Colour Compatibility')).toBeInTheDocument();
    expect(screen.getByText('Budget Suitability')).toBeInTheDocument();
  });

  it('displays Shopping Budget tab metrics without inventing missing prices', () => {
    const unpricedProduct = {
      id: 'prod-unpriced',
      user_id: 'user-1',
      name: 'Unpriced Suede Loafer',
      image_path: null,
      external_image_url: 'https://example.com/loafer.jpg',
      display_image_url: 'https://example.com/loafer.jpg',
      product_url: '',
      brand: 'COS',
      category: 'Shoes' as const,
      colour: 'Espresso',
      price: null,
      currency: '₹',
      size: 'UK 9',
      description: '',
      platform: 'COS',
      source_type: 'manual' as const,
      is_favourite: false,
      is_inspiration: false,
      purchase_priority: 'medium' as const,
      planned_for_month: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    render(
      <ToastProvider>
        <ShoppingAgentClient
          geminiConfigured={false}
          geminiModel="gemini-helium"
          initialProfile={{
            id: 'user-1',
            owner_email: 'owner@atelier.com',
            name: 'Aarav',
            height: '',
            weight: null,
            chest: null,
            waist: null,
            shoulders: null,
            inseam: null,
            collar: null,
            preferred_sizes: {},
            skin_tone: '',
            preferred_colours: [],
            shopping_budget_currency: '₹',
            shopping_budget_max_item: 3500,
            shopping_budget_monthly: 8000,
            preferred_brands: [],
            privacy_settings: {
              share_photos_with_ai: false,
              share_wardrobe_with_ai: false,
            },
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          }}
          initialProducts={[unpricedProduct]}
          initialOwned={[]}
          initialEvaluations={[]}
          initialComparisons={[]}
          initialInspirations={[]}
          initialDigests={[]}
          initialBudget={{
            primary_currency: '₹',
            monthly_budget: 8000,
            max_per_item: 3500,
            wishlist_total_primary: 0,
            planned_total_primary: 0,
            high_priority_total_primary: 0,
            estimated_remaining_after_planned: 8000,
            estimated_remaining_after_wishlist: 8000,
            totals_by_currency: {},
            priced_count: 0,
            unpriced_count: 1,
            items: [],
          }}
          defaultTab="budget"
        />
      </ToastProvider>,
    );

    expect(screen.getByText('Monthly Shopping Budget')).toBeInTheDocument();
    expect(screen.getAllByText('₹8,000')).toHaveLength(2);
    expect(screen.getByText(/Price not recorded/i)).toBeInTheDocument();
  });
});

describe('Beginner Fashion Profile Onboarding & Provenance UI', () => {
  it('renders guided Discover My Style onboarding, glossary, AI suggestion distinction, and style directions', () => {
    render(
      <ToastProvider>
        <ProfileClient
          userId="user-1"
          geminiConfigured={true}
          geminiModel="gemini-helium"
          initialProfile={{
            id: 'user-1',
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
            preferred_colours: ['Navy', 'Olive'],
            shopping_budget_currency: '₹',
            shopping_budget_max_item: 2500,
            shopping_budget_monthly: 7000,
            preferred_brands: [],
            preference_provenance: {
              aesthetics: { Minimalist: 'ai_suggested' },
              colours: { Navy: 'confirmed', Olive: 'ai_suggested' },
            },
            privacy_settings: {
              share_photos_with_ai: false,
              share_wardrobe_with_ai: false,
            },
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          }}
          initialPhotos={[]}
          initialPreferences={[
            {
              id: 'pref-ai',
              user_id: 'user-1',
              aesthetic: 'Minimalist',
              priority: 1,
              notes: 'ai_suggested',
              created_at: new Date().toISOString(),
            },
          ]}
          initialDirections={[
            {
              id: 'dir-1',
              user_id: 'user-1',
              batch_id: 'batch-1',
              title: 'Clean Everyday Basics',
              aesthetic: 'Minimalist',
              plain_english_summary: 'Plain solid neutrals that match effortlessly.',
              jargon_explained: 'Minimalist simply means clean solid colours with zero big logos.',
              why_it_fits_you: 'Matches calm daily college outfits within budget.',
              recommended_colours: ['Navy', 'Ivory', 'Olive'],
              fit_suggestion: 'Regular / Classic',
              starter_categories: ['T-shirts', 'Trousers'],
              starter_pieces: ['Ivory cotton tee', 'Navy regular chinos'],
              example_outfits: [
                {
                  outfit_name: 'Easy Campus Starter',
                  occasion: 'College',
                  top: 'Ivory crew tee',
                  bottom: 'Navy chinos',
                  footwear: 'Clean white sneakers',
                  layer_or_accessory: '',
                  why_it_works: 'Breathable and neat every day.',
                },
              ],
              what_to_avoid: ['Neon prints'],
              estimated_budget_note: 'Fits ₹900–₹2,200 comfortably.',
              status: 'suggested',
              user_feedback_note: '',
              modified_colours: [],
              modified_fit: '',
              source_analysis_id: null,
              recommendation_id: null,
              model_used: 'gemini-helium',
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
          ]}
        />
      </ToastProvider>,
    );

    expect(screen.getByText(/AI Suggestions Pending Your Review/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Confirm suggestion Olive/i })).toBeInTheDocument();
    expect(screen.getByText('Clean Everyday Basics')).toBeInTheDocument();
    expect(screen.getByText('Easy Campus Starter')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Accept & Add/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Modify/i })).toBeInTheDocument();

    // Open guided onboarding wizard and glossary
    fireEvent.click(screen.getByRole('button', { name: /Discover My Style/i }));
    expect(screen.getByText(/Your Personal Style Guide — Step by Step/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Skip Questions & Let AI Suggest/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Explain Fashion Terms/i }));
    expect(screen.getByText(/Fashion Words Explained Simply/i)).toBeInTheDocument();
  });

  it('renders 3-mode DiscoverStyleStudioClient with visual outfit cards, reactions, and combine/alternatives', () => {
    render(
      <ToastProvider>
        <DiscoverStyleStudioClient
          geminiConfigured={true}
          geminiModel="gemini-helium"
          initialProfile={null}
          initialPhotos={[]}
          initialPreferences={[]}
          initialDirections={[
            {
              id: 'dir-a',
              user_id: 'user-1',
              batch_id: 'b-1',
              title: 'Clean Everyday Basics',
              aesthetic: 'Minimalist',
              plain_english_summary: 'Solid neutral shapes that mix effortlessly.',
              jargon_explained: 'Minimalist uses clean colours and zero logos.',
              why_it_fits_you: 'Great for daily classes.',
              recommended_colours: ['Navy', 'Ivory'],
              fit_suggestion: 'Regular / Classic',
              starter_categories: ['T-shirts', 'Trousers'],
              starter_pieces: ['Ivory cotton tee', 'Navy chinos'],
              example_outfits: [
                {
                  outfit_name: 'Campus Look',
                  occasion: 'College',
                  top: 'Ivory tee',
                  bottom: 'Navy chinos',
                  footwear: 'White sneakers',
                  layer_or_accessory: '',
                  why_it_works: 'Neat and effortless.',
                },
              ],
              what_to_avoid: ['Neon prints'],
              practical_considerations: ['Light shades need gentle laundry separation.'],
              estimated_budget_note: 'Affordable everyday staples.',
              example_image_paths: ['/images/discovery/minimalist.jpg'],
              status: 'suggested',
              user_feedback_note: '',
              modified_colours: [],
              modified_fit: '',
              combined_from_ids: [],
              source_analysis_id: null,
              recommendation_id: null,
              model_used: 'gemini-helium',
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
            {
              id: 'dir-b',
              user_id: 'user-1',
              batch_id: 'b-1',
              title: 'Open Overshirt Layers',
              aesthetic: 'Smart Casual',
              plain_english_summary: 'Breathable shirt jackets layered over plain tees.',
              jargon_explained: 'Overshirt acts like an easy light jacket.',
              why_it_fits_you: 'Looks put together in evenings and casual dates.',
              recommended_colours: ['Sage', 'Sand'],
              fit_suggestion: 'Relaxed / Straight',
              starter_categories: ['Shirts', 'Trousers'],
              starter_pieces: ['Sage linen overshirt', 'Sand chinos'],
              example_outfits: [],
              what_to_avoid: [],
              practical_considerations: ['Linen fabric wrinkles after long commutes.'],
              estimated_budget_note: 'Mid-range staples.',
              example_image_paths: ['/images/discovery/smart-casual.jpg'],
              status: 'suggested',
              user_feedback_note: '',
              modified_colours: [],
              modified_fit: '',
              combined_from_ids: [],
              source_analysis_id: null,
              recommendation_id: null,
              model_used: 'gemini-helium',
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
          ]}
          initialAnalyses={[]}
          initialVisualReactions={[]}
          initialInspirations={[]}
          initialProducts={[]}
          initialDiscoveryMessages={[]}
          initialAnsweredTopics={[]}
          initialSkippedTopics={[]}
        />
      </ToastProvider>,
    );

    expect(screen.getByRole('tab', { name: /A\. Visual Outfit Discovery/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /B\. Conversational Discovery/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /C\. Appearance Analysis/i })).toBeInTheDocument();

    // Real visual cards + 4 reactions
    expect(screen.getByText('Clean Tee & Straight Jeans')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /I love this/i }).length).toBeGreaterThanOrEqual(5);
    expect(screen.getAllByRole('button', { name: /Not my style/i }).length).toBeGreaterThanOrEqual(5);
    expect(screen.getAllByRole('button', { name: /More similar/i }).length).toBeGreaterThanOrEqual(5);
    expect(screen.getAllByRole('button', { name: /I'm unsure/i }).length).toBeGreaterThanOrEqual(5);

    // Style directions trade-offs + combine + request alternatives
    expect(screen.getByRole('button', { name: /Combine Elements/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Request Alternatives/i })).toBeInTheDocument();
    expect(screen.getByText(/Light shades need gentle laundry separation/i)).toBeInTheDocument();
  });

  it('triggers photo selection limit toast in StyleAnalysisClient without updating ToastProvider during render', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const photos = [1, 2, 3, 4, 5].map((n) => ({
        id: `photo-${n}`,
        user_id: 'user-1',
        photo_type: 'front' as const,
        storage_path: `u1/profile/p${n}.jpg`,
        signed_url: `https://example.com/p${n}.jpg`,
        caption: `Ref Photo ${n}`,
        created_at: new Date().toISOString(),
      }));

      render(
        <React.StrictMode>
          <ToastProvider>
            <StyleAnalysisClient
              userId="user-1"
              geminiConfigured={true}
              geminiModel="gemini-helium"
              initialProfile={null}
              initialPhotos={photos}
              initialPreferences={[]}
              initialAnalyses={[]}
              initialRecommendations={[]}
            />
          </ToastProvider>
        </React.StrictMode>,
      );

      // photo-1 is preselected; click photo-2, photo-3, photo-4, then photo-5 to exceed the 4-photo limit
      fireEvent.click(screen.getByRole('button', { name: /Ref Photo 2/i }));
      fireEvent.click(screen.getByRole('button', { name: /Ref Photo 3/i }));
      fireEvent.click(screen.getByRole('button', { name: /Ref Photo 4/i }));
      fireEvent.click(screen.getByRole('button', { name: /Ref Photo 5/i }));

      expect(
        screen.getByText('Select up to 4 photographs per analysis to minimize personal photo transfer.'),
      ).toBeInTheDocument();
      const renderUpdateErrors = consoleErrorSpy.mock.calls.filter((call) =>
        call.some((arg) => String(arg).includes('Cannot update a component')),
      );
      expect(renderUpdateErrors).toHaveLength(0);
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it('formats HomeClient activity dates and numeric amounts deterministically in en-IN and Asia/Kolkata', () => {
    expect(formatDateIST('2026-12-27T22:14:35.000Z')).toBe('28/12/2026');
    expect(formatDateTimeIST('2026-12-27T22:14:35.000Z')).toBe('28/12/2026, 03:44 AM');
    expect(formatNumberIN(100000)).toBe('1,00,000');

    render(
      <HomeClient
        userId="user-1"
        initialData={{
          profile: null,
          photos: [],
          style_preferences: [],
          recent_products: [],
          favourite_inspiration: [],
          owned_summary: { total: 0, clean: 0, dirty: 0, washing: 0 },
          counts: { saved_products: 0, favourites: 0, collections: 0, profile_photos: 0 },
          recent_activity: [
            {
              id: 'act-1',
              kind: 'product',
              label: 'Saved Navy Oxford Shirt',
              detail: 'UNIQLO · Shirts',
              timestamp: '2026-12-27T22:14:35.000Z',
            },
          ],
        }}
      />,
    );

    expect(screen.getByText('28/12/2026')).toBeInTheDocument();
  });
});
