import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SIGNED_URL_TTL_SECONDS, STORAGE_BUCKET } from '@/lib/supabase/config';
import type {
  AppearanceAnalysisRecord,
  BeginnerOnboardingAnswers,
  CollectionItemRecord,
  FashionInspirationRecord,
  OwnedClothingRecord,
  PreferenceProvenanceMap,
  PreferredSizes,
  ProductComparisonRecord,
  ProductEvaluationRecord,
  ProductRecord,
  ProfileBundle,
  ProfilePhotoRecord,
  ProfilePhotoType,
  ProfileRecord,
  RecommendationFeedbackStatus,
  StyleCollectionRecord,
  StyleDirectionExampleOutfit,
  StyleDirectionRecord,
  StyleDirectionStatus,
  StylePreferenceRecord,
  StyleRecommendationRecord,
  StylistMessageRecord,
  TryOnJobRecord,
  VisualDiscoveryReaction,
  VisualReactionType,
  WeeklyDigestRecord,
} from '@/lib/types';

export type StorageUploadScope = 'profile' | 'products' | 'wardrobe' | 'tryon' | 'inspiration';

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'image/avif',
]);

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

function extFromMime(mime: string, originalName: string): string {
  const lower = mime.toLowerCase();
  if (lower.includes('jpeg') || lower.includes('jpg')) return 'jpg';
  if (lower.includes('png')) return 'png';
  if (lower.includes('webp')) return 'webp';
  if (lower.includes('heic')) return 'heic';
  if (lower.includes('heif')) return 'heif';
  if (lower.includes('avif')) return 'avif';
  const ext = originalName.split('.').pop()?.toLowerCase();
  if (ext && ['jpg', 'jpeg', 'png', 'webp', 'avif', 'heic'].includes(ext)) {
    return ext === 'jpeg' ? 'jpg' : ext;
  }
  return 'jpg';
}

