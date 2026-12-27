import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  TryOnGarmentCategory,
  TryOnGarmentPhotoType,
  TryOnGarmentSource,
  TryOnJobRecord,
  TryOnJobStatus,
  TryOnProviderId,
} from '@/lib/types';
import {
  createTryOnJob,
  downloadPrivateObjectBytes,
  findDuplicateTryOnJob,
  getMonthlyTryOnSpendUsd,
  getProfileBundle,
  getTryOnJob,
  updateTryOnJob,
  uploadPrivateBytes,
} from '@/server/db/supabaseRepo';
import {
  buildTryOnFingerprint,
  fetchAndPrepareExternalImage,
  validateAndPrepareImageBuffer,
} from './imagePrep';
import {
  getDefaultConfiguredProviderId,
  getTryOnAdapter,
  TRYON_PROVIDER_CATALOG,
} from './providerRegistry';
import { TryOnServiceError, type FetchLike, type PreparedTryOnImage } from './types';

export const DEFAULT_TRYON_MONTHLY_BUDGET_USD = 2.0;

export interface StartTryOnInput {
  profilePhotoId: string;
  garmentSource: TryOnGarmentSource;
  productId?: string | null;
  garmentImagePath?: string | null;
  garmentName: string;
  garmentCategory: TryOnGarmentCategory;
  garmentPhotoType: TryOnGarmentPhotoType;
  providerId?: TryOnProviderId;
  maxResolution: 768 | 1024 | 1536;
  confirmed: boolean;
  disclaimerAcknowledged: boolean;
  allowDuplicate: boolean;
}

