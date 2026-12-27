export type ClothingCategory =
  | 'T-shirts'
  | 'Shirts'
  | 'Jeans'
  | 'Trousers'
  | 'Shoes'
  | 'Jackets'
  | 'Hoodies'
  | 'Accessories'
  | 'Other';

export type LaundryStatus = 'Clean' | 'Dirty' | 'Washing';

export type ProfilePhotoType = 'profile' | 'full_body' | 'front' | 'side' | 'other';

export type ProductSourceType = 'url' | 'photo' | 'screenshot' | 'manual';

export type RecommendationSource =
  | 'appearance_analysis'
  | 'stylist_chat'
  | 'recommendation_engine';

export type RecommendationType =
  | 'outfit'
  | 'garment'
  | 'colour'
  | 'silhouette'
  | 'product_eval'
  | 'aesthetic';

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export type RecommendationFeedbackStatus =
  | 'none'
  | 'liked'
  | 'disliked'
  | 'saved'
  | 'rejected';

export interface PreferredSizes {
  top?: string;
  bottom?: string;
  shoes?: string;
  jacket?: string;
}

export interface PrivacySettings {
  share_photos_with_ai: boolean;
  share_wardrobe_with_ai: boolean;
  share_products_with_ai?: boolean;
  share_photos_with_tryon?: boolean;
}

export type PreferenceProvenanceSource = 'confirmed' | 'ai_suggested';

export interface PreferenceProvenanceMap {
  aesthetics?: Record<string, PreferenceProvenanceSource>;
  colours?: Record<string, PreferenceProvenanceSource>;
  fits?: Record<string, PreferenceProvenanceSource>;
  occasions?: Record<string, PreferenceProvenanceSource>;
  categories?: Record<string, PreferenceProvenanceSource>;
}

export type VisualReactionType = 'love' | 'dislike' | 'similar' | 'unsure';

export interface VisualDiscoveryReaction {
  card_id: string;
  title: string;
  style_tag: string;
  reaction: VisualReactionType;
  colours: string[];
  fit_label: string;
  occasions: string[];
  image_url?: string;
  updated_at?: string;
}

export interface BeginnerOnboardingAnswers {
  occasions: string[];
  fit_feels: string[];
  liked_colours: string[];
  disliked_colours_or_styles: string[];
  impression_goals: string[];
  budget_tier: string;
  daily_lifestyle_note: string;
  current_habits?: string;
  inspirations_note?: string;
  skipped_questions: string[];
  answered_topics?: string[];
  skipped_topics?: string[];
  discovery_session_id?: string | null;
  visual_reactions?: VisualDiscoveryReaction[];
  completed_at?: string | null;
}

export interface StyleDirectionExampleOutfit {
  outfit_name: string;
  occasion: string;
  top: string;
  bottom: string;
  footwear: string;
  layer_or_accessory: string;
  why_it_works: string;
}

export type StyleDirectionStatus =
  | 'suggested'
  | 'accepted'
  | 'modified'
  | 'combined'
  | 'rejected';

export interface StyleDirectionRecord {
  id: string;
  user_id: string;
  batch_id: string;
  title: string;
  aesthetic: string;
  plain_english_summary: string;
  jargon_explained: string;
  why_it_fits_you: string;
  recommended_colours: string[];
  fit_suggestion: string;
  starter_categories: string[];
  starter_pieces: string[];
  example_outfits: StyleDirectionExampleOutfit[];
  what_to_avoid: string[];
  practical_considerations?: string[];
  estimated_budget_note: string;
  example_image_paths?: string[];
  status: StyleDirectionStatus;
  user_feedback_note: string;
  modified_colours: string[];
  modified_fit: string;
  combined_from_ids?: string[];
  source_analysis_id: string | null;
  recommendation_id: string | null;
  model_used: string;
  created_at: string;
  updated_at: string;
}