export async function createSignedUrlMap(
  supabase: SupabaseClient,
  paths: Array<string | null | undefined>,
): Promise<Map<string, string>> {
  const unique = Array.from(
    new Set(paths.filter((p): p is string => Boolean(p && p.trim()))),
  );
  const map = new Map<string, string>();
  if (unique.length === 0) return map;

  const { data, error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .createSignedUrls(unique, SIGNED_URL_TTL_SECONDS);

  if (!error && Array.isArray(data)) {
    for (const entry of data) {
      if (entry.path && entry.signedUrl) {
        map.set(entry.path, entry.signedUrl);
      }
    }
    return map;
  }

  for (const path of unique) {
    const single = await supabase.storage
      .from(STORAGE_BUCKET)
      .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
    if (single.data?.signedUrl) {
      map.set(path, single.data.signedUrl);
    }
  }
  return map;
}

export async function uploadPrivateImage(
  supabase: SupabaseClient,
  userId: string,
  scope: StorageUploadScope,
  file: File,
): Promise<{ storage_path: string; signed_url: string | null }> {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Unsupported image format. Please upload JPEG, PNG, WebP, AVIF, or HEIC.');
  }
  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Image must be non-empty and under 10 MB.');
  }

  const ext = extFromMime(file.type, file.name);
  const storagePath = `${userId}/${scope}/${crypto.randomUUID()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(storagePath, buffer, {
      contentType: file.type,
      cacheControl: '3600',
      upsert: false,
    });

  if (error) {
    throw new Error(`Storage upload failed: ${error.message}`);
  }

  const { data: signed } = await supabase.storage
    .from(STORAGE_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);

  return {
    storage_path: storagePath,
    signed_url: signed?.signedUrl ?? null,
  };
}

export async function deleteStoragePaths(
  supabase: SupabaseClient,
  userId: string,
  paths: Array<string | null | undefined>,
): Promise<void> {
  const safePaths = Array.from(
    new Set(
      paths.filter(
        (p): p is string => Boolean(p && p.startsWith(`${userId}/`)),
      ),
    ),
  );
  if (safePaths.length === 0) return;
  await supabase.storage.from(STORAGE_BUCKET).remove(safePaths);
}

export type { ProfileBundle };

function isMissingSchemaFeatureError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('does not exist') ||
    lower.includes('could not find the table') ||
    lower.includes('could not find the') ||
    lower.includes('42p01') ||
    lower.includes('42703') ||
    lower.includes('pgrst204') ||
    lower.includes('pgrst205')
  );
}

function hydrateProfileProvenance(
  profile: ProfileRecord | null,
  stylePreferences: StylePreferenceRecord[],
): ProfileRecord | null {
  if (!profile) return null;
  const existingProv = (profile.preference_provenance ?? {}) as PreferenceProvenanceMap;
  const aestheticProv = { ...(existingProv.aesthetics ?? {}) };
  for (const pref of stylePreferences) {
    if (!aestheticProv[pref.aesthetic]) {
      aestheticProv[pref.aesthetic] =
        pref.notes === 'ai_suggested' ? 'ai_suggested' : 'confirmed';
    }
  }
  return {
    ...profile,
    preference_provenance: {
      ...existingProv,
      aesthetics: aestheticProv,
    },
  };
}

export async function getProfileBundle(
  supabase: SupabaseClient,
  userId: string,
): Promise<ProfileBundle> {
  const [profileRes, photosRes, prefsRes] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabase
      .from('profile_photos')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabase
      .from('style_preferences')
      .select('*')
      .eq('user_id', userId)
      .order('priority', { ascending: true }),
  ]);

  if (profileRes.error) throw new Error(profileRes.error.message);
  if (photosRes.error) throw new Error(photosRes.error.message);
  if (prefsRes.error) throw new Error(prefsRes.error.message);

  const rawPhotos = (photosRes.data ?? []) as ProfilePhotoRecord[];
  const signedMap = await createSignedUrlMap(
    supabase,
    rawPhotos.map((p) => p.storage_path),
  );

  const photos = rawPhotos.map((p) => ({
    ...p,
    signed_url: signedMap.get(p.storage_path) ?? null,
  }));

  const stylePrefs = (prefsRes.data ?? []) as StylePreferenceRecord[];
  return {
    profile: hydrateProfileProvenance(
      (profileRes.data as ProfileRecord | null) ?? null,
      stylePrefs,
    ),
    photos,
    style_preferences: stylePrefs,
  };
}

async function upsertProfileResilient(
  supabase: SupabaseClient,
  upsertPayload: Record<string, unknown>,
): Promise<void> {
  const { error } = await supabase.from('profiles').upsert(upsertPayload, {
    onConflict: 'id',
  });
  if (!error) return;

  if (isMissingSchemaFeatureError(error.message)) {
    const fallback = { ...upsertPayload };
    delete fallback.onboarding_answers;
    delete fallback.preference_provenance;
    const retry = await supabase.from('profiles').upsert(fallback, {
      onConflict: 'id',
    });
    if (!retry.error) return;
    throw new Error(retry.error.message);
  }
  throw new Error(error.message);
}

export async function updateProfileBundle(
  supabase: SupabaseClient,
  userId: string,
  ownerEmail: string,
  input: {
    name: string;
    height: string;
    weight?: string | null;
    chest?: string | null;
    waist?: string | null;
    shoulders?: string | null;
    inseam?: string | null;
    collar?: string | null;
    preferred_sizes: PreferredSizes | Record<string, string | undefined>;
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
    privacy_settings: {
      share_photos_with_ai: boolean;
      share_wardrobe_with_ai: boolean;
      share_products_with_ai?: boolean;
      share_photos_with_tryon?: boolean;
    };
    aesthetics: string[];
  },
): Promise<ProfileBundle> {
  const upsertPayload: Record<string, unknown> = {
    id: userId,
    owner_email: ownerEmail,
    name: input.name,
    height: input.height,
    weight: input.weight ?? null,
    chest: input.chest ?? null,
    waist: input.waist ?? null,
    shoulders: input.shoulders ?? null,
    inseam: input.inseam ?? null,
    collar: input.collar ?? null,
    preferred_sizes: input.preferred_sizes,
    skin_tone: input.skin_tone,
    preferred_colours: input.preferred_colours,
    shopping_budget_currency: input.shopping_budget_currency,
    shopping_budget_max_item: input.shopping_budget_max_item,
    shopping_budget_monthly: input.shopping_budget_monthly,
    preferred_brands: input.preferred_brands,
    privacy_settings: input.privacy_settings,
  };

  if (input.fit_preferences !== undefined) {
    upsertPayload.fit_preferences = input.fit_preferences;
  }
  if (input.favourite_categories !== undefined) {
    upsertPayload.favourite_categories = input.favourite_categories;
  }
  if (input.preferred_occasions !== undefined) {
    upsertPayload.preferred_occasions = input.preferred_occasions;
  }
  if (input.disliked_styles !== undefined) {
    upsertPayload.disliked_styles = input.disliked_styles;
  }
  if (input.style_notes !== undefined) {
    upsertPayload.style_notes = input.style_notes;
  }
  if (input.tryon_monthly_budget !== undefined) {
    upsertPayload.tryon_monthly_budget = input.tryon_monthly_budget;
  }
  if (input.tryon_max_resolution !== undefined) {
    upsertPayload.tryon_max_resolution = input.tryon_max_resolution;
  }
  if (input.onboarding_answers !== undefined) {
    upsertPayload.onboarding_answers = input.onboarding_answers ?? {};
  }
  if (input.preference_provenance !== undefined) {
    upsertPayload.preference_provenance = input.preference_provenance ?? {};
  }

  await upsertProfileResilient(supabase, upsertPayload);

  const { error: delPrefErr } = await supabase
    .from('style_preferences')
    .delete()
    .eq('user_id', userId);
  if (delPrefErr) throw new Error(delPrefErr.message);

  const aestheticProv = input.preference_provenance?.aesthetics ?? {};
  const uniqueAesthetics = Array.from(new Set(input.aesthetics));
  if (uniqueAesthetics.length > 0) {
    const rows = uniqueAesthetics.map((aesthetic, index) => ({
      user_id: userId,
      aesthetic,
      priority: index + 1,
      notes: aestheticProv[aesthetic] === 'ai_suggested' ? 'ai_suggested' : 'confirmed',
    }));
    const { error: insertPrefErr } = await supabase
      .from('style_preferences')
      .insert(rows);
    if (insertPrefErr) throw new Error(insertPrefErr.message);
  }

  return getProfileBundle(supabase, userId);
}

export async function patchProfilePreferences(
  supabase: SupabaseClient,
  userId: string,
  ownerEmail: string,
  patch: {
    privacy_settings?: {
      share_photos_with_ai?: boolean;
      share_wardrobe_with_ai?: boolean;
      share_products_with_ai?: boolean;
      share_photos_with_tryon?: boolean;
    };
    tryon_monthly_budget?: number | null;
    tryon_max_resolution?: '768' | '1024' | '1536';
    add_aesthetic?: string;
    add_colour?: string;
    add_disliked_style?: string;
    confirm_preference?: {
      kind: 'aesthetics' | 'colours' | 'fits' | 'occasions' | 'categories';
      value: string;
    };
    dismiss_preference?: {
      kind: 'aesthetics' | 'colours' | 'fits' | 'occasions' | 'categories';
      value: string;
    };
  },
): Promise<ProfileBundle> {
  const current = await getProfileBundle(supabase, userId);
  const existingProfile = current.profile;

  const mergedPrivacy = {
    share_photos_with_ai:
      patch.privacy_settings?.share_photos_with_ai ??
      existingProfile?.privacy_settings?.share_photos_with_ai ??
      false,
    share_wardrobe_with_ai:
      patch.privacy_settings?.share_wardrobe_with_ai ??
      existingProfile?.privacy_settings?.share_wardrobe_with_ai ??
      false,
    share_products_with_ai:
      patch.privacy_settings?.share_products_with_ai ??
      existingProfile?.privacy_settings?.share_products_with_ai ??
      true,
    share_photos_with_tryon:
      patch.privacy_settings?.share_photos_with_tryon ??
      existingProfile?.privacy_settings?.share_photos_with_tryon ??
      false,
  };

  let nextColours = [...(existingProfile?.preferred_colours ?? [])];
  let nextFits = [...(existingProfile?.fit_preferences ?? [])];
  let nextOccasions = [...(existingProfile?.preferred_occasions ?? [])];
  let nextCategories = [...(existingProfile?.favourite_categories ?? [])];
  let nextDisliked = [...(existingProfile?.disliked_styles ?? [])];
  const nextProv: PreferenceProvenanceMap = {
    aesthetics: { ...(existingProfile?.preference_provenance?.aesthetics ?? {}) },
    colours: { ...(existingProfile?.preference_provenance?.colours ?? {}) },
    fits: { ...(existingProfile?.preference_provenance?.fits ?? {}) },
    occasions: { ...(existingProfile?.preference_provenance?.occasions ?? {}) },
    categories: { ...(existingProfile?.preference_provenance?.categories ?? {}) },
  };

  if (patch.add_colour) {
    nextColours = Array.from(new Set([...nextColours, patch.add_colour]));
    nextProv.colours![patch.add_colour] = 'confirmed';
  }
  if (patch.add_disliked_style) {
    nextDisliked = Array.from(new Set([...nextDisliked, patch.add_disliked_style]));
  }

  if (patch.confirm_preference) {
    const { kind, value } = patch.confirm_preference;
    nextProv[kind] = { ...(nextProv[kind] ?? {}), [value]: 'confirmed' };
    if (kind === 'colours') nextColours = Array.from(new Set([...nextColours, value]));
    if (kind === 'fits') nextFits = Array.from(new Set([...nextFits, value]));
    if (kind === 'occasions') nextOccasions = Array.from(new Set([...nextOccasions, value]));
    if (kind === 'categories') nextCategories = Array.from(new Set([...nextCategories, value]));
    if (kind === 'aesthetics') {
      const existingPref = current.style_preferences.find(
        (s) => s.aesthetic.toLowerCase() === value.toLowerCase(),
      );
      if (existingPref) {
        await supabase
          .from('style_preferences')
          .update({ notes: 'confirmed' })
          .eq('id', existingPref.id)
          .eq('user_id', userId);
      } else {
        await supabase.from('style_preferences').insert({
          user_id: userId,
          aesthetic: value,
          priority: current.style_preferences.length + 1,
          notes: 'confirmed',
        });
      }
    }
  }

  if (patch.dismiss_preference) {
    const { kind, value } = patch.dismiss_preference;
    const mapCopy = { ...(nextProv[kind] ?? {}) };
    delete mapCopy[value];
    nextProv[kind] = mapCopy;
    if (kind === 'colours') nextColours = nextColours.filter((x) => x !== value);
    if (kind === 'fits') nextFits = nextFits.filter((x) => x !== value);
    if (kind === 'occasions') nextOccasions = nextOccasions.filter((x) => x !== value);
    if (kind === 'categories') nextCategories = nextCategories.filter((x) => x !== value);
    if (kind === 'aesthetics') {
      await supabase
        .from('style_preferences')
        .delete()
        .eq('user_id', userId)
        .eq('aesthetic', value);
    }
  }

  const upsertPayload: Record<string, unknown> = {
    id: userId,
    owner_email: existingProfile?.owner_email ?? ownerEmail,
    name: existingProfile?.name || 'Owner',
    privacy_settings: mergedPrivacy,
    preference_provenance: nextProv,
  };

  if (patch.add_colour || patch.confirm_preference?.kind === 'colours' || patch.dismiss_preference?.kind === 'colours') {
    upsertPayload.preferred_colours = nextColours;
  }
  if (patch.confirm_preference?.kind === 'fits' || patch.dismiss_preference?.kind === 'fits') {
    upsertPayload.fit_preferences = nextFits;
  }
  if (patch.confirm_preference?.kind === 'occasions' || patch.dismiss_preference?.kind === 'occasions') {
    upsertPayload.preferred_occasions = nextOccasions;
  }
  if (patch.confirm_preference?.kind === 'categories' || patch.dismiss_preference?.kind === 'categories') {
    upsertPayload.favourite_categories = nextCategories;
  }
  if (patch.add_disliked_style) {
    upsertPayload.disliked_styles = nextDisliked;
  }
  if (patch.tryon_monthly_budget !== undefined) {
    upsertPayload.tryon_monthly_budget = patch.tryon_monthly_budget;
  }
  if (patch.tryon_max_resolution !== undefined) {
    upsertPayload.tryon_max_resolution = patch.tryon_max_resolution;
  }

  await upsertProfileResilient(supabase, upsertPayload);

  if (patch.add_aesthetic) {
    const exists = current.style_preferences.some(
      (s) => s.aesthetic.toLowerCase() === patch.add_aesthetic!.toLowerCase(),
    );
    if (!exists) {
      const { error: insErr } = await supabase.from('style_preferences').insert({
        user_id: userId,
        aesthetic: patch.add_aesthetic,
        priority: current.style_preferences.length + 1,
        notes: 'confirmed',
      });
      if (insErr) throw new Error(insErr.message);
    } else {
      await supabase
        .from('style_preferences')
        .update({ notes: 'confirmed' })
        .eq('user_id', userId)
        .eq('aesthetic', patch.add_aesthetic);
    }
  }

  return getProfileBundle(supabase, userId);
}

export async function addProfilePhoto(
  supabase: SupabaseClient,
  userId: string,
  photoType: ProfilePhotoType,
  storagePath: string,
  caption: string,
): Promise<ProfilePhotoRecord> {
  const { data, error } = await supabase
    .from('profile_photos')
    .insert({
      user_id: userId,
      photo_type: photoType,
      storage_path: storagePath,
      caption,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to save profile photograph.');
  }

  const signedMap = await createSignedUrlMap(supabase, [storagePath]);
  return {
    ...(data as ProfilePhotoRecord),
    signed_url: signedMap.get(storagePath) ?? null,
  };
}

export async function deleteProfilePhoto(
  supabase: SupabaseClient,
  userId: string,
  photoId: string,
): Promise<void> {
  const { data: existing, error: fetchErr } = await supabase
    .from('profile_photos')
    .select('*')
    .eq('id', photoId)
    .eq('user_id', userId)
    .maybeSingle();

  if (fetchErr) throw new Error(fetchErr.message);
  if (!existing) throw new Error('Photograph not found.');

  const { error: delErr } = await supabase
    .from('profile_photos')
    .delete()
    .eq('id', photoId)
    .eq('user_id', userId);

  if (delErr) throw new Error(delErr.message);
  await deleteStoragePaths(supabase, userId, [existing.storage_path]);
}

async function attachProductDisplayUrls(
  supabase: SupabaseClient,
  rows: ProductRecord[],
): Promise<ProductRecord[]> {
  const signedMap = await createSignedUrlMap(
    supabase,
    rows.map((r) => r.image_path),
  );
  return rows.map((row) => ({
    ...row,
    display_image_url:
      (row.image_path ? signedMap.get(row.image_path) : null) ||
      row.external_image_url ||
      null,
  }));
}

export async function listProducts(
  supabase: SupabaseClient,
  userId: string,
): Promise<ProductRecord[]> {
  const { data, error } = await supabase
    .from('products')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return attachProductDisplayUrls(supabase, (data ?? []) as ProductRecord[]);
}

export async function createProduct(
  supabase: SupabaseClient,
  userId: string,
  input: Omit<
    ProductRecord,
    'id' | 'user_id' | 'created_at' | 'updated_at' | 'display_image_url'
  >,
): Promise<ProductRecord> {
  const { data, error } = await supabase
    .from('products')
    .insert({
      ...input,
      user_id: userId,
    })
    .select('*')
    .single();

  if (error || !data) throw new Error(error?.message ?? 'Failed to save product.');
  const [hydrated] = await attachProductDisplayUrls(supabase, [data as ProductRecord]);
  return hydrated;
}

export async function updateProduct(
  supabase: SupabaseClient,
  userId: string,
  productId: string,
  patch: Partial<
    Omit<ProductRecord, 'id' | 'user_id' | 'created_at' | 'updated_at' | 'display_image_url'>
  >,
): Promise<ProductRecord> {
  const { data: existing, error: findErr } = await supabase
    .from('products')
    .select('id, image_path')
    .eq('id', productId)
    .eq('user_id', userId)
    .maybeSingle();

  if (findErr) throw new Error(findErr.message);
  if (!existing) throw new Error('Product not found.');

  const { data, error } = await supabase
    .from('products')
    .update(patch)
    .eq('id', productId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error || !data) throw new Error(error?.message ?? 'Failed to update product.');

  if (
    patch.image_path !== undefined &&
    existing.image_path &&
    existing.image_path !== patch.image_path
  ) {
    await deleteStoragePaths(supabase, userId, [existing.image_path]);
  }

  const [hydrated] = await attachProductDisplayUrls(supabase, [data as ProductRecord]);
  return hydrated;
}

export async function deleteProduct(
  supabase: SupabaseClient,
  userId: string,
  productId: string,
): Promise<void> {
  const { data: existing, error: findErr } = await supabase
    .from('products')
    .select('id, image_path')
    .eq('id', productId)
    .eq('user_id', userId)
    .maybeSingle();

  if (findErr) throw new Error(findErr.message);
  if (!existing) throw new Error('Product not found.');

  const { error } = await supabase
    .from('products')
    .delete()
    .eq('id', productId)
    .eq('user_id', userId);

  if (error) throw new Error(error.message);
  if (existing.image_path) {
    await deleteStoragePaths(supabase, userId, [existing.image_path]);
  }
}

async function attachOwnedDisplayUrls(
  supabase: SupabaseClient,
  rows: OwnedClothingRecord[],
): Promise<OwnedClothingRecord[]> {
  const signedMap = await createSignedUrlMap(
    supabase,
    rows.map((r) => r.image_path),
  );
  return rows.map((row) => ({
    ...row,
    display_image_url: row.image_path ? signedMap.get(row.image_path) ?? null : null,
  }));
}

export async function listOwnedClothing(
  supabase: SupabaseClient,
  userId: string,
): Promise<OwnedClothingRecord[]> {
  const { data, error } = await supabase
    .from('owned_clothing')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return attachOwnedDisplayUrls(supabase, (data ?? []) as OwnedClothingRecord[]);
}

export async function createOwnedClothing(
  supabase: SupabaseClient,
  userId: string,
  input: {
    name: string;
    image_path: string;
    category: OwnedClothingRecord['category'];
    colour: string;
    brand: string;
    size: string;
    laundry_status: OwnedClothingRecord['laundry_status'];
    notes: string;
  },
): Promise<OwnedClothingRecord> {
  const { data, error } = await supabase
    .from('owned_clothing')
    .insert({
      ...input,
      user_id: userId,
    })
    .select('*')
    .single();

  if (error || !data) throw new Error(error?.message ?? 'Failed to add wardrobe garment.');
  const [hydrated] = await attachOwnedDisplayUrls(supabase, [data as OwnedClothingRecord]);
  return hydrated;
}

export async function updateOwnedClothing(
  supabase: SupabaseClient,
  userId: string,
  itemId: string,
  patch: Partial<{
    name: string;
    image_path: string;
    category: OwnedClothingRecord['category'];
    colour: string;
    brand: string;
    size: string;
    laundry_status: OwnedClothingRecord['laundry_status'];
    notes: string;
  }>,
  markWornToday?: boolean,
): Promise<OwnedClothingRecord> {
  const { data: existing, error: findErr } = await supabase
    .from('owned_clothing')
    .select('*')
    .eq('id', itemId)
    .eq('user_id', userId)
    .maybeSingle();

  if (findErr) throw new Error(findErr.message);
  if (!existing) throw new Error('Wardrobe item not found.');

  const dbPatch: Record<string, unknown> = { ...patch };
  if (markWornToday) {
    dbPatch.last_worn = new Date().toISOString();
    dbPatch.wear_count = Number(existing.wear_count ?? 0) + 1;
  }

  const { data, error } = await supabase
    .from('owned_clothing')
    .update(dbPatch)
    .eq('id', itemId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error || !data) throw new Error(error?.message ?? 'Failed to update wardrobe garment.');

  if (
    patch.image_path !== undefined &&
    existing.image_path &&
    existing.image_path !== patch.image_path
  ) {
    await deleteStoragePaths(supabase, userId, [existing.image_path]);
  }

  const [hydrated] = await attachOwnedDisplayUrls(supabase, [data as OwnedClothingRecord]);
  return hydrated;
}

export async function deleteOwnedClothing(
  supabase: SupabaseClient,
  userId: string,
  itemId: string,
): Promise<void> {
  const { data: existing, error: findErr } = await supabase
    .from('owned_clothing')
    .select('id, image_path')
    .eq('id', itemId)
    .eq('user_id', userId)
    .maybeSingle();

  if (findErr) throw new Error(findErr.message);
  if (!existing) throw new Error('Wardrobe item not found.');

  const { error } = await supabase
    .from('owned_clothing')
    .delete()
    .eq('id', itemId)
    .eq('user_id', userId);

  if (error) throw new Error(error.message);
  if (existing.image_path) {
    await deleteStoragePaths(supabase, userId, [existing.image_path]);
  }
}

export interface CollectionWithItems extends StyleCollectionRecord {
  items: CollectionItemRecord[];
}

export async function listCollectionsWithItems(
  supabase: SupabaseClient,
  userId: string,
): Promise<CollectionWithItems[]> {
  const [colsRes, itemsRes] = await Promise.all([
    supabase
      .from('style_collections')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabase
      .from('collection_items')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
  ]);

  if (colsRes.error) throw new Error(colsRes.error.message);
  if (itemsRes.error) throw new Error(itemsRes.error.message);

  const itemsByCollection = new Map<string, CollectionItemRecord[]>();
  for (const item of (itemsRes.data ?? []) as CollectionItemRecord[]) {
    const arr = itemsByCollection.get(item.collection_id) ?? [];
    arr.push(item);
    itemsByCollection.set(item.collection_id, arr);
  }

  return ((colsRes.data ?? []) as StyleCollectionRecord[]).map((col) => ({
    ...col,
    items: itemsByCollection.get(col.id) ?? [],
  }));
}

export async function createCollection(
  supabase: SupabaseClient,
  userId: string,
  input: { name: string; description: string },
): Promise<CollectionWithItems> {
  const { data, error } = await supabase
    .from('style_collections')
    .insert({ ...input, user_id: userId })
    .select('*')
    .single();

  if (error || !data) throw new Error(error?.message ?? 'Failed to create collection.');
  return { ...(data as StyleCollectionRecord), items: [] };
}

export async function updateCollection(
  supabase: SupabaseClient,
  userId: string,
  collectionId: string,
  patch: { name?: string; description?: string },
): Promise<StyleCollectionRecord> {
  const { data, error } = await supabase
    .from('style_collections')
    .update(patch)
    .eq('id', collectionId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error || !data) throw new Error(error?.message ?? 'Failed to update collection.');
  return data as StyleCollectionRecord;
}

export async function deleteCollection(
  supabase: SupabaseClient,
  userId: string,
  collectionId: string,
): Promise<void> {
  const { error } = await supabase
    .from('style_collections')
    .delete()
    .eq('id', collectionId)
    .eq('user_id', userId);

  if (error) throw new Error(error.message);
}

export async function addCollectionItem(
  supabase: SupabaseClient,
  userId: string,
  input: {
    collection_id: string;
    product_id?: string | null;
    owned_clothing_id?: string | null;
    note: string;
  },
): Promise<CollectionItemRecord> {
  const { data, error } = await supabase
    .from('collection_items')
    .insert({
      user_id: userId,
      collection_id: input.collection_id,
      product_id: input.product_id ?? null,
      owned_clothing_id: input.owned_clothing_id ?? null,
      note: input.note,
    })
    .select('*')
    .single();

  if (error || !data) throw new Error(error?.message ?? 'Failed to add item to collection.');
  return data as CollectionItemRecord;
}

export async function removeCollectionItem(
  supabase: SupabaseClient,
  userId: string,
  collectionId: string,
  target: { product_id?: string | null; owned_clothing_id?: string | null },
): Promise<void> {
  let query = supabase
    .from('collection_items')
    .delete()
    .eq('user_id', userId)
    .eq('collection_id', collectionId);

  if (target.product_id) {
    query = query.eq('product_id', target.product_id);
  } else if (target.owned_clothing_id) {
    query = query.eq('owned_clothing_id', target.owned_clothing_id);
  } else {
    throw new Error('Specify product_id or owned_clothing_id.');
  }

  const { error } = await query;
  if (error) throw new Error(error.message);
}

export interface ActivityEntry {
  id: string;
  kind: 'product' | 'wardrobe' | 'collection' | 'photo' | 'analysis' | 'recommendation';
  label: string;
  detail: string;
  timestamp: string;
}

export async function downloadPrivatePhotosBase64(
  supabase: SupabaseClient,
  userId: string,
  photoIds: string[],
) {
  const uniqueIds = Array.from(new Set(photoIds));
  const { data: rows, error } = await supabase
    .from('profile_photos')
    .select('*')
    .eq('user_id', userId)
    .in('id', uniqueIds);

  if (error) throw new Error(error.message);
  const photoRows = (rows ?? []) as ProfilePhotoRecord[];
  if (photoRows.length === 0) {
    throw new Error('None of the selected photographs were found.');
  }

  const MAX_TOTAL_IMAGE_BYTES = 18 * 1024 * 1024;
  let totalBytes = 0;

  const downloaded: Array<{
    id: string;
    photoType: string;
    caption: string;
    mimeType: string;
    base64Data: string;
  }> = [];

  for (const row of photoRows) {
    const { data: blob, error: dlErr } = await supabase.storage
      .from(STORAGE_BUCKET)
      .download(row.storage_path);
    if (dlErr || !blob) {
      throw new Error(`Could not load private photograph "${row.photo_type}" for analysis.`);
    }
    const arrayBuf = await blob.arrayBuffer();
    totalBytes += arrayBuf.byteLength;
    if (totalBytes > MAX_TOTAL_IMAGE_BYTES) {
      throw new Error(
        'Selected photographs exceed the 18 MB combined limit. Select fewer or smaller photographs.',
      );
    }
    const mimeType = blob.type && blob.type.startsWith('image/') ? blob.type : 'image/jpeg';
    downloaded.push({
      id: row.id,
      photoType: row.photo_type,
      caption: row.caption,
      mimeType,
      base64Data: Buffer.from(arrayBuf).toString('base64'),
    });
  }

  return downloaded;
}

export async function listAppearanceAnalyses(
  supabase: SupabaseClient,
  userId: string,
): Promise<AppearanceAnalysisRecord[]> {
  const { data, error } = await supabase
    .from('appearance_analyses')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(12);

  if (error) throw new Error(error.message);
  return (data ?? []) as AppearanceAnalysisRecord[];
}

export async function createAppearanceAnalysis(
  supabase: SupabaseClient,
  userId: string,
  input: Omit<
    AppearanceAnalysisRecord,
    'id' | 'user_id' | 'owner_confirmed' | 'owner_corrections' | 'created_at' | 'updated_at'
  >,
): Promise<AppearanceAnalysisRecord> {
  const { data, error } = await supabase
    .from('appearance_analyses')
    .insert({
      ...input,
      user_id: userId,
      owner_confirmed: false,
      owner_corrections: '',
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to save appearance analysis.');
  }
  return data as AppearanceAnalysisRecord;
}

export async function updateAppearanceAnalysisConfirmation(
  supabase: SupabaseClient,
  userId: string,
  analysisId: string,
  patch: Partial<
    Pick<
      AppearanceAnalysisRecord,
      | 'owner_confirmed'
      | 'owner_corrections'
      | 'visible_clothing_preferences'
      | 'general_appearance_observations'
      | 'visible_proportions'
      | 'colours_to_experiment'
      | 'silhouettes_to_explore'
      | 'suitable_aesthetics'
    >
  >,
): Promise<AppearanceAnalysisRecord> {
  const { data, error } = await supabase
    .from('appearance_analyses')
    .update(patch)
    .eq('id', analysisId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Appearance analysis record not found.');
  }
  return data as AppearanceAnalysisRecord;
}

export async function deleteAppearanceAnalysis(
  supabase: SupabaseClient,
  userId: string,
  analysisId: string,
): Promise<void> {
  const { error } = await supabase
    .from('appearance_analyses')
    .delete()
    .eq('id', analysisId)
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
}

export async function listStyleRecommendations(
  supabase: SupabaseClient,
  userId: string,
): Promise<StyleRecommendationRecord[]> {
  const { data, error } = await supabase
    .from('style_recommendations')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) throw new Error(error.message);
  return (data ?? []) as StyleRecommendationRecord[];
}

export async function saveStyleRecommendations(
  supabase: SupabaseClient,
  userId: string,
  rows: Array<
    Omit<
      StyleRecommendationRecord,
      'id' | 'user_id' | 'feedback_status' | 'feedback_note' | 'created_at' | 'updated_at'
    >
  >,
): Promise<StyleRecommendationRecord[]> {
  if (rows.length === 0) return [];
  const { data, error } = await supabase
    .from('style_recommendations')
    .insert(
      rows.map((r) => ({
        ...r,
        user_id: userId,
        feedback_status: 'none',
        feedback_note: '',
      })),
    )
    .select('*');

  if (error) throw new Error(error.message);
  return (data ?? []) as StyleRecommendationRecord[];
}

export async function updateRecommendationFeedback(
  supabase: SupabaseClient,
  userId: string,
  recommendationId: string,
  feedback_status: RecommendationFeedbackStatus,
  feedback_note?: string,
): Promise<StyleRecommendationRecord> {
  const patch: Record<string, unknown> = { feedback_status };
  if (feedback_note !== undefined) patch.feedback_note = feedback_note;

  const { data, error } = await supabase
    .from('style_recommendations')
    .update(patch)
    .eq('id', recommendationId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Recommendation not found.');
  }
  return data as StyleRecommendationRecord;
}

export async function deleteStyleRecommendation(
  supabase: SupabaseClient,
  userId: string,
  recommendationId: string,
): Promise<void> {
  const { error } = await supabase
    .from('style_recommendations')
    .delete()
    .eq('id', recommendationId)
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
}

export async function listStylistMessages(
  supabase: SupabaseClient,
  userId: string,
  sessionId?: string,
  options?: { mode?: 'stylist' | 'discovery' | 'all' },
): Promise<StylistMessageRecord[]> {
  let query = supabase
    .from('stylist_messages')
    .select('*')
    .eq('user_id', userId);

  if (sessionId) {
    query = query.eq('session_id', sessionId);
  }

  const { data, error } = await query
    .order('created_at', { ascending: true })
    .limit(80);

  if (error) throw new Error(error.message);
  const rows = (data ?? []) as StylistMessageRecord[];
  const mode = options?.mode ?? 'stylist';
  if (mode === 'discovery') {
    return rows.filter((r) => r.model_used?.startsWith('discovery:'));
  }
  if (mode === 'stylist') {
    return rows.filter((r) => !r.model_used?.startsWith('discovery:'));
  }
  return rows;
}

export async function appendStylistMessages(
  supabase: SupabaseClient,
  userId: string,
  messages: Array<Omit<StylistMessageRecord, 'id' | 'user_id' | 'created_at'>>,
): Promise<StylistMessageRecord[]> {
  if (messages.length === 0) return [];
  const { data, error } = await supabase
    .from('stylist_messages')
    .insert(
      messages.map((m) => ({
        ...m,
        user_id: userId,
      })),
    )
    .select('*');

  if (error) throw new Error(error.message);
  return (data ?? []) as StylistMessageRecord[];
}

export async function clearStylistMessages(
  supabase: SupabaseClient,
  userId: string,
): Promise<void> {
  const { data } = await supabase
    .from('stylist_messages')
    .select('id, model_used')
    .eq('user_id', userId);
  const nonDiscoveryIds = ((data ?? []) as Array<{ id: string; model_used: string }>)
    .filter((m) => !m.model_used?.startsWith('discovery:'))
    .map((m) => m.id);
  if (nonDiscoveryIds.length === 0) return;
  const { error } = await supabase
    .from('stylist_messages')
    .delete()
    .eq('user_id', userId)
    .in('id', nonDiscoveryIds);
  if (error) throw new Error(error.message);
}

// =============================================================================
// PHASE 3: PRIVATE MEDIA HELPERS & VIRTUAL TRY-ON JOBS
// =============================================================================

export async function downloadPrivateObjectBytes(
  supabase: SupabaseClient,
  userId: string,
  storagePath: string,
): Promise<{ bytes: Buffer; mimeType: string }> {
  if (!storagePath.startsWith(`${userId}/`)) {
    throw new Error('Unauthorized private storage path.');
  }
  const { data: blob, error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .download(storagePath);
  if (error || !blob) {
    throw new Error(`Could not load private image from storage (${error?.message ?? 'missing'}).`);
  }
  const arrayBuf = await blob.arrayBuffer();
  return {
    bytes: Buffer.from(arrayBuf),
    mimeType: blob.type || 'image/jpeg',
  };
}

export async function uploadPrivateBytes(
  supabase: SupabaseClient,
  userId: string,
  scope: StorageUploadScope,
  bytes: Buffer,
  mimeType: string,
): Promise<string> {
  const ext = extFromMime(mimeType, 'result.png');
  const storagePath = `${userId}/${scope}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(storagePath, bytes, {
    contentType: mimeType,
    cacheControl: '3600',
    upsert: false,
  });
  if (error) {
    throw new Error(`Could not store generated try-on output privately: ${error.message}`);
  }
  return storagePath;
}

