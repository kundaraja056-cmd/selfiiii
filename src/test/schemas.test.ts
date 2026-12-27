import { describe, expect, it } from 'vitest';
import {
  collectionItemMutationSchema,
  createCollectionSchema,
  createOwnedClothingSchema,
  createProductSchema,
  magicLinkSchema,
  profileUpdateSchema,
  scrapeUrlSchema,
} from '@/lib/schemas';

describe('Zod Validation Schemas (Phase 1)', () => {
  it('validates owner magic link email format', () => {
    expect(magicLinkSchema.safeParse({ email: 'owner@example.com' }).success).toBe(true);
    expect(magicLinkSchema.safeParse({ email: 'not-an-email' }).success).toBe(false);
  });

  it('requires non-empty name on profile update and allows optional measurements', () => {
    const valid = profileUpdateSchema.safeParse({
      name: 'Arjun',
      height: '180 cm',
      preferred_colours: ['Olive', 'Ivory'],
      aesthetics: ['Old Money', 'Minimalist'],
    });
    expect(valid.success).toBe(true);

    const invalid = profileUpdateSchema.safeParse({ name: '   ' });
    expect(invalid.success).toBe(false);
  });

  it('requires either an uploaded storage image_path or an external_image_url when saving a product', () => {
    const missingImage = createProductSchema.safeParse({
      name: 'Heavyweight Linen Shirt',
      category: 'Shirts',
    });
    expect(missingImage.success).toBe(false);

    const withExternal = createProductSchema.safeParse({
      name: 'Heavyweight Linen Shirt',
      category: 'Shirts',
      external_image_url: 'https://example.com/shirt.jpg',
      source_type: 'url',
    });
    expect(withExternal.success).toBe(true);

    const withUploadedPath = createProductSchema.safeParse({
      name: 'Tailored Pleated Trousers',
      category: 'Trousers',
      image_path: 'user-123/products/abc.jpg',
      source_type: 'screenshot',
    });
    expect(withUploadedPath.success).toBe(true);
  });

  it('requires image_path and valid laundry status on owned wardrobe clothing', () => {
    const missingImg = createOwnedClothingSchema.safeParse({
      name: 'Navy Wool Sweater',
      category: 'Hoodies',
    });
    expect(missingImg.success).toBe(false);

    const validOwned = createOwnedClothingSchema.safeParse({
      name: 'Navy Wool Sweater',
      category: 'Hoodies',
      image_path: 'user-123/wardrobe/sweater.jpg',
      laundry_status: 'Clean',
    });
    expect(validOwned.success).toBe(true);

    const invalidLaundry = createOwnedClothingSchema.safeParse({
      name: 'Navy Wool Sweater',
      category: 'Hoodies',
      image_path: 'user-123/wardrobe/sweater.jpg',
      laundry_status: 'DryCleanInvalid',
    });
    expect(invalidLaundry.success).toBe(false);
  });

  it('enforces exclusive XOR target (product_id vs owned_clothing_id) on collection_items', () => {
    const colId = '11111111-1111-4111-8111-111111111111';
    const itemA = '22222222-2222-4222-8222-222222222222';
    const itemB = '33333333-3333-4333-8333-333333333333';

    expect(
      collectionItemMutationSchema.safeParse({ collection_id: colId, product_id: itemA }).success,
    ).toBe(true);
    expect(
      collectionItemMutationSchema.safeParse({
        collection_id: colId,
        owned_clothing_id: itemB,
      }).success,
    ).toBe(true);
    expect(
      collectionItemMutationSchema.safeParse({
        collection_id: colId,
        product_id: itemA,
        owned_clothing_id: itemB,
      }).success,
    ).toBe(false);
    expect(collectionItemMutationSchema.safeParse({ collection_id: colId }).success).toBe(false);
  });

  it('validates collection names and scrape URLs', () => {
    expect(createCollectionSchema.safeParse({ name: '' }).success).toBe(false);
    expect(createCollectionSchema.safeParse({ name: 'Autumn Linen' }).success).toBe(true);
    expect(scrapeUrlSchema.safeParse({ url: 'ftp://invalid' }).success).toBe(true); // asserted at runtime by assertSafePublicUrl
    expect(scrapeUrlSchema.safeParse({ url: 'not a url' }).success).toBe(false);
  });
});
