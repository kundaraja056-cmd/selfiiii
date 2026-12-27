import type { TryOnProviderId } from '@/lib/types';
import {
  TryOnServiceError,
  type TryOnProviderAdapter,
  type TryOnProviderCatalogEntry,
  type TryOnProviderMetadata,
} from './types';
import { createFalTryOnAdapter } from './adapters/falAdapter';
import { createFashnDirectAdapter } from './adapters/fashnAdapter';
import { createReplicateIdmVtonAdapter } from './adapters/replicateAdapter';

export const TRYON_PROVIDER_CATALOG: Record<TryOnProviderId, TryOnProviderMetadata> = {
  fal_vton: {
    id: 'fal_vton',
    displayName: 'fal.ai — Dedicated Virtual Try-On (Recommended Budget)',
    modelName: 'fal-ai/image-apps-v2/virtual-try-on',
    providerHost: 'queue.fal.run',
    estimatedCostUsd: 0.04,
    supportsAsync: true,
    supportsCancel: true,
    commercialLicense: true,
    nonCommercialOnly: false,
    licenseSummary: 'Commercial & personal use permitted; customer owns outputs.',
    freeTrialSummary: 'Initial free sign-up trial credits on fal.ai; pay-as-you-go thereafter.',
    retentionSummary:
      'Uses X-Fal-Store-IO: 0 opt-out header; no default training on API payloads.',
    mensClothingNotes:
      'Supports full-body portraits & men’s apparel with explicit preserve_pose=true option.',
    requiredEnvVars: ['FAL_KEY'],
    recommended: true,
  },
  fal_fashn: {
    id: 'fal_fashn',
    displayName: 'fal.ai — FASHN v1.6 (Highest Garment Detail)',
    modelName: 'fal-ai/fashn/tryon/v1.6',
    providerHost: 'queue.fal.run',
    estimatedCostUsd: 0.075,
    supportsAsync: true,
    supportsCancel: true,
    commercialLicense: true,
    nonCommercialOnly: false,
    licenseSummary: 'Commercial & personal use permitted under fal/FASHN API terms.',
    freeTrialSummary: 'Initial free sign-up trial credits on fal.ai; no bundle minimum.',
    retentionSummary:
      'Uses X-Fal-Store-IO: 0 opt-out header; no default training on customer images.',
    mensClothingNotes:
      'Best logo/pattern fidelity and flat-lay vs on-model garment classification for men’s shirts, jackets, and trousers.',
    requiredEnvVars: ['FAL_KEY'],
  },
  fal_kling: {
    id: 'fal_kling',
    displayName: 'fal.ai — Kling Kolors v1.5 (Structured Menswear)',
    modelName: 'fal-ai/kling/v1-5/kolors-virtual-try-on',
    providerHost: 'queue.fal.run',
    estimatedCostUsd: 0.07,
    supportsAsync: true,
    supportsCancel: true,
    commercialLicense: true,
    nonCommercialOnly: false,
    licenseSummary: 'Commercial & personal use permitted via fal.ai.',
    freeTrialSummary: 'Initial free sign-up trial credits on fal.ai.',
    retentionSummary:
      'Uses X-Fal-Store-IO: 0 opt-out header; no default training on API payloads.',
    mensClothingNotes:
      'Strong face/skin retention and structured coat, blazer, and knitwear drape.',
    requiredEnvVars: ['FAL_KEY'],
  },
  fashn_direct: {
    id: 'fashn_direct',
    displayName: 'FASHN Direct API (tryon-v1.6)',
    modelName: 'tryon-v1.6',
    providerHost: 'api.fashn.ai',
    estimatedCostUsd: 0.075,
    supportsAsync: true,
    supportsCancel: true,
    commercialLicense: true,
    nonCommercialOnly: false,
    licenseSummary: 'Full commercial & personal license; failed runs are refunded.',
    freeTrialSummary: 'Trial evaluation on FASHN dashboard; API credits start at $7.50 (100 credits).',
    retentionSummary:
      'No model training by default; base64 inputs wiped after completion; CDN deleted after 3 days.',
    mensClothingNotes:
      'Supports tops, bottoms, one-pieces, flat-lay vs model photos, and base64 return.',
    requiredEnvVars: ['FASHN_API_KEY'],
  },
  replicate_idm_vton: {
    id: 'replicate_idm_vton',
    displayName: 'Replicate — IDM-VTON (Personal / Non-Commercial Only)',
    modelName: 'cuuupid/idm-vton',
    providerHost: 'api.replicate.com',
    estimatedCostUsd: 0.024,
    supportsAsync: true,
    supportsCancel: true,
    commercialLicense: false,
    nonCommercialOnly: true,
    licenseSummary:
      'CC BY-NC-SA 4.0 (Non-Commercial Only — personal evaluation only, not for commercial apps).',
    freeTrialSummary: 'Web playground trial with rate limits; pay-as-you-go API requires billing.',
    retentionSummary: 'API predictions auto-delete inputs, outputs, and logs after 1 hour.',
    mensClothingNotes:
      'Good upper/lower-body casual men’s garments; less consistent on multi-layer tailoring.',
    requiredEnvVars: ['REPLICATE_API_TOKEN'],
  },
};