export interface ProfileRecord {
  id: string;
  owner_email: string;
  name: string;
  height: string;
  weight: string | null;
  chest: string | null;
  waist: string | null;
  shoulders: string | null;
  inseam: string | null;
  collar: string | null;
  preferred_sizes: PreferredSizes;
  skin_tone: string;
  preferred_colours: string[];
  shopping_budget_currency: string;
  shopping_budget_max_item: number | null;
  shopping_budget_monthly: number | null;
  preferred_brands: string[];
  fit_preferences?: string[];
  favourite_categories?: string[];
  preferred_occasions?: string[];
  disliked_styles?: string[];
  style_notes?: string;
  tryon_monthly_budget?: number | null;
  tryon_max_resolution?: '768' | '1024' | '1536';
  onboarding_answers?: BeginnerOnboardingAnswers | null;
  preference_provenance?: PreferenceProvenanceMap | null;
  privacy_settings: PrivacySettings;
  created_at: string;
  updated_at: string;
}

export interface ProfilePhotoRecord {
  id: string;
  user_id: string;
  photo_type: ProfilePhotoType;
  storage_path: string;
  caption: string;
  signed_url?: string | null;
  created_at: string;
}

export interface StylePreferenceRecord {
  id: string;
  user_id: string;
  aesthetic: string;
  priority: number;
  notes: string;
  created_at: string;
}

export interface ProfileBundle {
  profile: ProfileRecord | null;
  photos: ProfilePhotoRecord[];
  style_preferences: StylePreferenceRecord[];
}

export interface ProductRecord {
  id: string;
  user_id: string;
  name: string;
  image_path: string | null;
  external_image_url: string;
  display_image_url?: string | null;
  product_url: string;
  brand: string;
  category: ClothingCategory;
  colour: string;
  price: number | null;
  currency: string;
  size: string;
  description: string;
  platform: string;
  source_type: ProductSourceType;
  is_favourite: boolean;
  is_inspiration: boolean;
  purchase_priority?: 'high' | 'medium' | 'low';
  planned_for_month?: boolean;
  created_at: string;
  updated_at: string;
}