export async function hydrateTryOnJobs(
  supabase: SupabaseClient,
  userId: string,
  rows: TryOnJobRecord[],
): Promise<TryOnJobRecord[]> {
  if (rows.length === 0) return [];
  const photoIds = Array.from(new Set(rows.map((r) => r.profile_photo_id).filter(Boolean)));
  const { data: photos } = await supabase
    .from('profile_photos')
    .select('id, storage_path')
    .eq('user_id', userId)
    .in('id', photoIds);

  const photoPathMap = new Map<string, string>();
  for (const p of (photos ?? []) as Array<{ id: string; storage_path: string }>) {
    photoPathMap.set(p.id, p.storage_path);
  }

  const allPaths: Array<string | null | undefined> = [];
  for (const row of rows) {
    allPaths.push(photoPathMap.get(row.profile_photo_id));
    allPaths.push(row.garment_image_path);
    allPaths.push(row.result_image_path);
  }
  const signedMap = await createSignedUrlMap(supabase, allPaths);

  return rows.map((row) => {
    const personPath = photoPathMap.get(row.profile_photo_id);
    return {
      ...row,
      estimated_cost_usd: Number(row.estimated_cost_usd ?? 0),
      actual_cost_usd: row.actual_cost_usd != null ? Number(row.actual_cost_usd) : null,
      person_signed_url: personPath ? signedMap.get(personPath) ?? null : null,
      garment_display_url:
        (row.garment_image_path ? signedMap.get(row.garment_image_path) : null) ||
        row.garment_external_url ||
        null,
      result_signed_url: row.result_image_path
        ? signedMap.get(row.result_image_path) ?? null
        : null,
    };
  });
}