function readServerEnv(name: string): string | null {
  if (typeof window !== 'undefined') {
    throw new Error('Virtual Try-On provider credentials must remain on the server.');
  }
  const val = process.env[name]?.trim() || '';
  return val.length > 5 ? val : null;
}

export function getProviderMissingEnvVars(providerId: TryOnProviderId): string[] {
  const meta = TRYON_PROVIDER_CATALOG[providerId];
  return meta.requiredEnvVars.filter((envName) => readServerEnv(envName) === null);
}

export function listProviderCatalogStatus(): TryOnProviderCatalogEntry[] {
  return (Object.keys(TRYON_PROVIDER_CATALOG) as TryOnProviderId[]).map((id) => {
    const meta = TRYON_PROVIDER_CATALOG[id];
    const missingEnvVars = getProviderMissingEnvVars(id);
    return {
      ...meta,
      configured: missingEnvVars.length === 0,
      missingEnvVars,
    };
  });
}

export function getDefaultConfiguredProviderId(): TryOnProviderId | null {
  if (typeof window !== 'undefined') return null;

  const preferred = process.env.TRYON_PROVIDER?.trim() as TryOnProviderId | undefined;
  if (preferred && TRYON_PROVIDER_CATALOG[preferred]) {
    if (getProviderMissingEnvVars(preferred).length === 0) {
      return preferred;
    }
  }

  const order: TryOnProviderId[] = [
    'fal_vton',
    'fal_fashn',
    'fal_kling',
    'fashn_direct',
    'replicate_idm_vton',
  ];
  for (const id of order) {
    if (getProviderMissingEnvVars(id).length === 0) {
      return id;
    }
  }
  return null;
}

export function isAnyTryOnProviderConfigured(): boolean {
  if (typeof window !== 'undefined') return false;
  return getDefaultConfiguredProviderId() !== null;
}

export function getTryOnAdapter(providerId: TryOnProviderId): TryOnProviderAdapter {
  const missing = getProviderMissingEnvVars(providerId);
  if (missing.length > 0) {
    throw new TryOnServiceError(
      `${TRYON_PROVIDER_CATALOG[providerId].displayName} is not configured on the server. Add ${missing.join(', ')} to .env.local after approving a provider.`,
      503,
      'PROVIDER_UNCONFIGURED',
    );
  }

  switch (providerId) {
    case 'fal_vton':
      return createFalTryOnAdapter('fal_vton', readServerEnv('FAL_KEY')!);
    case 'fal_fashn':
      return createFalTryOnAdapter('fal_fashn', readServerEnv('FAL_KEY')!);
    case 'fal_kling':
      return createFalTryOnAdapter('fal_kling', readServerEnv('FAL_KEY')!);
    case 'fashn_direct':
      return createFashnDirectAdapter(readServerEnv('FASHN_API_KEY')!);
    case 'replicate_idm_vton':
      return createReplicateIdmVtonAdapter(
        readServerEnv('REPLICATE_API_TOKEN')!,
        process.env.REPLICATE_IDM_VTON_VERSION?.trim() || undefined,
      );
  }
}