export interface OwnedClothingRecord {
  id: string;
  user_id: string;
  name: string;
  image_path: string | null;
  display_image_url?: string | null;
  category: ClothingCategory;
  colour: string;
  brand: string;
  size: string;
  laundry_status: LaundryStatus;
  last_worn: string | null;
  wear_count: number;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface StyleCollectionRecord {
  id: string;
  user_id: string;
  name: string;
  description: string;
  created_at: string;
  updated_at: string;
}

export interface CollectionItemRecord {
  id: string;
  user_id: string;
  collection_id: string;
  product_id: string | null;
  owned_clothing_id: string | null;
  note: string;
  created_at: string;
}

export interface AppearanceAnalysisRecord {
  id: string;
  user_id: string;
  source_photo_ids: string[];
  model_used: string;
  visible_clothing_preferences: string[];
  general_appearance_observations: string[];
  visible_proportions: string[];
  colours_to_experiment: string[];
  silhouettes_to_explore: string[];
  suitable_aesthetics: string[];
  reasoning: string;
  limitations: string;
  owner_confirmed: boolean;
  owner_corrections: string;
  created_at: string;
  updated_at: string;
}

export interface StyleRecommendationRecord {
  id: string;
  user_id: string;
  source: RecommendationSource;
  recommendation_type: RecommendationType;
  title: string;
  category: string;
  occasion: string;
  aesthetic: string;
  suggested_colours: string[];
  reasoning: string;
  pairing_notes: string;
  estimated_budget: string;
  limitations: string;
  confidence_level: ConfidenceLevel;
  referenced_product_ids: string[];
  referenced_owned_ids: string[];
  feedback_status: RecommendationFeedbackStatus;
  feedback_note: string;
  created_at: string;
  updated_at: string;
}

export interface StylistMessageRecord {
  id: string;
  user_id: string;
  session_id: string;
  role: 'user' | 'assistant';
  content: string;
  referenced_product_ids: string[];
  referenced_owned_ids: string[];
  recommendation_ids: string[];
  model_used: string;
  created_at: string;
}

export type TryOnProviderId =
  | 'fal_vton'
  | 'fal_fashn'
  | 'fal_kling'
  | 'fashn_direct'
  | 'replicate_idm_vton';

export type TryOnGarmentSource = 'discover_product' | 'manual_upload' | 'screenshot';

export type TryOnGarmentCategory = 'upper_body' | 'lower_body' | 'full_body' | 'auto';

export type TryOnGarmentPhotoType = 'auto' | 'flat_lay' | 'on_model';

export type TryOnJobStatus =
  | 'queued'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface TryOnJobRecord {
  id: string;
  user_id: string;
  profile_photo_id: string;
  product_id: string | null;
  garment_source: TryOnGarmentSource;
  garment_image_path: string | null;
  garment_external_url: string;
  garment_name: string;
  garment_category: TryOnGarmentCategory;
  garment_photo_type: TryOnGarmentPhotoType;
  provider_id: TryOnProviderId | string;
  provider_model: string;
  provider_job_id: string;
  provider_status_url: string;
  provider_response_url: string;
  provider_cancel_url: string;
  request_fingerprint: string;
  max_resolution: number;
  estimated_cost_usd: number;
  actual_cost_usd: number | null;
  status: TryOnJobStatus;
  error_message: string;
  result_image_path: string | null;
  person_signed_url?: string | null;
  garment_display_url?: string | null;
  result_signed_url?: string | null;
  is_saved: boolean;
  user_confirmed: boolean;
  disclaimer_acknowledged: boolean;
  created_at: string;
  updated_at: string;
}

export type ProductVerdict = 'BUY' | 'CONSIDER' | 'SKIP';
export type PurchasePriority = 'high' | 'medium' | 'low';

export interface OutfitCombinationSuggestion {
  outfit_name: string;
  occasion: string;
  owned_item_ids: string[];
  product_ids: string[];
  additional_pieces: string[];
  styling_note: string;
}

export interface ProductEvaluationRecord {
  id: string;
  user_id: string;
  product_id: string;
  verdict: ProductVerdict;
  purchase_priority: PurchasePriority;
  colour_compatibility: string;
  style_compatibility: string;
  preference_suitability: string;
  wardrobe_compatibility: string;
  budget_suitability: string;
  versatility: string;
  verdict_reasoning: string;
  limitations: string;
  outfit_combinations: OutfitCombinationSuggestion[];
  model_used: string;
  created_at: string;
  updated_at: string;
}

export interface ComparisonItemNote {
  product_id: string;
  verdict: ProductVerdict;
  strengths: string[];
  drawbacks: string[];
}

export interface ProductComparisonRecord {
  id: string;
  user_id: string;
  product_ids: string[];
  recommended_product_id: string | null;
  recommendation_summary: string;
  reasoning: string;
  price_comparison: string;
  colour_comparison: string;
  style_comparison: string;
  versatility_comparison: string;
  wardrobe_compatibility_comparison: string;
  preferences_comparison: string;
  item_notes: ComparisonItemNote[];
  limitations: string;
  model_used: string;
  created_at: string;
}

export interface FashionInspirationRecord {
  id: string;
  user_id: string;
  title: string;
  image_path: string | null;
  external_image_url: string;
  display_image_url?: string | null;
  source_url: string;
  linked_styles: string[];
  linked_product_ids: string[];
  linked_owned_ids: string[];
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface WeeklyProductHighlight {
  product_id: string;
  verdict: ProductVerdict;
  reason: string;
}

export interface WeeklyDigestRecord {
  id: string;
  user_id: string;
  week_label: string;
  summary: string;
  recommended_outfits: OutfitCombinationSuggestion[];
  new_fashion_ideas: string[];
  products_worth_considering: WeeklyProductHighlight[];
  existing_wardrobe_combinations: OutfitCombinationSuggestion[];
  potential_wardrobe_gaps: string[];
  limitations: string;
  model_used: string;
  created_at: string;
}
