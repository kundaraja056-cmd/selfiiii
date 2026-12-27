import type {
  OwnedClothingRecord,
  ProductRecord,
  ProfileRecord,
  StyleCollectionRecord,
} from '@/lib/types';

const DB_NAME = 'my-digital-wardrobe-cache';
const DB_VERSION = 1;
const STORE_KV = 'kv_cache';

export type CacheKey =
  | 'profile_summary'
  | 'products_catalog'
  | 'owned_wardrobe'
  | 'collections_list';

interface CacheEnvelope<T> {
  key: string;
  userId: string;
  updatedAt: string;
  data: T;
}

function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openCacheDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbAvailable()) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB cache'));
  });
}

function scopedKey(userId: string, key: CacheKey): string {
  return `${userId}:${key}`;
}

/**
 * Strips private signed URLs before persisting lightweight metadata to IndexedDB
 * so sensitive temporary media credentials never sit in browser cache stores.
 */
export function sanitizeProductsForCache(items: ProductRecord[]): ProductRecord[] {
  return items.map((item) => ({
    ...item,
    display_image_url: item.external_image_url || undefined,
  }));
}

export function sanitizeOwnedForCache(items: OwnedClothingRecord[]): OwnedClothingRecord[] {
  return items.map((item) => ({
    ...item,
    display_image_url: undefined,
  }));
}

export async function writeWardrobeCache<T>(
  userId: string,
  key: CacheKey,
  data: T,
): Promise<void> {
  if (!userId || !isIndexedDbAvailable()) return;
  try {
    const db = await openCacheDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readwrite');
      const store = tx.objectStore(STORE_KV);
      const record: CacheEnvelope<T> = {
        key: scopedKey(userId, key),
        userId,
        updatedAt: new Date().toISOString(),
        data,
      };
      store.put(record);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('IndexedDB write failed'));
      };
    });
  } catch {
    // Cache writes are best-effort and must never break primary Supabase operations.
  }
}

export async function readWardrobeCache<T>(
  userId: string,
  key: CacheKey,
): Promise<{ data: T; updatedAt: string } | null> {
  if (!userId || !isIndexedDbAvailable()) return null;
  try {
    const db = await openCacheDb();
    return await new Promise<{ data: T; updatedAt: string } | null>((resolve) => {
      const tx = db.transaction(STORE_KV, 'readonly');
      const store = tx.objectStore(STORE_KV);
      const req = store.get(scopedKey(userId, key));
      req.onsuccess = () => {
        db.close();
        const envelope = req.result as CacheEnvelope<T> | undefined;
        if (!envelope || envelope.userId !== userId) {
          resolve(null);
          return;
        }
        resolve({ data: envelope.data, updatedAt: envelope.updatedAt });
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    });
  } catch {
    return null;
  }
}

export async function clearWardrobeCache(): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  try {
    const db = await openCacheDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Best-effort clear.
  }
}

export interface CachedShellSummary {
  profile: ProfileRecord | null;
  products: ProductRecord[];
  owned: OwnedClothingRecord[];
  collections: StyleCollectionRecord[];
}