export async function listTryOnJobs(
  supabase: SupabaseClient,
  userId: string,
): Promise<TryOnJobRecord[]> {
  const { data, error } = await supabase
    .from('tryon_jobs')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(40);

  if (error) throw new Error(error.message);
  return hydrateTryOnJobs(supabase, userId, (data ?? []) as TryOnJobRecord[]);
}

export async function getTryOnJob(
  supabase: SupabaseClient,
  userId: string,
  jobId: string,
): Promise<TryOnJobRecord | null> {
  const { data, error } = await supabase
    .from('tryon_jobs')
    .select('*')
    .eq('id', jobId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;
  const [hydrated] = await hydrateTryOnJobs(supabase, userId, [data as TryOnJobRecord]);
  return hydrated ?? null;
}

export async function findDuplicateTryOnJob(
  supabase: SupabaseClient,
  userId: string,
  fingerprint: string,
): Promise<TryOnJobRecord | null> {
  const { data, error } = await supabase
    .from('tryon_jobs')
    .select('*')
    .eq('user_id', userId)
    .eq('request_fingerprint', fingerprint)
    .in('status', ['queued', 'processing', 'completed'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return (data as TryOnJobRecord | null) ?? null;
}

export async function getMonthlyTryOnSpendUsd(
  supabase: SupabaseClient,
  userId: string,
): Promise<number> {
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const { data, error } = await supabase
    .from('tryon_jobs')
    .select('status, estimated_cost_usd, actual_cost_usd')
    .eq('user_id', userId)
    .gte('created_at', monthStart)
    .in('status', ['queued', 'processing', 'completed']);

  if (error) throw new Error(error.message);
  let total = 0;
  for (const row of (data ?? []) as Array<{
    estimated_cost_usd: number;
    actual_cost_usd: number | null;
  }>) {
    total += Number(row.actual_cost_usd ?? row.estimated_cost_usd ?? 0);
  }
  return Number(total.toFixed(4));
}

export async function createTryOnJob(
  supabase: SupabaseClient,
  userId: string,
  input: Omit<
    TryOnJobRecord,
    | 'id'
    | 'user_id'
    | 'person_signed_url'
    | 'garment_display_url'
    | 'result_signed_url'
    | 'created_at'
    | 'updated_at'
  >,
): Promise<TryOnJobRecord> {
  const { data, error } = await supabase
    .from('tryon_jobs')
    .insert({ ...input, user_id: userId })
    .select('*')
    .single();

  if (error || !data) throw new Error(error?.message ?? 'Failed to record try-on job.');
  const [hydrated] = await hydrateTryOnJobs(supabase, userId, [data as TryOnJobRecord]);
  return hydrated;
}

export async function updateTryOnJob(
  supabase: SupabaseClient,
  userId: string,
  jobId: string,
  patch: Partial<
    Pick<
      TryOnJobRecord,
      | 'status'
      | 'error_message'
      | 'result_image_path'
      | 'actual_cost_usd'
      | 'is_saved'
      | 'provider_job_id'
      | 'provider_status_url'
      | 'provider_response_url'
      | 'provider_cancel_url'
    >
  >,
): Promise<TryOnJobRecord> {
  const { data, error } = await supabase
    .from('tryon_jobs')
    .update(patch)
    .eq('id', jobId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error || !data) throw new Error(error?.message ?? 'Try-on job not found.');
  const [hydrated] = await hydrateTryOnJobs(supabase, userId, [data as TryOnJobRecord]);
  return hydrated;
}

export async function deleteTryOnJob(
  supabase: SupabaseClient,
  userId: string,
  jobId: string,
): Promise<void> {
  const { data: existing, error: findErr } = await supabase
    .from('tryon_jobs')
    .select('id, result_image_path, garment_image_path, garment_source')
    .eq('id', jobId)
    .eq('user_id', userId)
    .maybeSingle();

  if (findErr) throw new Error(findErr.message);
  if (!existing) throw new Error('Try-on job not found.');

  const { error } = await supabase
    .from('tryon_jobs')
    .delete()
    .eq('id', jobId)
    .eq('user_id', userId);
  if (error) throw new Error(error.message);

  const toDelete: Array<string | null> = [existing.result_image_path];
  if (
    existing.garment_source !== 'discover_product' &&
    existing.garment_image_path?.startsWith(`${userId}/tryon/`)
  ) {
    toDelete.push(existing.garment_image_path);
  }
  await deleteStoragePaths(supabase, userId, toDelete);
}

// =============================================================================
// PHASE 4: PERSONAL AI SHOPPING AGENT (EVALUATIONS, COMPARISONS, INSPIRATIONS, DIGESTS)
// =============================================================================

export async function listProductEvaluations(
  supabase: SupabaseClient,
  userId: string,
): Promise<ProductEvaluationRecord[]> {
  const { data, error } = await supabase
    .from('product_evaluations')
    .select('*')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(100);

  if (error) throw new Error(error.message);
  return (data ?? []) as ProductEvaluationRecord[];
}

export async function upsertProductEvaluation(
  supabase: SupabaseClient,
  userId: string,
  input: Omit<
    ProductEvaluationRecord,
    'id' | 'user_id' | 'created_at' | 'updated_at'
  >,
): Promise<ProductEvaluationRecord> {
  const { data, error } = await supabase
    .from('product_evaluations')
    .upsert(
      {
        ...input,
        user_id: userId,
      },
      { onConflict: 'user_id,product_id' },
    )
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to save product evaluation.');
  }

  // Sync suggested purchase_priority to the product row if not already manually prioritized
  await supabase
    .from('products')
    .update({ purchase_priority: input.purchase_priority })
    .eq('id', input.product_id)
    .eq('user_id', userId);

  return data as ProductEvaluationRecord;
}

export async function deleteProductEvaluation(
  supabase: SupabaseClient,
  userId: string,
  evaluationId: string,
): Promise<void> {
  const { error } = await supabase
    .from('product_evaluations')
    .delete()
    .eq('id', evaluationId)
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
}

export async function listProductComparisons(
  supabase: SupabaseClient,
  userId: string,
): Promise<ProductComparisonRecord[]> {
  const { data, error } = await supabase
    .from('product_comparisons')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(20);

  if (error) throw new Error(error.message);
  return (data ?? []) as ProductComparisonRecord[];
}

export async function saveProductComparison(
  supabase: SupabaseClient,
  userId: string,
  input: Omit<ProductComparisonRecord, 'id' | 'user_id' | 'created_at'>,
): Promise<ProductComparisonRecord> {
  const { data, error } = await supabase
    .from('product_comparisons')
    .insert({ ...input, user_id: userId })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to save product comparison.');
  }
  return data as ProductComparisonRecord;
}

export async function deleteProductComparison(
  supabase: SupabaseClient,
  userId: string,
  comparisonId: string,
): Promise<void> {
  const { error } = await supabase
    .from('product_comparisons')
    .delete()
    .eq('id', comparisonId)
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
}

async function hydrateInspirationDisplayUrls(
  supabase: SupabaseClient,
  rows: FashionInspirationRecord[],
): Promise<FashionInspirationRecord[]> {
  const signedMap = await createSignedUrlMap(
    supabase,
    rows.map((r) => r.image_path),
  );
  return rows.map((row) => ({
    ...row,
    display_image_url:
      (row.image_path ? signedMap.get(row.image_path) : null) ||
      row.external_image_url ||
      null,
  }));
}

export async function listFashionInspirations(
  supabase: SupabaseClient,
  userId: string,
): Promise<FashionInspirationRecord[]> {
  const { data, error } = await supabase
    .from('fashion_inspirations')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(60);

  if (error) throw new Error(error.message);
  return hydrateInspirationDisplayUrls(supabase, (data ?? []) as FashionInspirationRecord[]);
}

export async function createFashionInspiration(
  supabase: SupabaseClient,
  userId: string,
  input: Omit<
    FashionInspirationRecord,
    'id' | 'user_id' | 'display_image_url' | 'created_at' | 'updated_at'
  >,
): Promise<FashionInspirationRecord> {
  const { data, error } = await supabase
    .from('fashion_inspirations')
    .insert({ ...input, user_id: userId })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to save fashion inspiration.');
  }
  const [hydrated] = await hydrateInspirationDisplayUrls(supabase, [
    data as FashionInspirationRecord,
  ]);
  return hydrated;
}

export async function updateFashionInspiration(
  supabase: SupabaseClient,
  userId: string,
  inspirationId: string,
  patch: Partial<
    Pick<
      FashionInspirationRecord,
      'title' | 'linked_styles' | 'linked_product_ids' | 'linked_owned_ids' | 'notes'
    >
  >,
): Promise<FashionInspirationRecord> {
  const { data, error } = await supabase
    .from('fashion_inspirations')
    .update(patch)
    .eq('id', inspirationId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Inspiration record not found.');
  }
  const [hydrated] = await hydrateInspirationDisplayUrls(supabase, [
    data as FashionInspirationRecord,
  ]);
  return hydrated;
}

export async function deleteFashionInspiration(
  supabase: SupabaseClient,
  userId: string,
  inspirationId: string,
): Promise<void> {
  const { data: existing, error: findErr } = await supabase
    .from('fashion_inspirations')
    .select('id, image_path')
    .eq('id', inspirationId)
    .eq('user_id', userId)
    .maybeSingle();

  if (findErr) throw new Error(findErr.message);
  if (!existing) throw new Error('Inspiration record not found.');

  const { error } = await supabase
    .from('fashion_inspirations')
    .delete()
    .eq('id', inspirationId)
    .eq('user_id', userId);
  if (error) throw new Error(error.message);

  if (existing.image_path) {
    await deleteStoragePaths(supabase, userId, [existing.image_path]);
  }
}

