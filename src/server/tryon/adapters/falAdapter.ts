import { TRYON_PROVIDER_CATALOG } from '../providerRegistry';
import {
  TryOnServiceError,
  type FetchLike,
  type TryOnJobPollResult,
  type TryOnProviderAdapter,
  type TryOnSubmissionRequest,
  type TryOnSubmissionResult,
} from '../types';

type FalTryOnVariant = 'fal_vton' | 'fal_fashn' | 'fal_kling';

const FAL_ENDPOINTS: Record<FalTryOnVariant, string> = {
  fal_vton: 'fal-ai/image-apps-v2/virtual-try-on',
  fal_fashn: 'fal-ai/fashn/tryon/v1.6',
  fal_kling: 'fal-ai/kling/v1-5/kolors-virtual-try-on',
};

function assertFalQueueUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'queue.fal.run') {
    throw new TryOnServiceError(
      'Provider returned an unexpected fal queue URL.',
      502,
      'UNEXPECTED_PROVIDER_URL',
    );
  }
  return parsed.toString();
}

function mapCategoryForFashn(cat: TryOnSubmissionRequest['garmentCategory']): string {
  if (cat === 'upper_body') return 'tops';
  if (cat === 'lower_body') return 'bottoms';
  if (cat === 'full_body') return 'one-pieces';
  return 'auto';
}

function mapPhotoTypeForFashn(t: TryOnSubmissionRequest['garmentPhotoType']): string {
  if (t === 'flat_lay') return 'flat-lay';
  if (t === 'on_model') return 'model';
  return 'auto';
}

function buildFalInputPayload(
  variant: FalTryOnVariant,
  req: TryOnSubmissionRequest,
): Record<string, unknown> {
  if (variant === 'fal_vton') {
    return {
      person_image_url: req.personImage.dataUri,
      clothing_image_url: req.garmentImage.dataUri,
      preserve_pose: true,
    };
  }
  if (variant === 'fal_fashn') {
    return {
      model_image: req.personImage.dataUri,
      garment_image: req.garmentImage.dataUri,
      category: mapCategoryForFashn(req.garmentCategory),
      garment_photo_type: mapPhotoTypeForFashn(req.garmentPhotoType),
      mode: req.maxResolution >= 1536 ? 'quality' : 'balanced',
      output_format: 'png',
    };
  }
  return {
    human_image_url: req.personImage.dataUri,
    garment_image_url: req.garmentImage.dataUri,
  };
}

function classifyFalHttpError(status: number, bodyText: string): TryOnServiceError {
  const lower = bodyText.toLowerCase();
  if (status === 401 || status === 403) {
    return new TryOnServiceError(
      'fal.ai rejected FAL_KEY. Check your server FAL_KEY credential.',
      502,
      'PROVIDER_AUTH_FAILED',
    );
  }
  if (status === 402 || lower.includes('exhausted balance') || lower.includes('insufficient')) {
    return new TryOnServiceError(
      'fal.ai account balance is insufficient. Top up credits before running try-on.',
      402,
      'PROVIDER_INSUFFICIENT_CREDITS',
    );
  }
  if (status === 429) {
    return new TryOnServiceError(
      'fal.ai rate limit reached. Wait a moment before retrying.',
      429,
      'PROVIDER_RATE_LIMIT',
    );
  }
  return new TryOnServiceError(
    `fal.ai error (HTTP ${status}): ${bodyText.slice(0, 200)}`,
    502,
    'PROVIDER_HTTP_ERROR',
  );
}