export async function startTryOnGeneration(
  supabase: SupabaseClient,
  userId: string,
  input: StartTryOnInput,
  fetchImpl: FetchLike = fetch,
): Promise<TryOnJobRecord> {
  if (!input.confirmed || !input.disclaimerAcknowledged) {
    throw new TryOnServiceError(
      'Explicit confirmation and AI visualization disclaimer acknowledgment are required before generating.',
      400,
      'CONFIRMATION_REQUIRED',
    );
  }

  const resolvedProviderId = input.providerId ?? getDefaultConfiguredProviderId();
  if (!resolvedProviderId) {
    throw new TryOnServiceError(
      'No virtual try-on provider credentials are configured on the server. Review provider setup before running generations.',
      503,
      'PROVIDER_UNCONFIGURED',
    );
  }

  const adapter = getTryOnAdapter(resolvedProviderId);
  const bundle = await getProfileBundle(supabase, userId);

  if (bundle.profile?.privacy_settings?.share_photos_with_tryon !== true) {
    throw new TryOnServiceError(
      'Virtual Try-On photo sharing consent is disabled in your Privacy Settings. Enable it explicitly before sending photographs.',
      403,
      'PRIVACY_CONSENT_REQUIRED',
    );
  }

  const personRow = bundle.photos.find((p) => p.id === input.profilePhotoId);
  if (!personRow) {
    throw new TryOnServiceError(
      'Selected profile photograph was not found.',
      404,
      'PERSON_PHOTO_NOT_FOUND',
    );
  }

  // Cost control: Monthly spending limit check before preparing/calling paid API
  const monthlyLimit =
    bundle.profile?.tryon_monthly_budget != null
      ? Number(bundle.profile.tryon_monthly_budget)
      : DEFAULT_TRYON_MONTHLY_BUDGET_USD;
  const currentSpend = await getMonthlyTryOnSpendUsd(supabase, userId);
  if (currentSpend + adapter.metadata.estimatedCostUsd > monthlyLimit + 1e-6) {
    throw new TryOnServiceError(
      `Monthly try-on spending limit reached ($${currentSpend.toFixed(2)} spent of $${monthlyLimit.toFixed(2)} limit). Adjust your limit in Settings or wait until next month.`,
      402,
      'MONTHLY_BUDGET_EXCEEDED',
      { currentSpend, monthlyLimit, estimatedCost: adapter.metadata.estimatedCostUsd },
    );
  }

  // 1. Image Preparation (person + garment)
  const personDownload = await downloadPrivateObjectBytes(
    supabase,
    userId,
    personRow.storage_path,
  );
  const personPrepared = validateAndPrepareImageBuffer(
    personDownload.bytes,
    'person photograph',
  );

  let garmentPrepared: PreparedTryOnImage;
  let resolvedGarmentPath: string | null = null;
  let resolvedExternalUrl = '';
  let resolvedGarmentName = input.garmentName.trim();

  if (input.garmentSource === 'discover_product') {
    const { data: prod, error: prodErr } = await supabase
      .from('products')
      .select('*')
      .eq('id', input.productId!)
      .eq('user_id', userId)
      .maybeSingle();

    if (prodErr || !prod) {
      throw new TryOnServiceError(
        'Selected Discover product was not found.',
        404,
        'PRODUCT_NOT_FOUND',
      );
    }
    resolvedGarmentName = resolvedGarmentName || (prod.name as string) || 'Saved Discover Item';
    if (prod.image_path) {
      resolvedGarmentPath = prod.image_path as string;
      const dl = await downloadPrivateObjectBytes(supabase, userId, resolvedGarmentPath);
      garmentPrepared = validateAndPrepareImageBuffer(dl.bytes, 'garment photograph');
    } else if (prod.external_image_url) {
      resolvedExternalUrl = prod.external_image_url as string;
      garmentPrepared = await fetchAndPrepareExternalImage(
        resolvedExternalUrl,
        'garment photograph',
        fetchImpl,
      );
    } else {
      throw new TryOnServiceError(
        'This Discover product does not have a valid garment photograph.',
        400,
        'MISSING_GARMENT_IMAGE',
      );
    }
  } else {
    if (!input.garmentImagePath?.startsWith(`${userId}/`)) {
      throw new TryOnServiceError(
        'Unauthorized or missing uploaded garment photograph.',
        400,
        'INVALID_GARMENT_PATH',
      );
    }
    resolvedGarmentPath = input.garmentImagePath;
    resolvedGarmentName =
      resolvedGarmentName ||
      (input.garmentSource === 'screenshot' ? 'Uploaded Product Screenshot' : 'Uploaded Garment');
    const dl = await downloadPrivateObjectBytes(supabase, userId, resolvedGarmentPath);
    garmentPrepared = validateAndPrepareImageBuffer(dl.bytes, 'garment photograph');
  }

  // 2. Duplicate Request Prevention
  const fingerprint = buildTryOnFingerprint({
    userId,
    personSha256: personPrepared.sha256,
    garmentSha256: garmentPrepared.sha256,
    garmentCategory: input.garmentCategory,
    garmentPhotoType: input.garmentPhotoType,
    providerId: resolvedProviderId,
    maxResolution: input.maxResolution,
  });

  if (!input.allowDuplicate) {
    const existing = await findDuplicateTryOnJob(supabase, userId, fingerprint);
    if (existing) {
      throw new TryOnServiceError(
        existing.status === 'completed'
          ? 'An identical try-on generation already exists in your history. Inspect it below or tick "Allow re-run" to pay for a fresh variation.'
          : 'An identical try-on job is already running. Wait for it to finish rather than submitting a duplicate paid request.',
        409,
        'DUPLICATE_REQUEST',
        { existingJobId: existing.id, existingStatus: existing.status },
      );
    }
  }

  // 3. Submit Provider Request
  const submitted = await adapter.submitJob(
    {
      personImage: personPrepared,
      garmentImage: garmentPrepared,
      garmentName: resolvedGarmentName,
      garmentCategory: input.garmentCategory,
      garmentPhotoType: input.garmentPhotoType,
      maxResolution: input.maxResolution,
    },
    fetchImpl,
  );

  // 4. Persist Job Record (or store immediate output if provider returned synchronously)
  let resultImagePath: string | null = null;
  let finalStatus: TryOnJobStatus = submitted.status;
  let errorMessage = '';

  if (submitted.status === 'completed') {
    try {
      if (submitted.immediateOutputBase64) {
        const bytes = Buffer.from(submitted.immediateOutputBase64.base64Data, 'base64');
        resultImagePath = await uploadPrivateBytes(
          supabase,
          userId,
          'tryon',
          bytes,
          submitted.immediateOutputBase64.mimeType,
        );
      } else if (submitted.immediateOutputUrl) {
        const img = await fetchAndPrepareExternalImage(
          submitted.immediateOutputUrl,
          'generated try-on result',
          fetchImpl,
        );
        resultImagePath = await uploadPrivateBytes(
          supabase,
          userId,
          'tryon',
          Buffer.from(img.base64Data, 'base64'),
          img.mimeType,
        );
      }
    } catch (err) {
      finalStatus = 'failed';
      errorMessage = err instanceof Error ? err.message : 'Failed to store generated output.';
    }
  }

  return createTryOnJob(supabase, userId, {
    profile_photo_id: input.profilePhotoId,
    product_id: input.productId ?? null,
    garment_source: input.garmentSource,
    garment_image_path: resolvedGarmentPath,
    garment_external_url: resolvedExternalUrl,
    garment_name: resolvedGarmentName,
    garment_category: input.garmentCategory,
    garment_photo_type: input.garmentPhotoType,
    provider_id: resolvedProviderId,
    provider_model: adapter.metadata.modelName,
    provider_job_id: submitted.providerJobId,
    provider_status_url: submitted.statusUrl ?? '',
    provider_response_url: submitted.responseUrl ?? '',
    provider_cancel_url: submitted.cancelUrl ?? '',
    request_fingerprint: fingerprint,
    max_resolution: input.maxResolution,
    estimated_cost_usd: adapter.metadata.estimatedCostUsd,
    actual_cost_usd: submitted.actualCostUsd ?? null,
    status: finalStatus,
    error_message: errorMessage,
    result_image_path: resultImagePath,
    is_saved: false,
    user_confirmed: true,
    disclaimer_acknowledged: true,
  });
}

