import { TRYON_PROVIDER_CATALOG } from '../providerRegistry';
import {
  TryOnServiceError,
  type FetchLike,
  type TryOnJobPollResult,
  type TryOnProviderAdapter,
  type TryOnSubmissionRequest,
  type TryOnSubmissionResult,
} from '../types';

function mapCategory(cat: TryOnSubmissionRequest['garmentCategory']): string {
  if (cat === 'lower_body') return 'lower_body';
  if (cat === 'full_body') return 'dresses';
  return 'upper_body';
}

function classifyReplicateError(status: number, bodyText: string): TryOnServiceError {
  if (status === 401 || status === 403) {
    return new TryOnServiceError(
      'Replicate rejected REPLICATE_API_TOKEN. Check your server token.',
      502,
      'PROVIDER_AUTH_FAILED',
    );
  }
  if (status === 402 || bodyText.toLowerCase().includes('billing')) {
    return new TryOnServiceError(
      'Replicate billing limit reached or payment method required.',
      402,
      'PROVIDER_INSUFFICIENT_CREDITS',
    );
  }
  if (status === 429) {
    return new TryOnServiceError(
      'Replicate rate limit exceeded. Wait briefly and retry.',
      429,
      'PROVIDER_RATE_LIMIT',
    );
  }
  return new TryOnServiceError(
    `Replicate error (HTTP ${status}): ${bodyText.slice(0, 200)}`,
    502,
    'PROVIDER_HTTP_ERROR',
  );
}

export function createReplicateIdmVtonAdapter(
  apiToken: string,
  pinnedVersion?: string,
): TryOnProviderAdapter {
  const metadata = TRYON_PROVIDER_CATALOG.replicate_idm_vton;

  async function resolveVersion(fetchImpl: FetchLike): Promise<string> {
    if (pinnedVersion) return pinnedVersion;
    const res = await fetchImpl('https://api.replicate.com/v1/models/cuuupid/idm-vton', {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiToken}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw classifyReplicateError(res.status, errBody);
    }
    const json = (await res.json()) as { latest_version?: { id?: string } };
    if (!json.latest_version?.id) {
      throw new TryOnServiceError(
        'Could not resolve cuuupid/idm-vton model version on Replicate.',
        502,
        'INVALID_PROVIDER_RESPONSE',
      );
    }
    return json.latest_version.id;
  }

  return {
    metadata,

    async submitJob(
      req: TryOnSubmissionRequest,
      fetchImpl: FetchLike = fetch,
    ): Promise<TryOnSubmissionResult> {
      const version = await resolveVersion(fetchImpl);
      const res = await fetchImpl('https://api.replicate.com/v1/predictions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          version,
          input: {
            human_img: req.personImage.dataUri,
            garm_img: req.garmentImage.dataUri,
            garment_des: req.garmentName || 'clothing garment',
            category: mapCategory(req.garmentCategory),
            crop: false,
            steps: 30,
          },
        }),
        signal: AbortSignal.timeout(25_000),
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw classifyReplicateError(res.status, errBody);
      }

      const json = (await res.json()) as {
        id?: string;
        urls?: { get?: string; cancel?: string };
      };
      if (!json.id) {
        throw new TryOnServiceError(
          'Replicate did not return a prediction id.',
          502,
          'INVALID_PROVIDER_RESPONSE',
        );
      }

      return {
        providerJobId: json.id,
        status: 'queued',
        statusUrl: `https://api.replicate.com/v1/predictions/${json.id}`,
        cancelUrl: `https://api.replicate.com/v1/predictions/${json.id}/cancel`,
      };
    },

    async pollJob(params, fetchImpl: FetchLike = fetch): Promise<TryOnJobPollResult> {
      const res = await fetchImpl(
        `https://api.replicate.com/v1/predictions/${encodeURIComponent(params.providerJobId)}`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${apiToken}` },
          signal: AbortSignal.timeout(15_000),
        },
      );

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw classifyReplicateError(res.status, errBody);
      }

      const json = (await res.json()) as {
        status?: string;
        output?: string | string[] | null;
        error?: string | null;
        metrics?: { predict_time?: number };
      };

      const st = String(json.status ?? '').toLowerCase();
      if (st === 'starting') return { status: 'queued' };
      if (st === 'processing') return { status: 'processing' };
      if (st === 'canceled') return { status: 'cancelled' };
      if (st === 'failed') {
        return {
          status: 'failed',
          errorMessage: json.error || 'IDM-VTON prediction failed on Replicate.',
        };
      }
      if (st === 'succeeded') {
        const outputUrl = Array.isArray(json.output) ? json.output[0] : json.output;
        if (!outputUrl) {
          return {
            status: 'failed',
            errorMessage: 'Replicate succeeded without returning an image URL.',
          };
        }
        const predictTime = json.metrics?.predict_time;
        const estimated =
          typeof predictTime === 'number'
            ? Number(Math.max(0.005, predictTime * 0.0014).toFixed(4))
            : metadata.estimatedCostUsd;
        return {
          status: 'completed',
          outputUrl,
          actualCostUsd: estimated,
        };
      }
      return { status: 'processing' };
    },

    async cancelJob(params, fetchImpl: FetchLike = fetch) {
      const res = await fetchImpl(
        `https://api.replicate.com/v1/predictions/${encodeURIComponent(params.providerJobId)}/cancel`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiToken}` },
          signal: AbortSignal.timeout(10_000),
        },
      );
      if (!res.ok) {
        return { cancelled: false, detail: `Replicate cancel returned HTTP ${res.status}` };
      }
      return { cancelled: true, detail: 'Cancelled prediction on Replicate.' };
    },
  };
}
