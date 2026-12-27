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
  if (cat === 'upper_body') return 'tops';
  if (cat === 'lower_body') return 'bottoms';
  if (cat === 'full_body') return 'one-pieces';
  return 'auto';
}

function mapPhotoType(t: TryOnSubmissionRequest['garmentPhotoType']): string {
  if (t === 'flat_lay') return 'flat-lay';
  if (t === 'on_model') return 'model';
  return 'auto';
}

function classifyFashnError(status: number, bodyText: string): TryOnServiceError {
  if (status === 401 || status === 403) {
    return new TryOnServiceError(
      'FASHN rejected FASHN_API_KEY. Verify your server FASHN_API_KEY.',
      502,
      'PROVIDER_AUTH_FAILED',
    );
  }
  if (status === 402 || bodyText.toLowerCase().includes('credit')) {
    return new TryOnServiceError(
      'FASHN credits are exhausted. Add credits on FASHN before running try-on.',
      402,
      'PROVIDER_INSUFFICIENT_CREDITS',
    );
  }
  if (status === 429) {
    return new TryOnServiceError(
      'FASHN rate limit reached. Wait briefly and retry.',
      429,
      'PROVIDER_RATE_LIMIT',
    );
  }
  return new TryOnServiceError(
    `FASHN API error (HTTP ${status}): ${bodyText.slice(0, 200)}`,
    502,
    'PROVIDER_HTTP_ERROR',
  );
}

export function createFashnDirectAdapter(apiKey: string): TryOnProviderAdapter {
  const metadata = TRYON_PROVIDER_CATALOG.fashn_direct;

  return {
    metadata,

    async submitJob(
      req: TryOnSubmissionRequest,
      fetchImpl: FetchLike = fetch,
    ): Promise<TryOnSubmissionResult> {
      const res = await fetchImpl('https://api.fashn.ai/v1/run', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model_name: 'tryon-v1.6',
          inputs: {
            model_image: req.personImage.dataUri,
            garment_image: req.garmentImage.dataUri,
            category: mapCategory(req.garmentCategory),
            garment_photo_type: mapPhotoType(req.garmentPhotoType),
            mode: req.maxResolution >= 1536 ? 'quality' : 'balanced',
            return_base64: true,
            output_format: 'png',
          },
        }),
        signal: AbortSignal.timeout(25_000),
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw classifyFashnError(res.status, errBody);
      }

      const json = (await res.json()) as { id?: string; error?: string | null };
      if (!json.id) {
        throw new TryOnServiceError(
          json.error || 'FASHN did not return a prediction ID.',
          502,
          'INVALID_PROVIDER_RESPONSE',
        );
      }

      return {
        providerJobId: json.id,
        status: 'queued',
        statusUrl: `https://api.fashn.ai/v1/status/${json.id}`,
      };
    },

    async pollJob(params, fetchImpl: FetchLike = fetch): Promise<TryOnJobPollResult> {
      const res = await fetchImpl(
        `https://api.fashn.ai/v1/status/${encodeURIComponent(params.providerJobId)}`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(15_000),
        },
      );

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw classifyFashnError(res.status, errBody);
      }

      const json = (await res.json()) as {
        status?: string;
        output?: string[];
        credits_used?: number;
        error?: { message?: string; name?: string } | string | null;
      };

      const st = String(json.status ?? '').toLowerCase();
      if (st === 'starting' || st === 'in_queue') return { status: 'queued' };
      if (st === 'processing') return { status: 'processing' };
      if (st === 'canceled' || st === 'cancelled') return { status: 'cancelled' };
      if (st === 'failed' || st === 'time_out') {
        const errMsg =
          typeof json.error === 'string'
            ? json.error
            : json.error?.message || 'FASHN generation failed (credits not charged).';
        return { status: 'failed', errorMessage: errMsg };
      }

      if (st === 'completed') {
        const firstOutput = json.output?.[0];
        if (!firstOutput) {
          return {
            status: 'failed',
            errorMessage: 'FASHN completed with empty output array.',
          };
        }

        const cost =
          typeof json.credits_used === 'number'
            ? Number((json.credits_used * 0.075).toFixed(4))
            : metadata.estimatedCostUsd;

        if (firstOutput.startsWith('data:image/')) {
          const match = firstOutput.match(/^data:(image\/[a-z0-9+.-]+);base64,(.+)$/i);
          if (match) {
            return {
              status: 'completed',
              outputBase64: { mimeType: match[1], base64Data: match[2] },
              actualCostUsd: cost,
            };
          }
        }
        return {
          status: 'completed',
          outputUrl: firstOutput,
          actualCostUsd: cost,
        };
      }

      return { status: 'processing' };
    },

    async cancelJob(params, fetchImpl: FetchLike = fetch) {
      const res = await fetchImpl(
        `https://api.fashn.ai/v1/cancel/${encodeURIComponent(params.providerJobId)}`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(10_000),
        },
      ).catch(() => null);

      if (!res || !res.ok) {
        return {
          cancelled: false,
          detail: 'FASHN job marked cancelled locally; remote cancel endpoint unavailable or already finished.',
        };
      }
      return { cancelled: true, detail: 'Cancelled at FASHN API.' };
    },
  };
}