export async function syncTryOnJobProgress(
  supabase: SupabaseClient,
  userId: string,
  jobId: string,
  fetchImpl: FetchLike = fetch,
): Promise<TryOnJobRecord> {
  const job = await getTryOnJob(supabase, userId, jobId);
  if (!job) {
    throw new TryOnServiceError('Try-on job not found.', 404, 'JOB_NOT_FOUND');
  }

  if (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') {
    return job;
  }

  const providerId = job.provider_id as TryOnProviderId;
  if (!TRYON_PROVIDER_CATALOG[providerId]) {
    throw new TryOnServiceError(
      `Unsupported provider "${job.provider_id}" on job.`,
      400,
      'UNKNOWN_PROVIDER',
    );
  }

  const adapter = getTryOnAdapter(providerId);
  const poll = await adapter.pollJob(
    {
      providerJobId: job.provider_job_id,
      statusUrl: job.provider_status_url || undefined,
      responseUrl: job.provider_response_url || undefined,
    },
    fetchImpl,
  );

  if (poll.status === 'queued' || poll.status === 'processing') {
    if (poll.status !== job.status) {
      return updateTryOnJob(supabase, userId, job.id, { status: poll.status });
    }
    return job;
  }

  if (poll.status === 'failed' || poll.status === 'cancelled') {
    return updateTryOnJob(supabase, userId, job.id, {
      status: poll.status,
      error_message: poll.errorMessage ?? '',
    });
  }

  // Completed: download and store privately in Supabase Storage immediately
  try {
    let resultImagePath: string | null = null;
    if (poll.outputBase64) {
      resultImagePath = await uploadPrivateBytes(
        supabase,
        userId,
        'tryon',
        Buffer.from(poll.outputBase64.base64Data, 'base64'),
        poll.outputBase64.mimeType,
      );
    } else if (poll.outputUrl) {
      const preparedOut = await fetchAndPrepareExternalImage(
        poll.outputUrl,
        'generated try-on result',
        fetchImpl,
      );
      resultImagePath = await uploadPrivateBytes(
        supabase,
        userId,
        'tryon',
        Buffer.from(preparedOut.base64Data, 'base64'),
        preparedOut.mimeType,
      );
    } else {
      throw new TryOnServiceError(
        'Provider marked job completed without returning image output.',
        502,
        'EMPTY_PROVIDER_OUTPUT',
      );
    }

    return updateTryOnJob(supabase, userId, job.id, {
      status: 'completed',
      result_image_path: resultImagePath,
      actual_cost_usd: poll.actualCostUsd ?? job.estimated_cost_usd,
      error_message: '',
    });
  } catch (err) {
    return updateTryOnJob(supabase, userId, job.id, {
      status: 'failed',
      error_message: err instanceof Error ? err.message : 'Failed to store try-on output.',
    });
  }
}

export async function cancelTryOnJob(
  supabase: SupabaseClient,
  userId: string,
  jobId: string,
  fetchImpl: FetchLike = fetch,
): Promise<{ job: TryOnJobRecord; detail: string }> {
  const job = await getTryOnJob(supabase, userId, jobId);
  if (!job) {
    throw new TryOnServiceError('Try-on job not found.', 404, 'JOB_NOT_FOUND');
  }
  if (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') {
    return { job, detail: `Job is already ${job.status}.` };
  }

  const providerId = job.provider_id as TryOnProviderId;
  let detail = 'Marked cancelled locally.';

  if (TRYON_PROVIDER_CATALOG[providerId] && job.provider_job_id) {
    try {
      const adapter = getTryOnAdapter(providerId);
      const res = await adapter.cancelJob(
        {
          providerJobId: job.provider_job_id,
          cancelUrl: job.provider_cancel_url || undefined,
        },
        fetchImpl,
      );
      detail = res.detail;
    } catch (err) {
      detail = err instanceof Error ? err.message : detail;
    }
  }

  const updated = await updateTryOnJob(supabase, userId, job.id, {
    status: 'cancelled',
    error_message: detail,
  });

  return { job: updated, detail };
}
