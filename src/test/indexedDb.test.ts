import { describe, expect, it } from 'vitest';
import {
  clearWardrobeCache,
  readWardrobeCache,
  sanitizeOwnedForCache,
  sanitizeProductsForCache,
  writeWardrobeCache,
} from '@/lib/cache/indexedDb';
import type { OwnedClothingRecord, ProductRecord } from '@/lib/types';

describe('IndexedDB Non-Sensitive Cache Layer', () => {
  it('writes and reads user-scoped metadata and wipes cleanly on clearWardrobeCache()', async () => {
    const userId = 'owner-uuid-1';
    const sampleProducts: ProductRecord[] = [
      {
        id: 'p1',
        user_id: userId,
        name: 'Beige Knit Polo',
        image_path: `${userId}/products/polo.jpg`,
        external_image_url: '',
        display_image_url: 'https://supabase.example.co/storage/v1/object/sign/secret-token-123',
        product_url: '',
        brand: 'COS',
        category: 'T-shirts',
        colour: 'Beige',
        price: 4500,
        currency: '₹',
        size: 'M',
        description: '',
        platform: 'COS',
        source_type: 'photo',
        is_favourite: true,
        is_inspiration: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ];

    const sanitized = sanitizeProductsForCache(sampleProducts);
    expect(sanitized[0].display_image_url).toBeUndefined();

    await writeWardrobeCache(userId, 'products_catalog', sanitized);
    const hit = await readWardrobeCache<ProductRecord[]>(userId, 'products_catalog');
    expect(hit).not.toBeNull();
    expect(hit?.data).toHaveLength(1);
    expect(hit?.data[0].name).toBe('Beige Knit Polo');

    // Different user isolation check
    const otherUserHit = await readWardrobeCache<ProductRecord[]>('other-user', 'products_catalog');
    expect(otherUserHit).toBeNull();

    await clearWardrobeCache();
    const afterClear = await readWardrobeCache<ProductRecord[]>(userId, 'products_catalog');
    expect(afterClear).toBeNull();
  });

  it('strips signed display_image_url from owned wardrobe items before local caching', () => {
    const owned: OwnedClothingRecord[] = [
      {
        id: 'o1',
        user_id: 'owner-uuid-1',
        name: 'Indigo Selvedge Jeans',
        image_path: 'owner-uuid-1/wardrobe/jeans.jpg',
        display_image_url: 'https://supabase.example.co/storage/sign/private-url',
        category: 'Jeans',
        colour: 'Indigo',
        brand: 'Naked & Famous',
        size: '32',
        laundry_status: 'Clean',
        last_worn: null,
        wear_count: 0,
        notes: '',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ];

    const sanitized = sanitizeOwnedForCache(owned);
    expect(sanitized[0].display_image_url).toBeUndefined();
    expect(sanitized[0].name).toBe('Indigo Selvedge Jeans');
  });
});
