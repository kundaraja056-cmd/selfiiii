// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTryOnJobSchema, updateTryOnJobSchema } from '@/lib/schemas';
import { STORAGE_BUCKET } from '@/lib/supabase/config';
import {
  buildTryOnFingerprint,
  fetchAndPrepareExternalImage,
  MAX_TRYON_IMAGE_BYTES,
  validateAndPrepareImageBuffer,
} from '@/server/tryon/imagePrep';
import {
  getDefaultConfiguredProviderId,
  getTryOnAdapter,
  isAnyTryOnProviderConfigured,
  listProviderCatalogStatus,
} from '@/server/tryon/providerRegistry';
import { createFalTryOnAdapter } from '@/server/tryon/adapters/falAdapter';
import { createFashnDirectAdapter } from '@/server/tryon/adapters/fashnAdapter';
import { createReplicateIdmVtonAdapter } from '@/server/tryon/adapters/replicateAdapter';
import {
  cancelTryOnJob,
  startTryOnGeneration,
  syncTryOnJobProgress,
} from '@/server/tryon/tryonService';
import { TryOnServiceError } from '@/server/tryon/types';

function makeValidPngBuffer(width = 512, height = 768): Buffer {
  const buf = Buffer.alloc(64);
  // PNG signature
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

describe('Phase 3: Virtual Try-On Validation, Providers, Cost Controls & Privacy', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...origEnv };
    delete process.env.FAL_KEY;
    delete process.env.FASHN_API_KEY;
    delete process.env.REPLICATE_API_TOKEN;
    delete process.env.TRYON_PROVIDER;
  });

  afterEach(() => {
    process.env = origEnv;
    vi.restoreAllMocks();
  });

  it('validates image magic bytes, size limits, and minimum resolution', () => {
    expect(() => validateAndPrepareImageBuffer(Buffer.alloc(0), 'person photograph')).toThrow(
      /empty/i,
    );

    const fakeBytes = Buffer.from('not-actually-an-image-payload-even-long-enough-to-read');
    expect(() => validateAndPrepareImageBuffer(fakeBytes, 'garment photograph')).toThrow(
      /Unsupported garment photograph format/i,
    );

    const tooSmall = makeValidPngBuffer(128, 128);
    expect(() => validateAndPrepareImageBuffer(tooSmall, 'person photograph')).toThrow(
      /too small/i,
    );

    const oversized = Buffer.alloc(MAX_TRYON_IMAGE_BYTES + 10);
    expect(() => validateAndPrepareImageBuffer(oversized, 'garment photograph')).toThrow(
      /exceeds the 8 MB limit/i,
    );

    const valid = validateAndPrepareImageBuffer(makeValidPngBuffer(640, 960), 'person photograph');
    expect(valid.mimeType).toBe('image/png');
    expect(valid.width).toBe(640);
    expect(valid.height).toBe(960);
    expect(valid.dataUri.startsWith('data:image/png;base64,')).toBe(true);
  });

  it('blocks private/localhost external garment URLs and generates deterministic fingerprints', async () => {
    await expect(
      fetchAndPrepareExternalImage('http://127.0.0.1/shirt.png', 'garment photograph'),
    ).rejects.toMatchObject({ statusCode: 400 });

    const fpA = buildTryOnFingerprint({
      userId: 'u1',
      personSha256: 'abc',
      garmentSha256: 'def',
      garmentCategory: 'upper_body',
      garmentPhotoType: 'flat_lay',
      providerId: 'fal_vton',
      maxResolution: 1024,
    });
    const fpB = buildTryOnFingerprint({
      userId: 'u1',
      personSha256: 'abc',
      garmentSha256: 'def',
      garmentCategory: 'lower_body',
      garmentPhotoType: 'flat_lay',
      providerId: 'fal_vton',
      maxResolution: 1024,
    });
    expect(fpA).not.toBe(fpB);
  });

  it('reports unconfigured status honestly when no provider keys exist and flags NC license on Replicate IDM-VTON', () => {
    expect(isAnyTryOnProviderConfigured()).toBe(false);
    expect(getDefaultConfiguredProviderId()).toBeNull();
    expect(() => getTryOnAdapter('fal_vton')).toThrow(TryOnServiceError);

    const catalog = listProviderCatalogStatus();
    expect(catalog.every((c) => !c.configured)).toBe(true);
    const falVton = catalog.find((c) => c.id === 'fal_vton');
    const replicate = catalog.find((c) => c.id === 'replicate_idm_vton');
    expect(falVton?.commercialLicense).toBe(true);
    expect(falVton?.recommended).toBe(true);
    expect(replicate?.nonCommercialOnly).toBe(true);

    process.env.FAL_KEY = 'fal-test-key-12345';
    process.env.TRYON_PROVIDER = 'fal_fashn';
    expect(isAnyTryOnProviderConfigured()).toBe(true);
    expect(getDefaultConfiguredProviderId()).toBe('fal_fashn');
  });

  it('executes fal.ai async submit, status poll, result fetch, cancel, and error handling via mocked fetch', async () => {
    const adapter = createFalTryOnAdapter('fal_vton', 'fal-test-key-12345');
    const person = validateAndPrepareImageBuffer(makeValidPngBuffer(512, 768), 'person photograph');
    const garment = validateAndPrepareImageBuffer(makeValidPngBuffer(512, 512), 'garment photograph');

    const seenHeaders: Record<string, string>[] = [];
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      seenHeaders.push((init?.headers ?? {}) as Record<string, string>);
      if (url.endsWith('/virtual-try-on')) {
        return new Response(
          JSON.stringify({
            request_id: 'req-fal-1',
            status_url: 'https://queue.fal.run/fal-ai/image-apps-v2/virtual-try-on/requests/req-fal-1/status',
            response_url: 'https://queue.fal.run/fal-ai/image-apps-v2/virtual-try-on/requests/req-fal-1',
            cancel_url: 'https://queue.fal.run/fal-ai/image-apps-v2/virtual-try-on/requests/req-fal-1/cancel',
          }),
          { status: 200 },
        );
      }
      if (url.endsWith('/status')) {
        return new Response(JSON.stringify({ status: 'COMPLETED' }), { status: 200 });
      }
      if (url.endsWith('/cancel')) {
        return new Response(JSON.stringify({ status: 'CANCELLATION_REQUESTED' }), { status: 200 });
      }
      return new Response(
        JSON.stringify({ images: [{ url: 'https://cdn.fal.media/output.png' }] }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;

    const sub = await adapter.submitJob(
      {
        personImage: person,
        garmentImage: garment,
        garmentName: 'Ecru Overshirt',
        garmentCategory: 'upper_body',
        garmentPhotoType: 'flat_lay',
        maxResolution: 1024,
      },
      mockFetch,
    );
    expect(sub.providerJobId).toBe('req-fal-1');
    expect(seenHeaders[0]['X-Fal-Store-IO']).toBe('0');

    const poll = await adapter.pollJob(
      {
        providerJobId: sub.providerJobId,
        statusUrl: sub.statusUrl,
        responseUrl: sub.responseUrl,
      },
      mockFetch,
    );
    expect(poll.status).toBe('completed');
    expect(poll.outputUrl).toBe('https://cdn.fal.media/output.png');

    const cancel = await adapter.cancelJob(
      { providerJobId: sub.providerJobId, cancelUrl: sub.cancelUrl },
      mockFetch,
    );
    expect(cancel.cancelled).toBe(true);

    const quotaFetch = vi.fn(async () => new Response('Insufficient balance', { status: 402 })) as unknown as typeof fetch;
    await expect(
      adapter.submitJob(
        {
          personImage: person,
          garmentImage: garment,
          garmentName: 'Test',
          garmentCategory: 'auto',
          garmentPhotoType: 'auto',
          maxResolution: 1024,
        },
        quotaFetch,
      ),
    ).rejects.toMatchObject({ statusCode: 402 });
  });

  it('supports FASHN direct base64 output and Replicate IDM-VTON async lifecycle', async () => {
    const person = validateAndPrepareImageBuffer(makeValidPngBuffer(512, 768), 'person photograph');
    const garment = validateAndPrepareImageBuffer(makeValidPngBuffer(512, 512), 'garment photograph');

    const fashn = createFashnDirectAdapter('fashn-test-key');
    const fashnFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/v1/run')) {
        return new Response(JSON.stringify({ id: 'fashn-job-1' }), { status: 200 });
      }
      if (url.includes('/v1/status/')) {
        return new Response(
          JSON.stringify({
            status: 'completed',
            credits_used: 1,
            output: [`data:image/png;base64,${makeValidPngBuffer(512, 768).toString('base64')}`],
          }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 200 });
    }) as unknown as typeof fetch;

    const fSub = await fashn.submitJob(
      {
        personImage: person,
        garmentImage: garment,
        garmentName: 'Navy Polo',
        garmentCategory: 'upper_body',
        garmentPhotoType: 'flat_lay',
        maxResolution: 1024,
      },
      fashnFetch,
    );
    const fPoll = await fashn.pollJob({ providerJobId: fSub.providerJobId }, fashnFetch);
    expect(fPoll.status).toBe('completed');
    expect(fPoll.outputBase64?.mimeType).toBe('image/png');
    expect(fPoll.actualCostUsd).toBe(0.075);

    const rep = createReplicateIdmVtonAdapter('rep-token', 'ver-123');
    const repFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/predictions')) {
        return new Response(JSON.stringify({ id: 'rep-pred-1' }), { status: 201 });
      }
      if (url.endsWith('/cancel')) {
        return new Response(JSON.stringify({ status: 'canceled' }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          status: 'succeeded',
          output: 'https://replicate.delivery/out.png',
          metrics: { predict_time: 12 },
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;

    const rSub = await rep.submitJob(
      {
        personImage: person,
        garmentImage: garment,
        garmentName: 'Charcoal Trousers',
        garmentCategory: 'lower_body',
        garmentPhotoType: 'flat_lay',
        maxResolution: 1024,
      },
      repFetch,
    );
    expect(rSub.providerJobId).toBe('rep-pred-1');
    const rPoll = await rep.pollJob({ providerJobId: rSub.providerJobId }, repFetch);
    expect(rPoll.status).toBe('completed');
    const rCancel = await rep.cancelJob({ providerJobId: rSub.providerJobId }, repFetch);
    expect(rCancel.cancelled).toBe(true);
  });

  it('enforces privacy consent, monthly budget caps, duplicate prevention, async storage, and cancellation in TryOnService', async () => {
    process.env.FASHN_API_KEY = 'fashn-test-key-12345';
    process.env.TRYON_PROVIDER = 'fashn_direct';

    const userId = '00000000-0000-4000-8000-000000000001';
    const photoId = '11111111-1111-4111-8111-111111111111';
    const productId = '22222222-2222-4222-8222-222222222222';
    const pngBuf = makeValidPngBuffer(600, 900);

    const state = {
      shareTryOn: false,
      monthlyBudget: 0.2,
      jobs: [] as Array<Record<string, unknown>>,
      uploadedPaths: [] as string[],
    };

    const makeMockSupabase = () => {
      const storageApi = {
        from: (bucket: string) => {
          expect(bucket).toBe(STORAGE_BUCKET);
          return {
            download: async () => ({
              data: new Blob([new Uint8Array(pngBuf)], { type: 'image/png' }),
              error: null,
            }),
            upload: async (pathKey: string) => {
              state.uploadedPaths.push(pathKey);
              return { error: null };
            },
            createSignedUrls: async (paths: string[]) => ({
              data: paths.map((p) => ({ path: p, signedUrl: `https://signed.local/${p}` })),
              error: null,
            }),
            createSignedUrl: async (p: string) => ({
              data: { signedUrl: `https://signed.local/${p}` },
              error: null,
            }),
          };
        },
      };

      const from = (table: string) => {
        const filters: Record<string, unknown> = {};
        const builder: Record<string, unknown> = {
          select: () => builder,
          eq: (col: string, val: unknown) => {
            filters[col] = val;
            return builder;
          },
          in: () => builder,
          gte: () => builder,
          order: () => builder,
          limit: () => builder,
          insert: (payload: Record<string, unknown>) => {
            if (table === 'tryon_jobs') {
              const row = {
                ...payload,
                id: `33333333-3333-4333-8333-33333333333${state.jobs.length + 1}`,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              };
              state.jobs.unshift(row);
              return {
                select: () => ({ single: async () => ({ data: row, error: null }) }),
              };
            }
            return builder;
          },
          update: (patch: Record<string, unknown>) => ({
            eq: (_c: string, idVal: string) => ({
              eq: () => ({
                select: () => ({
                  single: async () => {
                    const idx = state.jobs.findIndex((j) => j.id === idVal);
                    state.jobs[idx] = { ...state.jobs[idx], ...patch };
                    return { data: state.jobs[idx], error: null };
                  },
                }),
              }),
            }),
          }),
          maybeSingle: async () => {
            if (table === 'profiles') {
              return {
                data: {
                  id: userId,
                  owner_email: 'owner@atelier.com',
                  name: 'Aarav',
                  tryon_monthly_budget: state.monthlyBudget,
                  tryon_max_resolution: '1024',
                  privacy_settings: {
                    share_photos_with_ai: true,
                    share_wardrobe_with_ai: true,
                    share_products_with_ai: true,
                    share_photos_with_tryon: state.shareTryOn,
                  },
                },
                error: null,
              };
            }
            if (table === 'products') {
              return {
                data: {
                  id: productId,
                  user_id: userId,
                  name: 'Olive Overshirt',
                  image_path: `${userId}/products/overshirt.png`,
                  external_image_url: '',
                },
                error: null,
              };
            }
            if (table === 'tryon_jobs') {
              if (filters.id) {
                return {
                  data: state.jobs.find((j) => j.id === filters.id) ?? null,
                  error: null,
                };
              }
              if (filters.request_fingerprint) {
                return {
                  data:
                    state.jobs.find(
                      (j) =>
                        j.request_fingerprint === filters.request_fingerprint &&
                        ['queued', 'processing', 'completed'].includes(String(j.status)),
                    ) ?? null,
                  error: null,
                };
              }
            }
            return { data: null, error: null };
          },
          then: (resolve: (val: { data: unknown[]; error: null }) => void) => {
            if (table === 'profile_photos') {
              resolve({
                data: [
                  {
                    id: photoId,
                    user_id: userId,
                    photo_type: 'full_body',
                    storage_path: `${userId}/profile/full.png`,
                    caption: 'Full body',
                    created_at: new Date().toISOString(),
                  },
                ],
                error: null,
              });
              return;
            }
            if (table === 'tryon_jobs') {
              resolve({ data: state.jobs, error: null });
              return;
            }
            resolve({ data: [], error: null });
          },
        };
        return builder;
      };

      return { storage: storageApi, from } as unknown as Parameters<typeof startTryOnGeneration>[0];
    };

    const supabase = makeMockSupabase();
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/v1/run')) {
        return new Response(JSON.stringify({ id: 'remote-job-1' }), { status: 200 });
      }
      if (url.includes('/v1/status/')) {
        return new Response(
          JSON.stringify({
            status: 'completed',
            credits_used: 1,
            output: [`data:image/png;base64,${pngBuf.toString('base64')}`],
          }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 200 });
    }) as unknown as typeof fetch;

    // 1. Blocked when share_photos_with_tryon is false
    await expect(
      startTryOnGeneration(
        supabase,
        userId,
        {
          profilePhotoId: photoId,
          garmentSource: 'discover_product',
          productId,
          garmentName: 'Olive Overshirt',
          garmentCategory: 'upper_body',
          garmentPhotoType: 'flat_lay',
          maxResolution: 1024,
          confirmed: true,
          disclaimerAcknowledged: true,
          allowDuplicate: false,
        },
        mockFetch,
      ),
    ).rejects.toMatchObject({ statusCode: 403, code: 'PRIVACY_CONSENT_REQUIRED' });

    // 2. Enable consent -> succeeds and returns queued job
    state.shareTryOn = true;
    const job = await startTryOnGeneration(
      supabase,
      userId,
      {
        profilePhotoId: photoId,
        garmentSource: 'discover_product',
        productId,
        garmentName: 'Olive Overshirt',
        garmentCategory: 'upper_body',
        garmentPhotoType: 'flat_lay',
        maxResolution: 1024,
        confirmed: true,
        disclaimerAcknowledged: true,
        allowDuplicate: false,
      },
      mockFetch,
    );
    expect(job.status).toBe('queued');

    // 3. Duplicate prevention blocks identical re-run when allowDuplicate is false
    await expect(
      startTryOnGeneration(
        supabase,
        userId,
        {
          profilePhotoId: photoId,
          garmentSource: 'discover_product',
          productId,
          garmentName: 'Olive Overshirt',
          garmentCategory: 'upper_body',
          garmentPhotoType: 'flat_lay',
          maxResolution: 1024,
          confirmed: true,
          disclaimerAcknowledged: true,
          allowDuplicate: false,
        },
        mockFetch,
      ),
    ).rejects.toMatchObject({ statusCode: 409, code: 'DUPLICATE_REQUEST' });

    // 4. Budget cap blocks next job when spend ($0.075) + next ($0.075) > $0.10
    state.monthlyBudget = 0.1;
    await expect(
      startTryOnGeneration(
        supabase,
        userId,
        {
          profilePhotoId: photoId,
          garmentSource: 'discover_product',
          productId,
          garmentName: 'Olive Overshirt',
          garmentCategory: 'upper_body',
          garmentPhotoType: 'flat_lay',
          maxResolution: 1024,
          confirmed: true,
          disclaimerAcknowledged: true,
          allowDuplicate: true,
        },
        mockFetch,
      ),
    ).rejects.toMatchObject({ statusCode: 402, code: 'MONTHLY_BUDGET_EXCEEDED' });

    // 5. Async poll stores output privately in Supabase Storage
    const synced = await syncTryOnJobProgress(supabase, userId, job.id, mockFetch);
    expect(synced.status).toBe('completed');
    expect(synced.result_image_path).toContain(`${userId}/tryon/`);
    expect(synced.result_signed_url).toContain('https://signed.local/');

    // 6. Cancel already-completed job returns clean status without breaking
    const cancelRes = await cancelTryOnJob(supabase, userId, job.id, mockFetch);
    expect(cancelRes.job.status).toBe('completed');
  });

  it('validates Phase 3 Zod schemas and SQL RLS migration', () => {
    expect(
      createTryOnJobSchema.safeParse({
        profilePhotoId: '11111111-1111-4111-8111-111111111111',
        garmentSource: 'discover_product',
        productId: '22222222-2222-4222-8222-222222222222',
        confirmed: false,
        disclaimerAcknowledged: true,
      }).success,
    ).toBe(false);

    expect(
      createTryOnJobSchema.safeParse({
        profilePhotoId: '11111111-1111-4111-8111-111111111111',
        garmentSource: 'screenshot',
        garmentImagePath: 'u1/tryon/shot.png',
        garmentCategory: 'upper_body',
        confirmed: true,
        disclaimerAcknowledged: true,
      }).success,
    ).toBe(true);

    expect(updateTryOnJobSchema.safeParse({ is_saved: true }).success).toBe(true);

    const sqlPath = path.resolve(
      process.cwd(),
      'supabase/migrations/0003_phase3_virtual_tryon.sql',
    );
    const sql = fs.readFileSync(sqlPath, 'utf8');
    expect(sql).toContain('alter table public.tryon_jobs enable row level security;');
    expect(sql).toContain('Owner manages tryon_jobs');
  });
});