export async function listWeeklyDigests(
  supabase: SupabaseClient,
  userId: string,
): Promise<WeeklyDigestRecord[]> {
  const { data, error } = await supabase
    .from('weekly_digests')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(12);

  if (error) throw new Error(error.message);
  return (data ?? []) as WeeklyDigestRecord[];
}

export async function saveWeeklyDigest(
  supabase: SupabaseClient,
  userId: string,
  input: Omit<WeeklyDigestRecord, 'id' | 'user_id' | 'created_at'>,
): Promise<WeeklyDigestRecord> {
  const { data, error } = await supabase
    .from('weekly_digests')
    .insert({ ...input, user_id: userId })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to save weekly fashion assistant digest.');
  }
  return data as WeeklyDigestRecord;
}

export async function deleteWeeklyDigest(
  supabase: SupabaseClient,
  userId: string,
  digestId: string,
): Promise<void> {
  const { error } = await supabase
    .from('weekly_digests')
    .delete()
    .eq('id', digestId)
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
}

export async function getDashboardBundle(
  supabase: SupabaseClient,
  userId: string,
) {
  const [
    profileBundle,
    products,
    owned,
    collections,
    analyses,
    recommendations,
    tryonJobs,
    evaluations,
    inspirations,
    digests,
  ] = await Promise.all([
    getProfileBundle(supabase, userId),
    listProducts(supabase, userId),
    listOwnedClothing(supabase, userId),
    listCollectionsWithItems(supabase, userId),
    listAppearanceAnalyses(supabase, userId).catch(() => [] as AppearanceAnalysisRecord[]),
    listStyleRecommendations(supabase, userId).catch(() => [] as StyleRecommendationRecord[]),
    listTryOnJobs(supabase, userId).catch(() => [] as TryOnJobRecord[]),
    listProductEvaluations(supabase, userId).catch(() => [] as ProductEvaluationRecord[]),
    listFashionInspirations(supabase, userId).catch(() => [] as FashionInspirationRecord[]),
    listWeeklyDigests(supabase, userId).catch(() => [] as WeeklyDigestRecord[]),
  ]);

  const favouriteInspiration = products
    .filter((p) => p.is_favourite || p.is_inspiration)
    .slice(0, 6);

  const activity: ActivityEntry[] = [
    ...products.slice(0, 5).map((p) => ({
      id: `prod-${p.id}`,
      kind: 'product' as const,
      label: `Saved product: ${p.name}`,
      detail: `${p.brand || p.platform} · ${p.category}`,
      timestamp: p.created_at,
    })),
    ...owned.slice(0, 5).map((w) => ({
      id: `ward-${w.id}`,
      kind: 'wardrobe' as const,
      label: `Added to wardrobe: ${w.name}`,
      detail: `${w.category} · ${w.laundry_status}`,
      timestamp: w.created_at,
    })),
    ...collections.slice(0, 3).map((c) => ({
      id: `col-${c.id}`,
      kind: 'collection' as const,
      label: `Collection: ${c.name}`,
      detail: `${c.items.length} curated item${c.items.length === 1 ? '' : 's'}`,
      timestamp: c.updated_at,
    })),
    ...profileBundle.photos.slice(0, 3).map((ph) => ({
      id: `photo-${ph.id}`,
      kind: 'photo' as const,
      label: `Uploaded ${ph.photo_type.replace('_', ' ')} photograph`,
      detail: ph.caption || 'Private lookbook reference',
      timestamp: ph.created_at,
    })),
    ...analyses.slice(0, 2).map((a) => ({
      id: `analysis-${a.id}`,
      kind: 'analysis' as const,
      label: a.owner_confirmed ? 'Confirmed AI Style Analysis' : 'Generated AI Style Analysis',
      detail: a.suitable_aesthetics.slice(0, 3).join(', ') || 'Appearance dossier',
      timestamp: a.updated_at,
    })),
    ...recommendations.slice(0, 4).map((r) => ({
      id: `rec-${r.id}`,
      kind: 'recommendation' as const,
      label: `Stylist recommendation: ${r.title}`,
      detail:
        r.feedback_status !== 'none'
          ? `Feedback: ${r.feedback_status}`
          : `${r.category}${r.occasion ? ` · ${r.occasion}` : ''}`,
      timestamp: r.updated_at,
    })),
  ]
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
    .slice(0, 8);

  return {
    profile: profileBundle.profile,
    photos: profileBundle.photos,
    style_preferences: profileBundle.style_preferences,
    recent_products: products.slice(0, 6),
    favourite_inspiration: favouriteInspiration,
    latest_analysis: analyses[0] ?? null,
    saved_recommendations: recommendations
      .filter((r) => r.feedback_status === 'saved' || r.feedback_status === 'liked')
      .slice(0, 4),
    owned_summary: {
      total: owned.length,
      clean: owned.filter((i) => i.laundry_status === 'Clean').length,
      dirty: owned.filter((i) => i.laundry_status === 'Dirty').length,
      washing: owned.filter((i) => i.laundry_status === 'Washing').length,
    },
    counts: {
      saved_products: products.length,
      favourites: products.filter((p) => p.is_favourite).length,
      collections: collections.length,
      profile_photos: profileBundle.photos.length,
      analyses: analyses.length,
      recommendations: recommendations.length,
      tryon_jobs: tryonJobs.length,
      evaluations: evaluations.length,
      inspirations: inspirations.length,
      weekly_digests: digests.length,
    },
    recent_activity: activity,
  };
}

export async function exportAllOwnerData(
  supabase: SupabaseClient,
  userId: string,
) {
  const [
    profileBundle,
    products,
    owned,
    collections,
    analyses,
    recommendations,
    chat,
    tryonJobs,
    evaluations,
    comparisons,
    inspirations,
    digests,
    directions,
  ] = await Promise.all([
    getProfileBundle(supabase, userId),
    listProducts(supabase, userId),
    listOwnedClothing(supabase, userId),
    listCollectionsWithItems(supabase, userId),
    listAppearanceAnalyses(supabase, userId).catch(() => [] as AppearanceAnalysisRecord[]),
    listStyleRecommendations(supabase, userId).catch(() => [] as StyleRecommendationRecord[]),
    listStylistMessages(supabase, userId).catch(() => [] as StylistMessageRecord[]),
    listTryOnJobs(supabase, userId).catch(() => [] as TryOnJobRecord[]),
    listProductEvaluations(supabase, userId).catch(() => [] as ProductEvaluationRecord[]),
    listProductComparisons(supabase, userId).catch(() => [] as ProductComparisonRecord[]),
    listFashionInspirations(supabase, userId).catch(() => [] as FashionInspirationRecord[]),
    listWeeklyDigests(supabase, userId).catch(() => [] as WeeklyDigestRecord[]),
    listStyleDiscoveryDirections(supabase, userId).catch(() => [] as StyleDirectionRecord[]),
  ]);

  // Strip temporary signed URLs from portable export so only durable schema data + storage paths are exported.
  return {
    exported_at: new Date().toISOString(),
    schema_version: 'phase5-v1',
    profile: profileBundle.profile,
    style_preferences: profileBundle.style_preferences,
    style_discovery_directions: directions,
    profile_photos: profileBundle.photos.map(({ signed_url: _s, ...rest }) => rest),
    products: products.map(({ display_image_url: _d, ...rest }) => rest),
    owned_clothing: owned.map(({ display_image_url: _d, ...rest }) => rest),
    style_collections: collections,
    appearance_analyses: analyses,
    style_recommendations: recommendations,
    stylist_messages: chat,
    tryon_jobs: tryonJobs.map(
      ({ person_signed_url: _p, garment_display_url: _g, result_signed_url: _r, ...rest }) => rest,
    ),
    product_evaluations: evaluations,
    product_comparisons: comparisons,
    fashion_inspirations: inspirations.map(({ display_image_url: _d, ...rest }) => rest),
    weekly_digests: digests,
  };
}

export async function deleteAllOwnerData(
  supabase: SupabaseClient,
  userId: string,
  scope:
    | 'all'
    | 'photos'
    | 'products'
    | 'wardrobe'
    | 'collections'
    | 'ai_history'
    | 'tryon_history'
    | 'shopping_history',
): Promise<void> {
  if (scope === 'photos' || scope === 'all') {
    const { data: photos } = await supabase
      .from('profile_photos')
      .select('storage_path')
      .eq('user_id', userId);
    await deleteStoragePaths(
      supabase,
      userId,
      (photos ?? []).map((p) => p.storage_path as string),
    );
    await supabase.from('profile_photos').delete().eq('user_id', userId);
  }

  if (scope === 'collections' || scope === 'all') {
    await supabase.from('collection_items').delete().eq('user_id', userId);
    await supabase.from('style_collections').delete().eq('user_id', userId);
  }

  if (scope === 'products' || scope === 'all') {
    const { data: prods } = await supabase
      .from('products')
      .select('image_path')
      .eq('user_id', userId);
    await deleteStoragePaths(
      supabase,
      userId,
      (prods ?? []).map((p) => p.image_path as string | null),
    );
    await supabase.from('products').delete().eq('user_id', userId);
  }

  if (scope === 'wardrobe' || scope === 'all') {
    const { data: owned } = await supabase
      .from('owned_clothing')
      .select('image_path')
      .eq('user_id', userId);
    await deleteStoragePaths(
      supabase,
      userId,
      (owned ?? []).map((o) => o.image_path as string | null),
    );
    await supabase.from('owned_clothing').delete().eq('user_id', userId);
  }

  if (scope === 'ai_history' || scope === 'all') {
    await supabase.from('style_discovery_directions').delete().eq('user_id', userId).then(() => null, () => null);
    await supabase.from('stylist_messages').delete().eq('user_id', userId);
    await supabase.from('style_recommendations').delete().eq('user_id', userId);
    await supabase.from('appearance_analyses').delete().eq('user_id', userId);
  }

  if (scope === 'tryon_history' || scope === 'all') {
    const { data: jobs } = await supabase
      .from('tryon_jobs')
      .select('result_image_path, garment_image_path')
      .eq('user_id', userId);
    const pathsToDelete: Array<string | null> = [];
    for (const j of (jobs ?? []) as Array<{
      result_image_path: string | null;
      garment_image_path: string | null;
    }>) {
      pathsToDelete.push(j.result_image_path);
      if (j.garment_image_path?.startsWith(`${userId}/tryon/`)) {
        pathsToDelete.push(j.garment_image_path);
      }
    }
    await deleteStoragePaths(supabase, userId, pathsToDelete);
    await supabase.from('tryon_jobs').delete().eq('user_id', userId);
  }

  if (scope === 'shopping_history' || scope === 'all') {
    const { data: insps } = await supabase
      .from('fashion_inspirations')
      .select('image_path')
      .eq('user_id', userId);
    await deleteStoragePaths(
      supabase,
      userId,
      (insps ?? []).map((i) => i.image_path as string | null),
    );
    await supabase.from('weekly_digests').delete().eq('user_id', userId);
    await supabase.from('product_comparisons').delete().eq('user_id', userId);
    await supabase.from('product_evaluations').delete().eq('user_id', userId);
    await supabase.from('fashion_inspirations').delete().eq('user_id', userId);
  }

  if (scope === 'all') {
    await supabase.from('style_preferences').delete().eq('user_id', userId);
    await supabase
      .from('profiles')
      .update({
        name: '',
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
        shopping_budget_max_item: null,
        shopping_budget_monthly: null,
        preferred_brands: [],
        fit_preferences: [],
        favourite_categories: [],
        preferred_occasions: [],
        disliked_styles: [],
        style_notes: '',
        tryon_monthly_budget: 2.0,
        tryon_max_resolution: '1024',
        privacy_settings: {
          share_photos_with_ai: false,
          share_wardrobe_with_ai: false,
          share_products_with_ai: true,
          share_photos_with_tryon: false,
        },
      })
      .eq('id', userId);
  }
}


