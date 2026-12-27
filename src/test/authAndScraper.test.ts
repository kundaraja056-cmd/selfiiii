import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getMissingEnvReport,
  getSupabasePublicConfig,
  isAuthorizedOwnerEmail,
  isSupabaseConfigured,
} from '@/lib/supabase/config';
import {
  assertSafePublicUrl,
  extractMetadataFromHtml,
  scrapeProductUrl,
} from '@/server/services/productScraper';

describe('Single-Owner Auth Gate, Scraper & Supabase SQL Security', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  it('allows only the exact configured OWNER_EMAIL (case-insensitive)', () => {
    process.env.OWNER_EMAIL = 'owner@atelier.com';
    expect(isAuthorizedOwnerEmail('owner@atelier.com')).toBe(true);
    expect(isAuthorizedOwnerEmail('OWNER@Atelier.com')).toBe(true);
    expect(isAuthorizedOwnerEmail('stranger@gmail.com')).toBe(false);
    expect(isAuthorizedOwnerEmail(undefined)).toBe(false);

    delete process.env.OWNER_EMAIL;
    expect(isAuthorizedOwnerEmail('owner@atelier.com')).toBe(false);
  });

  it('accepts either NEXT_PUBLIC_SUPABASE_ANON_KEY or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.OWNER_EMAIL = 'owner@atelier.com';

    expect(isSupabaseConfigured()).toBe(false);
    expect(getMissingEnvReport()).toEqual([
      'NEXT_PUBLIC_SUPABASE_ANON_KEY (or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)',
    ]);

    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test_key_123';
    expect(isSupabaseConfigured()).toBe(true);
    expect(getSupabasePublicConfig()).toEqual({
      url: 'https://example.supabase.co',
      anonKey: 'sb_publishable_test_key_123',
    });
    expect(getMissingEnvReport()).toEqual([]);
  });

  it('blocks SSRF targets on localhost, private IPs, and non-HTTP protocols', async () => {
    await expect(assertSafePublicUrl('http://localhost:5432/admin')).rejects.toThrow();
    await expect(assertSafePublicUrl('http://127.0.0.1/secret')).rejects.toThrow();
    await expect(assertSafePublicUrl('http://169.254.169.254/latest/meta-data')).rejects.toThrow();
    await expect(assertSafePublicUrl('ftp://example.com/file')).rejects.toThrow();
  });

  it('extracts OpenGraph and JSON-LD product metadata cleanly from accessible HTML', () => {
    const html = `
      <!doctype html>
      <html>
        <head>
          <title>Fallback Title</title>
          <meta property="og:title" content="Relaxed Espresso Wool Overcoat" />
          <meta property="og:image" content="https://cdn.example.com/overcoat.jpg" />
          <meta property="product:brand" content="COS" />
          <meta property="product:price:amount" content="18500" />
          <meta property="product:price:currency" content="INR" />
          <script type="application/ld+json">
            {
              "@context": "https://schema.org",
              "@type": "Product",
              "name": "Relaxed Espresso Wool Overcoat",
              "color": "Espresso Brown",
              "description": "Double-faced brushed wool overcoat."
            }
          </script>
        </head>
        <body><h1>Relaxed Espresso Wool Overcoat</h1></body>
      </html>
    `;

    const extracted = extractMetadataFromHtml(
      html,
      new URL('https://www.cos.com/en/men/overcoat.html'),
    );

    expect(extracted.name).toBe('Relaxed Espresso Wool Overcoat');
    expect(extracted.brand).toBe('COS');
    expect(extracted.category).toBe('Jackets');
    expect(extracted.colour).toBe('Espresso Brown');
    expect(extracted.price).toBe(18500);
    expect(extracted.currency).toBe('INR');
    expect(extracted.platform).toBe('COS');
    expect(extracted.external_image_url).toBe('https://cdn.example.com/overcoat.jpg');
  });

  it('handles blocked e-commerce responses (403) honestly without fabricating metadata', async () => {
    vi.spyOn(dns, 'lookup').mockResolvedValue([{ address: '93.184.216.34', family: 4 }] as never);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('Forbidden', { status: 403 }),
    );

    const res = await scrapeProductUrl('https://www.zara.com/in/en/shirt-p123.html');
    expect(res.ok).toBe(false);
    expect(res.blocked).toBe(true);
    expect(res.statusCode).toBe(403);
    expect(res.product).toBeNull();
    expect(res.reason).toContain('manually');
  });

  it('verifies PostgreSQL migration enables RLS on all 7 tables and configures private storage', () => {
    const sqlPath = path.resolve(
      process.cwd(),
      'supabase/migrations/0001_phase1_foundation.sql',
    );
    const sql = fs.readFileSync(sqlPath, 'utf8');

    const expectedTables = [
      'profiles',
      'profile_photos',
      'style_preferences',
      'products',
      'owned_clothing',
      'style_collections',
      'collection_items',
    ];
    for (const table of expectedTables) {
      expect(sql).toContain(`alter table public.${table} enable row level security;`);
    }
    expect(sql).toContain("'wardrobe-private'");
    expect(sql).toContain('set public = false');
    expect(sql).toContain('storage.objects');
  });

  it('verifies service worker strictly excludes private storage, signed URLs, and API routes from cache', () => {
    const swPath = path.resolve(process.cwd(), 'public/sw.js');
    const sw = fs.readFileSync(swPath, 'utf8');
    expect(sw).toContain("url.origin !== self.location.origin");
    expect(sw).toContain("url.pathname.startsWith('/api/')");
    expect(sw).toContain("url.pathname.startsWith('/auth/')");
    expect(sw).toContain("url.pathname.includes('token=')");
  });
});