export function createFalTryOnAdapter(
  variant: FalTryOnVariant,
  apiKey: string,
): TryOnProviderAdapter {
  const endpointSlug = FAL_ENDPOINTS[variant];
  const metadata = TRYON_PROVIDER_CATALOG[variant];

  return {
    metadata,

    async submitJob(
      req: TryOnSubmissionRequest,
      fetchImpl: FetchLike = fetch,
    ): Promise<TryOnSubmissionResult> {
      const submitUrl = `https://queue.fal.run/${endpointSlug}`;
      const res = await fetchImpl(submitUrl, {
        method: 'POST',
        headers: {
          Authorization: `Key ${apiKey}`,
          'Content-Type': 'application/json',
          'X-Fal-Store-IO': '0',
        },
        body: JSON.stringify(buildFalInputPayload(variant, req)),
        signal: AbortSignal.timeout(25_000),
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw classifyFalHttpError(res.status, errBody);
      }

      const json = (await res.json()) as {
        request_id?: string;
        status_url?: string;
        response_url?: string;
        cancel_url?: string;
      };

      if (!json.request_id) {
        throw new TryOnServiceError(
          'fal.ai did not return a request_id.',
          502,
          'INVALID_PROVIDER_RESPONSE',
        );
      }

      const defaultBase = `https://queue.fal.run/${endpointSlug}/requests/${json.request_id}`;
      return {
        providerJobId: json.request_id,
        status: 'queued',
        statusUrl: assertFalQueueUrl(json.status_url ?? `${defaultBase}/status`),
        responseUrl: assertFalQueueUrl(json.response_url ?? defaultBase),
        cancelUrl: assertFalQueueUrl(json.cancel_url ?? `${defaultBase}/cancel`),
      };
    },

    async pollJob(
      params,
      fetchImpl: FetchLike = fetch,
    ): Promise<TryOnJobPollResult> {
      const statusUrl = assertFalQueueUrl(
        params.statusUrl ||
          `https://queue.fal.run/${endpointSlug}/requests/${params.providerJobId}/status`,
      );
      const res = await fetchImpl(statusUrl, {
        method: 'GET',
        headers: {
          Authorization: `Key ${apiKey}`,
        },
        signal: AbortSignal.timeout(15_000),
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw classifyFalHttpError(res.status, errBody);
      }

      const statusJson = (await res.json()) as {
        status?: string;
        error?: string;
      };

      const st = String(statusJson.status ?? '').toUpperCase();
      if (st === 'IN_QUEUE') return { status: 'queued' };
      if (st === 'IN_PROGRESS') return { status: 'processing' };
      if (st === 'FAILED') {
        return {
          status: 'failed',
          errorMessage: statusJson.error || 'fal.ai generation failed.',
        };
      }
      if (st !== 'COMPLETED') {
        return { status: 'processing' };
      }

      const responseUrl = assertFalQueueUrl(
        params.responseUrl ||
          `https://queue.fal.run/${endpointSlug}/requests/${params.providerJobId}`,
      );
      const outRes = await fetchImpl(responseUrl, {
        method: 'GET',
        headers: { Authorization: `Key ${apiKey}` },
        signal: AbortSignal.timeout(20_000),
      });

      if (!outRes.ok) {
        const errBody = await outRes.text().catch(() => '');
        throw classifyFalHttpError(outRes.status, errBody);
      }

      const outJson = (await outRes.json()) as {
        images?: Array<{ url?: string }>;
        image?: { url?: string };
        data?: { images?: Array<{ url?: string }>; image?: { url?: string } };
      };

      const outputUrl =
        outJson.images?.[0]?.url ||
        outJson.image?.url ||
        outJson.data?.images?.[0]?.url ||
        outJson.data?.image?.url;

      if (!outputUrl) {
        return {
          status: 'failed',
          errorMessage: 'fal.ai completed without returning an image URL.',
        };
      }

      return {
        status: 'completed',
        outputUrl,
        actualCostUsd: metadata.estimatedCostUsd,
      };
    },

    async cancelJob(params, fetchImpl: FetchLike = fetch) {
      const cancelUrl = assertFalQueueUrl(
        params.cancelUrl ||
          `https://queue.fal.run/${endpointSlug}/requests/${params.providerJobId}/cancel`,
      );
      const res = await fetchImpl(cancelUrl, {
        method: 'PUT',
        headers: { Authorization: `Key ${apiKey}` },
        signal: AbortSignal.timeout(10_000),
      });

      if (!res.ok) {
        return { cancelled: false, detail: `Provider cancel returned HTTP ${res.status}` };
      }
      return { cancelled: true, detail: 'Cancellation requested at fal.ai queue.' };
    },
  };
}