// =============================================================================
// PHASE 5: BEGINNER STYLE DISCOVERY & DIRECTION FEEDBACK REPOSITORY
// =============================================================================

function formatDirectionForRecommendationNotes(dir: {
  plain_english_summary: string;
  jargon_explained: string;
  fit_suggestion: string;
  starter_categories: string[];
  starter_pieces: string[];
  example_outfits: StyleDirectionExampleOutfit[];
  what_to_avoid: string[];
  practical_considerations?: string[];
  example_image_paths?: string[];
}): string {
  const outfitsText = dir.example_outfits
    .map(
      (o, i) =>
        `Outfit ${i + 1} (${o.outfit_name} · ${o.occasion || 'Everyday'}): ${o.top} + ${o.bottom} + ${o.footwear}${o.layer_or_accessory ? ` + ${o.layer_or_accessory}` : ''} — ${o.why_it_works}`,
    )
    .join('\n');
  return [
    `Summary: ${dir.plain_english_summary}`,
    dir.jargon_explained ? `Terms Explained: ${dir.jargon_explained}` : '',
    dir.fit_suggestion ? `Fit Suggestion: ${dir.fit_suggestion}` : '',
    dir.starter_categories.length > 0
      ? `Categories: ${dir.starter_categories.join(', ')}`
      : '',
    `Starter Pieces: ${dir.starter_pieces.join(' · ')}`,
    outfitsText,
    dir.what_to_avoid.length > 0 ? `Skip: ${dir.what_to_avoid.join(', ')}` : '',
    dir.practical_considerations && dir.practical_considerations.length > 0
      ? `Considerations: ${dir.practical_considerations.join(' | ')}`
      : '',
    dir.example_image_paths && dir.example_image_paths.length > 0
      ? `Images: ${dir.example_image_paths.join(', ')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function mapFallbackRecommendationToDirection(
  rec: StyleRecommendationRecord,
): StyleDirectionRecord {
  const lines = (rec.pairing_notes || '').split('\n');
  const getPrefixed = (prefix: string) => {
    const match = lines.find((l) => l.startsWith(prefix));
    return match ? match.slice(prefix.length).trim() : '';
  };

  const outfitLines = lines.filter((l) => l.startsWith('Outfit '));
  const example_outfits: StyleDirectionExampleOutfit[] = outfitLines.map((line, idx) => {
    const prefixMatch = line.match(/^Outfit \d+ \(/);
    const headerEnd = prefixMatch ? line.indexOf('): ', prefixMatch[0].length) : -1;
    if (!prefixMatch || headerEnd === -1) {
      return {
        outfit_name: `Starter Look ${idx + 1}`,
        occasion: rec.occasion || 'Everyday',
        top: line,
        bottom: 'Tailored or straight trousers',
        footwear: 'Clean sneakers or loafers',
        layer_or_accessory: '',
        why_it_works: rec.reasoning,
      };
    }

    const header = line.slice(prefixMatch[0].length, headerEnd);
    const sepIdx = header.lastIndexOf(' · ');
    const outfitName = (sepIdx !== -1 ? header.slice(0, sepIdx) : header).trim();
    const occasion = (sepIdx !== -1 ? header.slice(sepIdx + 3) : rec.occasion || 'Everyday').trim();

    const body = line.slice(headerEnd + 3);
    const reasonIdx = body.lastIndexOf(' — ');
    const itemsText = reasonIdx !== -1 ? body.slice(0, reasonIdx) : body;
    const whyItWorks = reasonIdx !== -1 ? body.slice(reasonIdx + 3).trim() : rec.reasoning;

    const [top, bottom, footwear, ...extraLayers] = itemsText.split(' + ').map((s) => s.trim());
    return {
      outfit_name: outfitName || `Starter Look ${idx + 1}`,
      occasion: occasion || rec.occasion || 'Everyday',
      top: top || 'Clean everyday shirt',
      bottom: bottom || 'Comfortable trousers',
      footwear: footwear || 'Everyday footwear',
      layer_or_accessory: extraLayers.join(' + '),
      why_it_works: whyItWorks || rec.reasoning,
    };
  });

  const starterStr = getPrefixed('Starter Pieces:');
  const categoriesStr = getPrefixed('Categories:');
  const skipStr = getPrefixed('Skip:');
  const considerationsStr = getPrefixed('Considerations:');
  const imagesStr = getPrefixed('Images:');

  let status: StyleDirectionStatus = 'suggested';
  if (rec.feedback_status === 'saved' || rec.feedback_status === 'liked') {
    if (rec.feedback_note.startsWith('Combined direction')) {
      status = 'combined';
    } else {
      status = rec.feedback_note ? 'modified' : 'accepted';
    }
  } else if (rec.feedback_status === 'rejected' || rec.feedback_status === 'disliked') {
    status = 'rejected';
  }

  return {
    id: rec.id,
    user_id: rec.user_id,
    batch_id: rec.id,
    title: rec.title,
    aesthetic: rec.aesthetic,
    plain_english_summary: getPrefixed('Summary:') || rec.reasoning,
    jargon_explained: getPrefixed('Terms Explained:'),
    why_it_fits_you: rec.reasoning,
    recommended_colours: rec.suggested_colours,
    fit_suggestion: getPrefixed('Fit Suggestion:'),
    starter_categories: categoriesStr
      ? categoriesStr.split(',').map((s) => s.trim()).filter(Boolean)
      : rec.category
        ? [rec.category]
        : [],
    starter_pieces: starterStr
      ? starterStr.split(' · ').map((s) => s.trim()).filter(Boolean)
      : [],
    example_outfits,
    what_to_avoid: skipStr
      ? skipStr.split(',').map((s) => s.trim()).filter(Boolean)
      : [],
    practical_considerations: considerationsStr
      ? considerationsStr.split(' | ').map((s) => s.trim()).filter(Boolean)
      : [],
    estimated_budget_note: rec.estimated_budget,
    example_image_paths: imagesStr
      ? imagesStr.split(',').map((s) => s.trim()).filter(Boolean)
      : [],
    status,
    user_feedback_note: rec.feedback_note,
    modified_colours: [],
    modified_fit: '',
    combined_from_ids: [],
    source_analysis_id: null,
    recommendation_id: rec.id,
    model_used: '',
    created_at: rec.created_at,
    updated_at: rec.updated_at,
  };
}

export async function listStyleDiscoveryDirections(
  supabase: SupabaseClient,
  userId: string,
): Promise<StyleDirectionRecord[]> {
  const { data, error } = await supabase
    .from('style_discovery_directions')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(12);

  if (!error) {
    return (data ?? []) as StyleDirectionRecord[];
  }

  if (isMissingSchemaFeatureError(error.message)) {
    const recs = await listStyleRecommendations(supabase, userId);
    return recs
      .filter((r) => r.recommendation_type === 'aesthetic')
      .slice(0, 9)
      .map(mapFallbackRecommendationToDirection);
  }

  throw new Error(error.message);
}

export async function saveStyleDiscoveryDirections(
  supabase: SupabaseClient,
  userId: string,
  params: {
    directions: Array<{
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
    }>;
    occasions: string[];
    sourceAnalysisId: string | null;
    modelUsed: string;
  },
): Promise<StyleDirectionRecord[]> {
  const batchId = crypto.randomUUID();

  // Persist recommendation history rows cleanly for cross-feature Phase 2/4 feedback memory.
  const recRows = await saveStyleRecommendations(
    supabase,
    userId,
    params.directions.map((d) => ({
      source: 'recommendation_engine' as const,
      recommendation_type: 'aesthetic' as const,
      title: d.title,
      category: d.starter_categories[0] ?? 'Other',
      occasion: params.occasions.slice(0, 3).join(', ') || 'Everyday / Beginner Discovery',
      aesthetic: d.aesthetic,
      suggested_colours: d.recommended_colours,
      reasoning: d.why_it_fits_you,
      pairing_notes: formatDirectionForRecommendationNotes(d),
      estimated_budget: d.estimated_budget_note,
      limitations:
        d.practical_considerations && d.practical_considerations.length > 0
          ? d.practical_considerations.join(' · ')
          : 'AI-suggested starting direction — accept, customize, or reject below.',
      confidence_level: 'medium' as const,
      referenced_product_ids: [],
      referenced_owned_ids: [],
    })),
  );

  const insertRows = params.directions.map((d, idx) => ({
    user_id: userId,
    batch_id: batchId,
    title: d.title,
    aesthetic: d.aesthetic,
    plain_english_summary: d.plain_english_summary,
    jargon_explained: d.jargon_explained,
    why_it_fits_you: d.why_it_fits_you,
    recommended_colours: d.recommended_colours,
    fit_suggestion: d.fit_suggestion,
    starter_categories: d.starter_categories,
    starter_pieces: d.starter_pieces,
    example_outfits: d.example_outfits,
    what_to_avoid: d.what_to_avoid,
    practical_considerations: d.practical_considerations ?? [],
    estimated_budget_note: d.estimated_budget_note,
    example_image_paths: d.example_image_paths ?? [],
    status: 'suggested',
    user_feedback_note: '',
    modified_colours: [],
    modified_fit: '',
    combined_from_ids: [],
    source_analysis_id: params.sourceAnalysisId,
    recommendation_id: recRows[idx]?.id ?? null,
    model_used: params.modelUsed,
  }));

  const { data, error } = await supabase
    .from('style_discovery_directions')
    .insert(insertRows)
    .select('*');

  if (!error && data) {
    return data as StyleDirectionRecord[];
  }

  if (error && isMissingSchemaFeatureError(error.message)) {
    return recRows.map(mapFallbackRecommendationToDirection);
  }

  throw new Error(error?.message ?? 'Failed to save style directions.');
}

export async function applyStyleDirectionDecision(
  supabase: SupabaseClient,
  userId: string,
  ownerEmail: string,
  input: {
    directionId: string;
    action: 'accept' | 'modify' | 'combine' | 'reject';
    feedbackNote: string;
    modifiedColours?: string[];
    modifiedFit?: string;
    combineFromIds?: string[];
    customTitle?: string;
    customStarterPieces?: string[];
    addDislikeNoteToProfile?: boolean;
  },
): Promise<{ direction: StyleDirectionRecord; bundle: ProfileBundle }> {
  const existingDirs = await listStyleDiscoveryDirections(supabase, userId);

  if (input.action === 'combine') {
    const sourceIds = Array.from(
      new Set([input.directionId, ...(input.combineFromIds ?? [])]),
    );
    const sources = existingDirs.filter((d) => sourceIds.includes(d.id));
    if (sources.length < 2) {
      throw new Error('Select at least 2 style directions to combine elements.');
    }

    const combinedTitle =
      input.customTitle?.trim() ||
      `Custom Blend: ${sources.map((s) => s.title).slice(0, 2).join(' + ')}`;
    const combinedAesthetic = sources[0].aesthetic || sources[1].aesthetic;
    const combinedColours =
      input.modifiedColours && input.modifiedColours.length > 0
        ? input.modifiedColours
        : Array.from(new Set(sources.flatMap((s) => s.recommended_colours))).slice(0, 6);
    const combinedFit =
      input.modifiedFit?.trim() || sources[0].fit_suggestion || sources[1].fit_suggestion;
    const combinedCategories = Array.from(
      new Set(sources.flatMap((s) => s.starter_categories)),
    ).slice(0, 5);
    const combinedStarterPieces =
      input.customStarterPieces && input.customStarterPieces.length > 0
        ? input.customStarterPieces
        : Array.from(new Set(sources.flatMap((s) => s.starter_pieces))).slice(0, 6);
    const combinedOutfits = sources.flatMap((s) => s.example_outfits).slice(0, 3);
    const combinedConsiderations = Array.from(
      new Set(sources.flatMap((s) => s.practical_considerations ?? [])),
    ).slice(0, 4);
    const combinedImages = Array.from(
      new Set(sources.flatMap((s) => s.example_image_paths ?? [])),
    ).slice(0, 3);

    const feedbackNote =
      input.feedbackNote.trim() ||
      `Combined direction from: ${sources.map((s) => s.title).join(' & ')}`;

    const [savedRec] = await saveStyleRecommendations(supabase, userId, [
      {
        source: 'recommendation_engine',
        recommendation_type: 'aesthetic',
        title: combinedTitle,
        category: combinedCategories[0] ?? 'Other',
        occasion: 'Personalized Hybrid Style',
        aesthetic: combinedAesthetic,
        suggested_colours: combinedColours,
        reasoning: `Combined favourite pieces, colours, and comfort fit from ${sources.map((s) => s.title).join(' & ')}.`,
        pairing_notes: formatDirectionForRecommendationNotes({
          plain_english_summary: 'Your custom style blend combining the best elements of multiple suggestions.',
          jargon_explained: '',
          fit_suggestion: combinedFit,
          starter_categories: combinedCategories,
          starter_pieces: combinedStarterPieces,
          example_outfits: combinedOutfits,
          what_to_avoid: Array.from(new Set(sources.flatMap((s) => s.what_to_avoid))),
          practical_considerations: combinedConsiderations,
          example_image_paths: combinedImages,
        }),
        estimated_budget: sources[0].estimated_budget_note,
        limitations: combinedConsiderations.join(' · '),
        confidence_level: 'high',
        referenced_product_ids: [],
        referenced_owned_ids: [],
      },
    ]);

    if (savedRec) {
      await updateRecommendationFeedback(
        supabase,
        userId,
        savedRec.id,
        'saved',
        `Combined direction: ${feedbackNote}`,
      ).catch(() => null);
    }

    let createdCombined: StyleDirectionRecord = {
      id: savedRec?.id ?? crypto.randomUUID(),
      user_id: userId,
      batch_id: sources[0].batch_id,
      title: combinedTitle,
      aesthetic: combinedAesthetic,
      plain_english_summary:
        'Your custom blend combining chosen colours, comfort fits, and outfits across AI directions.',
      jargon_explained: '',
      why_it_fits_you: `Tailored directly from your confirmed picks across ${sources.map((s) => s.title).join(' and ')}.`,
      recommended_colours: combinedColours,
      fit_suggestion: combinedFit,
      starter_categories: combinedCategories,
      starter_pieces: combinedStarterPieces,
      example_outfits: combinedOutfits,
      what_to_avoid: Array.from(new Set(sources.flatMap((s) => s.what_to_avoid))),
      practical_considerations: combinedConsiderations,
      estimated_budget_note: sources[0].estimated_budget_note,
      example_image_paths: combinedImages,
      status: 'combined',
      user_feedback_note: feedbackNote,
      modified_colours: combinedColours,
      modified_fit: combinedFit,
      combined_from_ids: sourceIds,
      source_analysis_id: sources[0].source_analysis_id,
      recommendation_id: savedRec?.id ?? null,
      model_used: 'owner-combined',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { data: insCombined, error: combErr } = await supabase
      .from('style_discovery_directions')
      .insert({
        user_id: userId,
        batch_id: sources[0].batch_id,
        title: createdCombined.title,
        aesthetic: createdCombined.aesthetic,
        plain_english_summary: createdCombined.plain_english_summary,
        jargon_explained: '',
        why_it_fits_you: createdCombined.why_it_fits_you,
        recommended_colours: combinedColours,
        fit_suggestion: combinedFit,
        starter_categories: combinedCategories,
        starter_pieces: combinedStarterPieces,
        example_outfits: combinedOutfits,
        what_to_avoid: createdCombined.what_to_avoid,
        practical_considerations: combinedConsiderations,
        estimated_budget_note: createdCombined.estimated_budget_note,
        example_image_paths: combinedImages,
        status: 'combined',
        user_feedback_note: feedbackNote,
        modified_colours: combinedColours,
        modified_fit: combinedFit,
        combined_from_ids: sourceIds,
        source_analysis_id: createdCombined.source_analysis_id,
        recommendation_id: savedRec?.id ?? null,
        model_used: 'owner-combined',
      })
      .select('*')
      .maybeSingle();

    if (!combErr && insCombined) {
      createdCombined = insCombined as StyleDirectionRecord;
    } else if (combErr && !isMissingSchemaFeatureError(combErr.message)) {
      throw new Error(combErr.message);
    }

    const currentBundle = await getProfileBundle(supabase, userId);
    const profile = currentBundle.profile;
    const currentProv: PreferenceProvenanceMap = {
      aesthetics: { ...(profile?.preference_provenance?.aesthetics ?? {}) },
      colours: { ...(profile?.preference_provenance?.colours ?? {}) },
      fits: { ...(profile?.preference_provenance?.fits ?? {}) },
      occasions: { ...(profile?.preference_provenance?.occasions ?? {}) },
      categories: { ...(profile?.preference_provenance?.categories ?? {}) },
    };

    const nextAesthetics = Array.from(
      new Set([
        ...currentBundle.style_preferences.map((s) => s.aesthetic),
        ...sources.map((s) => s.aesthetic).filter(Boolean),
      ]),
    );
    for (const s of sources) {
      if (s.aesthetic) currentProv.aesthetics![s.aesthetic] = 'confirmed';
    }
    const nextColours = Array.from(
      new Set([...(profile?.preferred_colours ?? []), ...combinedColours]),
    );
    for (const c of combinedColours) currentProv.colours![c] = 'confirmed';
    const nextFits = combinedFit
      ? Array.from(new Set([...(profile?.fit_preferences ?? []), combinedFit]))
      : profile?.fit_preferences ?? [];
    if (combinedFit) currentProv.fits![combinedFit] = 'confirmed';
    const nextCategories = Array.from(
      new Set([...(profile?.favourite_categories ?? []), ...combinedCategories]),
    );
    for (const cat of combinedCategories) currentProv.categories![cat] = 'confirmed';

    const nextBundle = await updateProfileBundle(supabase, userId, ownerEmail, {
      name: profile?.name || 'Owner',
      height: profile?.height ?? '',
      weight: profile?.weight ?? null,
      chest: profile?.chest ?? null,
      waist: profile?.waist ?? null,
      shoulders: profile?.shoulders ?? null,
      inseam: profile?.inseam ?? null,
      collar: profile?.collar ?? null,
      preferred_sizes: profile?.preferred_sizes ?? {},
      skin_tone: profile?.skin_tone ?? '',
      preferred_colours: nextColours,
      shopping_budget_currency: profile?.shopping_budget_currency ?? '₹',
      shopping_budget_max_item: profile?.shopping_budget_max_item ?? null,
      shopping_budget_monthly: profile?.shopping_budget_monthly ?? null,
      preferred_brands: profile?.preferred_brands ?? [],
      fit_preferences: nextFits,
      favourite_categories: nextCategories,
      preferred_occasions: profile?.preferred_occasions ?? [],
      disliked_styles: profile?.disliked_styles ?? [],
      style_notes: profile?.style_notes ?? '',
      tryon_monthly_budget: profile?.tryon_monthly_budget,
      tryon_max_resolution: profile?.tryon_max_resolution,
      onboarding_answers: profile?.onboarding_answers ?? null,
      preference_provenance: currentProv,
      privacy_settings: profile?.privacy_settings ?? {
        share_photos_with_ai: false,
        share_wardrobe_with_ai: false,
        share_products_with_ai: true,
        share_photos_with_tryon: false,
      },
      aesthetics: nextAesthetics,
    });

    return { direction: createdCombined, bundle: nextBundle };
  }

  const target = existingDirs.find((d) => d.id === input.directionId);
  if (!target) {
    throw new Error('Style direction was not found.');
  }

  const nextStatus: StyleDirectionStatus =
    input.action === 'accept'
      ? 'accepted'
      : input.action === 'modify'
        ? 'modified'
        : 'rejected';

  const effectiveColours =
    input.action === 'modify' && input.modifiedColours && input.modifiedColours.length > 0
      ? input.modifiedColours
      : target.recommended_colours;

  const effectiveFit =
    input.action === 'modify' && input.modifiedFit?.trim()
      ? input.modifiedFit.trim()
      : target.fit_suggestion;

  const linkedRecId = target.recommendation_id ?? target.id;
  const feedbackStatus: RecommendationFeedbackStatus =
    input.action === 'reject'
      ? 'rejected'
      : input.action === 'modify'
        ? 'liked'
        : 'saved';

  if (linkedRecId) {
    await updateRecommendationFeedback(
      supabase,
      userId,
      linkedRecId,
      feedbackStatus,
      input.feedbackNote || (input.action === 'modify' ? `Customized colours/fit (${effectiveFit})` : ''),
    ).catch(() => null);
  }

  // Try updating style_discovery_directions if 0005 is present; fall back gracefully otherwise.
  let updatedDirection: StyleDirectionRecord = {
    ...target,
    status: nextStatus,
    user_feedback_note: input.feedbackNote,
    modified_colours:
      input.action === 'modify' ? effectiveColours : target.modified_colours,
    modified_fit: input.action === 'modify' ? effectiveFit : target.modified_fit,
    updated_at: new Date().toISOString(),
  };

  const { data: updatedRow, error: updErr } = await supabase
    .from('style_discovery_directions')
    .update({
      status: nextStatus,
      user_feedback_note: input.feedbackNote,
      modified_colours: input.action === 'modify' ? effectiveColours : target.modified_colours,
      modified_fit: input.action === 'modify' ? effectiveFit : target.modified_fit,
    })
    .eq('id', input.directionId)
    .eq('user_id', userId)
    .select('*')
    .maybeSingle();

  if (!updErr && updatedRow) {
    updatedDirection = updatedRow as StyleDirectionRecord;
  } else if (updErr && !isMissingSchemaFeatureError(updErr.message)) {
    throw new Error(updErr.message);
  }

  // Automatically populate confirmed profile preferences vs track rejections cleanly.
  const currentBundle = await getProfileBundle(supabase, userId);
  const profile = currentBundle.profile;
  const currentProv: PreferenceProvenanceMap = {
    aesthetics: { ...(profile?.preference_provenance?.aesthetics ?? {}) },
    colours: { ...(profile?.preference_provenance?.colours ?? {}) },
    fits: { ...(profile?.preference_provenance?.fits ?? {}) },
    occasions: { ...(profile?.preference_provenance?.occasions ?? {}) },
    categories: { ...(profile?.preference_provenance?.categories ?? {}) },
  };

  let nextAesthetics = currentBundle.style_preferences.map((s) => s.aesthetic);
  let nextColours = [...(profile?.preferred_colours ?? [])];
  let nextFits = [...(profile?.fit_preferences ?? [])];
  let nextCategories = [...(profile?.favourite_categories ?? [])];
  let nextDisliked = [...(profile?.disliked_styles ?? [])];

  if (input.action === 'accept' || input.action === 'modify') {
    if (target.aesthetic) {
      nextAesthetics = Array.from(new Set([...nextAesthetics, target.aesthetic]));
      currentProv.aesthetics![target.aesthetic] = 'confirmed';
    }
    for (const c of effectiveColours) {
      nextColours = Array.from(new Set([...nextColours, c]));
      currentProv.colours![c] = 'confirmed';
    }
    if (effectiveFit) {
      nextFits = Array.from(new Set([...nextFits, effectiveFit]));
      currentProv.fits![effectiveFit] = 'confirmed';
    }
    for (const cat of target.starter_categories) {
      nextCategories = Array.from(new Set([...nextCategories, cat]));
      currentProv.categories![cat] = 'confirmed';
    }
  } else if (input.action === 'reject') {
    if (input.addDislikeNoteToProfile !== false) {
      const dislikeLabel = input.feedbackNote.trim()
        ? `${target.title}: ${input.feedbackNote.trim()}`
        : `${target.title}${target.aesthetic ? ` (${target.aesthetic})` : ''}`;
      nextDisliked = Array.from(new Set([...nextDisliked, dislikeLabel]));
    }
    if (
      target.aesthetic &&
      currentProv.aesthetics?.[target.aesthetic] === 'ai_suggested'
    ) {
      delete currentProv.aesthetics[target.aesthetic];
      nextAesthetics = nextAesthetics.filter((a) => a !== target.aesthetic);
    }
  }

  const nextBundle = await updateProfileBundle(supabase, userId, ownerEmail, {
    name: profile?.name || 'Owner',
    height: profile?.height ?? '',
    weight: profile?.weight ?? null,
    chest: profile?.chest ?? null,
    waist: profile?.waist ?? null,
    shoulders: profile?.shoulders ?? null,
    inseam: profile?.inseam ?? null,
    collar: profile?.collar ?? null,
    preferred_sizes: profile?.preferred_sizes ?? {},
    skin_tone: profile?.skin_tone ?? '',
    preferred_colours: nextColours,
    shopping_budget_currency: profile?.shopping_budget_currency ?? '₹',
    shopping_budget_max_item: profile?.shopping_budget_max_item ?? null,
    shopping_budget_monthly: profile?.shopping_budget_monthly ?? null,
    preferred_brands: profile?.preferred_brands ?? [],
    fit_preferences: nextFits,
    favourite_categories: nextCategories,
    preferred_occasions: profile?.preferred_occasions ?? [],
    disliked_styles: nextDisliked,
    style_notes: profile?.style_notes ?? '',
    tryon_monthly_budget: profile?.tryon_monthly_budget,
    tryon_max_resolution: profile?.tryon_max_resolution,
    onboarding_answers: profile?.onboarding_answers ?? null,
    preference_provenance: currentProv,
    privacy_settings: profile?.privacy_settings ?? {
      share_photos_with_ai: false,
      share_wardrobe_with_ai: false,
      share_products_with_ai: true,
      share_photos_with_tryon: false,
    },
    aesthetics: nextAesthetics,
  });

  return { direction: updatedDirection, bundle: nextBundle };
}


// =============================================================================
// VISUAL DISCOVERY REACTIONS & LEARNING RESET CONTROLS
// =============================================================================

const VISUAL_REACTIONS_FEEDBACK_STATUS: Record<VisualReactionType, RecommendationFeedbackStatus> = {
  love: 'liked',
  dislike: 'rejected',
  similar: 'saved',
  unsure: 'none',
};

export async function listVisualDiscoveryReactions(
  supabase: SupabaseClient,
  userId: string,
  existingProfile?: ProfileRecord | null,
): Promise<VisualDiscoveryReaction[]> {
  const profileReactions = existingProfile?.onboarding_answers?.visual_reactions;
  if (Array.isArray(profileReactions) && profileReactions.length > 0) {
    return profileReactions;
  }

  const recs = await listStyleRecommendations(supabase, userId);
  const visualRecs = recs.filter((r) => r.limitations.startsWith('visual_card:'));
  return visualRecs.map((r) => {
    const rawMeta = r.limitations.replace(/^visual_card:/, '');
    const [cardId, imageUrl = ''] = rawMeta.split('|');
    let reaction: VisualReactionType = 'unsure';
    if (r.feedback_status === 'liked') reaction = 'love';
    else if (r.feedback_status === 'rejected' || r.feedback_status === 'disliked') {
      reaction = 'dislike';
    } else if (r.feedback_status === 'saved') {
      reaction = 'similar';
    }
    return {
      card_id: cardId.trim(),
      title: r.title,
      style_tag: r.aesthetic || r.category,
      reaction,
      colours: r.suggested_colours,
      fit_label: r.pairing_notes,
      occasions: r.occasion ? r.occasion.split(',').map((s) => s.trim()).filter(Boolean) : [],
      image_url: imageUrl || undefined,
      updated_at: r.updated_at,
    };
  });
}

export async function saveVisualDiscoveryReaction(
  supabase: SupabaseClient,
  userId: string,
  ownerEmail: string,
  reactionInput: VisualDiscoveryReaction,
): Promise<VisualDiscoveryReaction[]> {
  const bundle = await getProfileBundle(supabase, userId);
  const existingReactions = await listVisualDiscoveryReactions(
    supabase,
    userId,
    bundle.profile,
  );
  const nowIso = new Date().toISOString();
  const normalized: VisualDiscoveryReaction = {
    ...reactionInput,
    updated_at: nowIso,
  };
  const nextReactions = [
    normalized,
    ...existingReactions.filter((r) => r.card_id !== reactionInput.card_id),
  ].slice(0, 40);

  // Sync into style_recommendations so reactions immediately persist and feed promptContext
  const recs = await listStyleRecommendations(supabase, userId);
  const markerPrefix = `visual_card:${reactionInput.card_id}`;
  const existingRec = recs.find((r) => r.limitations.startsWith(markerPrefix));
  const nextStatus = VISUAL_REACTIONS_FEEDBACK_STATUS[reactionInput.reaction];
  const nextNote = `Visual outfit reaction: ${reactionInput.reaction}`;

  if (existingRec) {
    await updateRecommendationFeedback(
      supabase,
      userId,
      existingRec.id,
      nextStatus,
      nextNote,
    );
  } else {
    const [createdRec] = await saveStyleRecommendations(supabase, userId, [
      {
        source: 'recommendation_engine',
        recommendation_type: 'outfit',
        title: reactionInput.title,
        category: reactionInput.style_tag || 'Other',
        occasion: reactionInput.occasions.join(', '),
        aesthetic: reactionInput.style_tag,
        suggested_colours: reactionInput.colours,
        reasoning: `Visual discovery outfit reference (${reactionInput.style_tag}).`,
        pairing_notes: reactionInput.fit_label,
        estimated_budget: '',
        limitations: `${markerPrefix}|${reactionInput.image_url ?? ''}`,
        confidence_level: 'medium',
        referenced_product_ids: [],
        referenced_owned_ids: [],
      },
    ]);
    if (createdRec) {
      await updateRecommendationFeedback(
        supabase,
        userId,
        createdRec.id,
        nextStatus,
        nextNote,
      );
    }
  }

  // Persist structured onboarding_answers when 0005 columns exist (resilient upsert skips safely otherwise)
  const existingAnswers = bundle.profile?.onboarding_answers ?? {
    occasions: bundle.profile?.preferred_occasions ?? [],
    fit_feels: bundle.profile?.fit_preferences ?? [],
    liked_colours: bundle.profile?.preferred_colours ?? [],
    disliked_colours_or_styles: bundle.profile?.disliked_styles ?? [],
    impression_goals: [],
    budget_tier: '',
    daily_lifestyle_note: bundle.profile?.style_notes ?? '',
    skipped_questions: [],
  };

  await upsertProfileResilient(supabase, {
    id: userId,
    owner_email: bundle.profile?.owner_email ?? ownerEmail,
    name: bundle.profile?.name || 'Owner',
    onboarding_answers: {
      ...existingAnswers,
      visual_reactions: nextReactions,
    },
  });

  return nextReactions;
}

export async function resetLearnedPreferences(
  supabase: SupabaseClient,
  userId: string,
  ownerEmail: string,
  scope: 'ai_suggestions_only' | 'discovery_reactions_and_chat' | 'all_learned',
): Promise<ProfileBundle> {
  const bundle = await getProfileBundle(supabase, userId);
  const profile = bundle.profile;
  const prov = (profile?.preference_provenance ?? {}) as PreferenceProvenanceMap;

  if (scope === 'ai_suggestions_only' || scope === 'all_learned') {
    const keepConfirmed = (items: string[], map?: Record<string, 'confirmed' | 'ai_suggested'>) =>
      items.filter((item) => map?.[item] !== 'ai_suggested');

    const nextAesthetics = bundle.style_preferences
      .filter(
        (s) =>
          s.notes !== 'ai_suggested' &&
          prov.aesthetics?.[s.aesthetic] !== 'ai_suggested',
      )
      .map((s) => s.aesthetic);

    const nextProv: PreferenceProvenanceMap = {
      aesthetics: Object.fromEntries(
        nextAesthetics.map((a) => [a, 'confirmed' as const]),
      ),
      colours: Object.fromEntries(
        keepConfirmed(profile?.preferred_colours ?? [], prov.colours).map((c) => [
          c,
          'confirmed' as const,
        ]),
      ),
      fits: Object.fromEntries(
        keepConfirmed(profile?.fit_preferences ?? [], prov.fits).map((f) => [
          f,
          'confirmed' as const,
        ]),
      ),
      occasions: Object.fromEntries(
        keepConfirmed(profile?.preferred_occasions ?? [], prov.occasions).map((o) => [
          o,
          'confirmed' as const,
        ]),
      ),
      categories: Object.fromEntries(
        keepConfirmed(profile?.favourite_categories ?? [], prov.categories).map((cat) => [
          cat,
          'confirmed' as const,
        ]),
      ),
    };

    await updateProfileBundle(supabase, userId, ownerEmail, {
      name: profile?.name || 'Owner',
      height: profile?.height ?? '',
      weight: profile?.weight ?? null,
      chest: profile?.chest ?? null,
      waist: profile?.waist ?? null,
      shoulders: profile?.shoulders ?? null,
      inseam: profile?.inseam ?? null,
      collar: profile?.collar ?? null,
      preferred_sizes: profile?.preferred_sizes ?? {},
      skin_tone: profile?.skin_tone ?? '',
      preferred_colours: keepConfirmed(profile?.preferred_colours ?? [], prov.colours),
      shopping_budget_currency: profile?.shopping_budget_currency ?? '₹',
      shopping_budget_max_item: profile?.shopping_budget_max_item ?? null,
      shopping_budget_monthly: profile?.shopping_budget_monthly ?? null,
      preferred_brands: profile?.preferred_brands ?? [],
      fit_preferences: keepConfirmed(profile?.fit_preferences ?? [], prov.fits),
      favourite_categories: keepConfirmed(
        profile?.favourite_categories ?? [],
        prov.categories,
      ),
      preferred_occasions: keepConfirmed(profile?.preferred_occasions ?? [], prov.occasions),
      disliked_styles: profile?.disliked_styles ?? [],
      style_notes: profile?.style_notes ?? '',
      tryon_monthly_budget: profile?.tryon_monthly_budget,
      tryon_max_resolution: profile?.tryon_max_resolution,
      onboarding_answers:
        scope === 'all_learned'
          ? {
              occasions: [],
              fit_feels: [],
              liked_colours: [],
              disliked_colours_or_styles: [],
              impression_goals: [],
              budget_tier: '',
              daily_lifestyle_note: '',
              skipped_questions: [],
              visual_reactions: [],
              answered_topics: [],
              skipped_topics: [],
              discovery_session_id: null,
            }
          : profile?.onboarding_answers ?? null,
      preference_provenance: nextProv,
      privacy_settings: profile?.privacy_settings ?? {
        share_photos_with_ai: false,
        share_wardrobe_with_ai: false,
        share_products_with_ai: true,
        share_photos_with_tryon: false,
      },
      aesthetics: nextAesthetics,
    });
  }

  if (scope === 'discovery_reactions_and_chat' || scope === 'all_learned') {
    await supabase
      .from('style_discovery_directions')
      .delete()
      .eq('user_id', userId)
      .then(() => null, () => null);

    // Clear discovery chat messages (preserving regular /stylist threads unless 'all_learned')
    const allMsgs = await listStylistMessages(supabase, userId, undefined, { mode: 'discovery' });
    if (allMsgs.length > 0) {
      await supabase
        .from('stylist_messages')
        .delete()
        .in(
          'id',
          allMsgs.map((m) => m.id),
        );
    }

    // Clear visual reaction rows and discovery direction rows in style_recommendations
    const recs = await listStyleRecommendations(supabase, userId);
    const idsToDelete = recs
      .filter(
        (r) =>
          scope === 'all_learned' ||
          r.limitations.startsWith('visual_card:') ||
          r.recommendation_type === 'aesthetic',
      )
      .map((r) => r.id);

    if (idsToDelete.length > 0) {
      await supabase.from('style_recommendations').delete().in('id', idsToDelete);
    }

    if (scope === 'discovery_reactions_and_chat' && profile?.onboarding_answers) {
      await upsertProfileResilient(supabase, {
        id: userId,
        owner_email: profile.owner_email ?? ownerEmail,
        name: profile.name || 'Owner',
        onboarding_answers: {
          ...profile.onboarding_answers,
          visual_reactions: [],
          answered_topics: [],
          skipped_topics: [],
          discovery_session_id: null,
        },
      });
    }

    if (scope === 'all_learned') {
      await supabase.from('appearance_analyses').delete().eq('user_id', userId);
      await supabase.from('stylist_messages').delete().eq('user_id', userId);
    }
  }

  return getProfileBundle(supabase, userId);
}
