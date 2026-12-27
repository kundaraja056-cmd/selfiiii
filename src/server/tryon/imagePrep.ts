import crypto from 'node:crypto';
import type {
  TryOnGarmentCategory,
  TryOnGarmentPhotoType,
  TryOnProviderId,
} from '@/lib/types';
import { assertSafePublicUrl } from '@/server/services/productScraper';
import { TryOnServiceError, type FetchLike, type PreparedTryOnImage } from './types';

export const MAX_TRYON_IMAGE_BYTES = 8 * 1024 * 1024;
export const MIN_TRYON_IMAGE_DIMENSION = 256;

function detectImageFormatAndSize(
  bytes: Buffer,
): { mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; width: number; height: number } | null {
  if (bytes.length < 24) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A + IHDR
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    const width = bytes.readUInt32BE(16);
    const height = bytes.readUInt32BE(20);
    return { mimeType: 'image/png', width, height };
  }

  // WebP: RIFF....WEBP
  if (
    bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
    bytes.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    const chunk = bytes.subarray(12, 16).toString('ascii');
    if (chunk === 'VP8 ' && bytes.length >= 30) {
      const width = bytes.readUInt16LE(26) & 0x3fff;
      const height = bytes.readUInt16LE(28) & 0x3fff;
      return { mimeType: 'image/webp', width, height };
    }
    if (chunk === 'VP8L' && bytes.length >= 25) {
      const bits = bytes.readUInt32LE(21);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >> 14) & 0x3fff) + 1;
      return { mimeType: 'image/webp', width, height };
    }
    if (chunk === 'VP8X' && bytes.length >= 30) {
      const width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
      const height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
      return { mimeType: 'image/webp', width, height };
    }
    return { mimeType: 'image/webp', width: 512, height: 512 };
  }

  // JPEG: FF D8 FF ... SOFn
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    let offset = 2;
    while (offset + 8 < bytes.length) {
      if (bytes[offset] !== 0xff) break;
      const marker = bytes[offset + 1];
      offset += 2;
      if (marker === 0xd9 || marker === 0xda) break;
      if (offset + 2 > bytes.length) break;
      const segLen = bytes.readUInt16BE(offset);
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        if (offset + 7 <= bytes.length) {
          const height = bytes.readUInt16BE(offset + 3);
          const width = bytes.readUInt16BE(offset + 5);
          return { mimeType: 'image/jpeg', width, height };
        }
        break;
      }
      if (segLen < 2) break;
      offset += segLen;
    }
    return { mimeType: 'image/jpeg', width: 512, height: 512 };
  }

  return null;
}

export function validateAndPrepareImageBuffer(
  bytes: Buffer,
  label: 'person photograph' | 'garment photograph',
): PreparedTryOnImage {
  if (bytes.length === 0) {
    throw new TryOnServiceError(
      `The selected ${label} is empty.`,
      400,
      'EMPTY_IMAGE',
    );
  }
  if (bytes.length > MAX_TRYON_IMAGE_BYTES) {
    throw new TryOnServiceError(
      `The selected ${label} exceeds the 8 MB limit for virtual try-on. Upload a smaller JPEG, PNG, or WebP file.`,
      400,
      'IMAGE_TOO_LARGE',
    );
  }

  const parsed = detectImageFormatAndSize(bytes);
  if (!parsed) {
    throw new TryOnServiceError(
      `Unsupported ${label} format. Please provide a valid JPEG, PNG, or WebP image.`,
      400,
      'UNSUPPORTED_IMAGE_FORMAT',
    );
  }

  if (parsed.width < MIN_TRYON_IMAGE_DIMENSION || parsed.height < MIN_TRYON_IMAGE_DIMENSION) {
    throw new TryOnServiceError(
      `The selected ${label} resolution (${parsed.width}x${parsed.height}) is too small. Use an image at least ${MIN_TRYON_IMAGE_DIMENSION}x${MIN_TRYON_IMAGE_DIMENSION}px for realistic results.`,
      400,
      'IMAGE_TOO_SMALL',
    );
  }

  const base64Data = bytes.toString('base64');
  const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');

  return {
    mimeType: parsed.mimeType,
    base64Data,
    dataUri: `data:${parsed.mimeType};base64,${base64Data}`,
    byteLength: bytes.length,
    width: parsed.width,
    height: parsed.height,
    sha256,
  };
}

export async function fetchAndPrepareExternalImage(
  rawUrl: string,
  label: 'garment photograph' | 'generated try-on result',
  fetchImpl: FetchLike = fetch,
): Promise<PreparedTryOnImage> {
  let currentUrl: URL;
  try {
    currentUrl = await assertSafePublicUrl(rawUrl);
  } catch (err) {
    throw new TryOnServiceError(
      `Unsafe or invalid URL for ${label}: ${err instanceof Error ? err.message : 'invalid URL'}`,
      400,
      'UNSAFE_IMAGE_URL',
    );
  }

  let res: Response | null = null;
  for (let hop = 0; hop < 4; hop += 1) {
    res = await fetchImpl(currentUrl.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(12_000),
    });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) break;
      const next = new URL(loc, currentUrl);
      currentUrl = await assertSafePublicUrl(next.toString());
      continue;
    }
    break;
  }

  if (!res || !res.ok) {
    throw new TryOnServiceError(
      `Could not download ${label} (HTTP ${res?.status ?? 'network error'}). Upload the clothing screenshot directly instead.`,
      400,
      'IMAGE_DOWNLOAD_FAILED',
    );
  }

  const arrBuf = await res.arrayBuffer();
  const bytes = Buffer.from(arrBuf);
  if (label === 'generated try-on result') {
    const parsed = detectImageFormatAndSize(bytes);
    if (!parsed) {
      throw new TryOnServiceError(
        'Provider returned a non-image output payload.',
        502,
        'INVALID_PROVIDER_OUTPUT',
      );
    }
    const base64Data = bytes.toString('base64');
    return {
      mimeType: parsed.mimeType,
      base64Data,
      dataUri: `data:${parsed.mimeType};base64,${base64Data}`,
      byteLength: bytes.length,
      width: parsed.width,
      height: parsed.height,
      sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
    };
  }

  return validateAndPrepareImageBuffer(bytes, label);
}

export function buildTryOnFingerprint(params: {
  userId: string;
  personSha256: string;
  garmentSha256: string;
  garmentCategory: TryOnGarmentCategory;
  garmentPhotoType: TryOnGarmentPhotoType;
  providerId: TryOnProviderId;
  maxResolution: number;
}): string {
  return crypto
    .createHash('sha256')
    .update(
      [
        params.userId,
        params.personSha256,
        params.garmentSha256,
        params.garmentCategory,
        params.garmentPhotoType,
        params.providerId,
        String(params.maxResolution),
      ].join('|'),
    )
    .digest('hex');
}
