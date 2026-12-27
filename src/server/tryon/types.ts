import type {
  TryOnGarmentCategory,
  TryOnGarmentPhotoType,
  TryOnJobStatus,
  TryOnProviderId,
} from '@/lib/types';

export class TryOnServiceError extends Error {
  statusCode: number;
  code: string;
  extra?: Record<string, unknown>;

  constructor(
    message: string,
    statusCode = 502,
    code = 'TRYON_ERROR',
    extra?: Record<string, unknown>,
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.extra = extra;
  }
}

export interface PreparedTryOnImage {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  base64Data: string;
  dataUri: string;
  byteLength: number;
  width: number;
  height: number;
  sha256: string;
}

export interface TryOnProviderMetadata {
  id: TryOnProviderId;
  displayName: string;
  modelName: string;
  providerHost: string;
  estimatedCostUsd: number;
  supportsAsync: boolean;
  supportsCancel: boolean;
  commercialLicense: boolean;
  nonCommercialOnly: boolean;
  licenseSummary: string;
  freeTrialSummary: string;
  retentionSummary: string;
  mensClothingNotes: string;
  requiredEnvVars: string[];
  recommended?: boolean;
}

export interface TryOnProviderCatalogEntry extends TryOnProviderMetadata {
  configured: boolean;
  missingEnvVars: string[];
}

export interface TryOnSubmissionRequest {
  personImage: PreparedTryOnImage;
  garmentImage: PreparedTryOnImage;
  garmentName: string;
  garmentCategory: TryOnGarmentCategory;
  garmentPhotoType: TryOnGarmentPhotoType;
  maxResolution: 768 | 1024 | 1536;
}

export interface TryOnSubmissionResult {
  providerJobId: string;
  status: Extract<TryOnJobStatus, 'queued' | 'processing' | 'completed'>;
  statusUrl?: string;
  responseUrl?: string;
  cancelUrl?: string;
  immediateOutputUrl?: string;
  immediateOutputBase64?: { base64Data: string; mimeType: string };
  actualCostUsd?: number | null;
}

export interface TryOnJobPollResult {
  status: TryOnJobStatus;
  outputUrl?: string;
  outputBase64?: { base64Data: string; mimeType: string };
  actualCostUsd?: number | null;
  errorMessage?: string;
}

export type FetchLike = typeof fetch;

export interface TryOnProviderAdapter {
  readonly metadata: TryOnProviderMetadata;
  submitJob(
    req: TryOnSubmissionRequest,
    fetchImpl?: FetchLike,
  ): Promise<TryOnSubmissionResult>;
  pollJob(
    params: {
      providerJobId: string;
      statusUrl?: string;
      responseUrl?: string;
    },
    fetchImpl?: FetchLike,
  ): Promise<TryOnJobPollResult>;
  cancelJob(
    params: {
      providerJobId: string;
      cancelUrl?: string;
    },
    fetchImpl?: FetchLike,
  ): Promise<{ cancelled: boolean; detail: string }>;
}
