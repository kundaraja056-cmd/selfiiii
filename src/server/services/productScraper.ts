import * as cheerio from 'cheerio';
import dns from 'node:dns/promises';
import net from 'node:net';
import type { ClothingCategory } from '@/lib/types';

export interface ScrapedProductMetadata {
  name: string;
  brand: string;
  category: ClothingCategory;
  colour: string;
  price: number | null;
  currency: string;
  description: string;
  platform: string;
  external_image_url: string | null;
  product_url: string;
}

export interface ProductScrapeResponse {
  ok: boolean;
  blocked: boolean;
  statusCode?: number;
  reason?: string;
  platform: string;
  product: Partial<ScrapedProductMetadata> | null;
}

function isPrivateOrDisallowedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const normalized = ip.toLowerCase();
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
    if (normalized.startsWith('fe80')) return true;
    if (normalized.startsWith('::ffff:')) {
      return isPrivateOrDisallowedIp(normalized.replace('::ffff:', ''));
    }
    return false;
  }
  return true;
}

export async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS product URLs are supported.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    throw new Error('Private or local network URLs are not permitted.');
  }

  if (net.isIP(host)) {
    if (isPrivateOrDisallowedIp(host)) {
      throw new Error('Private IP addresses are not permitted.');
    }
    return parsed;
  }

  const records = await dns.lookup(host, { all: true }).catch(() => []);
  if (records.length === 0) {
    throw new Error('Could not resolve product domain name.');
  }
  for (const record of records) {
    if (isPrivateOrDisallowedIp(record.address)) {
      throw new Error('Resolved host points to a restricted network range.');
    }
  }
  return parsed;
}

export function inferPlatformFromHost(hostname: string): string {
  const clean = hostname.replace(/^www\./, '').toLowerCase();
  if (clean.includes('myntra')) return 'Myntra';
  if (clean.includes('ajio')) return 'AJIO';
  if (clean.includes('zara')) return 'Zara';
  if (clean.includes('uniqlo')) return 'UNIQLO';
  if (clean.includes('hm.com') || clean.includes('hm.')) return 'H&M';
  if (clean.includes('amazon')) return 'Amazon';
  if (clean.includes('flipkart')) return 'Flipkart';
  if (clean.includes('tatacliq')) return 'Tata CLiQ';
  if (clean.includes('nykaafashion')) return 'Nykaa Fashion';
  if (clean.includes('massimodutti')) return 'Massimo Dutti';
  if (clean.includes('cos.com')) return 'COS';
  if (clean.includes('mrporter')) return 'MR PORTER';
  if (clean.includes('endclothing')) return 'END.';
  if (clean.includes('ssense')) return 'SSENSE';
  if (clean.includes('nike')) return 'Nike';
  if (clean.includes('adidas')) return 'adidas';
  const label = clean.split('.')[0] ?? clean;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function inferCategoryFromText(text: string): ClothingCategory {
  const s = text.toLowerCase();
  if (/\b(t-shirt|tee|tshirt|polo)\b/.test(s)) return 'T-shirts';
  if (/\b(shirt|oxford|overshirt|flannel|linen shirt)\b/.test(s)) return 'Shirts';
  if (/\b(jean|denim|selvedge)\b/.test(s)) return 'Jeans';
  if (/\b(trouser|chino|pant|slacks|pleated)\b/.test(s)) return 'Trousers';
  if (/\b(shoe|sneaker|loafer|boot|derby|trainer|sandal|footwear)\b/.test(s)) return 'Shoes';
  if (/\b(jacket|blazer|coat|overcoat|trench|bomber|parka|outerwear)\b/.test(s)) return 'Jackets';
  if (/\b(hoodie|sweatshirt|sweater|knit|pullover|cardigan)\b/.test(s)) return 'Hoodies';
  if (/\b(belt|watch|sunglass|cap|hat|scarf|tie|bag|wallet|sock)\b/.test(s)) return 'Accessories';
  return 'Other';
}

function parseNumericPrice(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/[^\d.]/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function findProductJsonLd($: cheerio.CheerioAPI): Record<string, unknown> | null {
  const scripts = $('script[type="application/ld+json"]').toArray();
  for (const el of scripts) {
    const raw = $(el).html();
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw) as unknown;
      const queue: unknown[] = Array.isArray(parsed) ? [...parsed] : [parsed];
      while (queue.length > 0) {
        const node = queue.shift();
        if (!node || typeof node !== 'object') continue;
        const obj = node as Record<string, unknown>;
        if (Array.isArray(obj['@graph'])) {
          queue.push(...(obj['@graph'] as unknown[]));
        }
        const type = obj['@type'];
        const isProduct =
          type === 'Product' ||
          (Array.isArray(type) && type.includes('Product'));
        if (isProduct) {
          return obj;
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks on third-party websites.
    }
  }
  return null;
}

export function extractMetadataFromHtml(
  html: string,
  pageUrl: URL,
): ScrapedProductMetadata {
  const $ = cheerio.load(html);
  const platform = inferPlatformFromHost(pageUrl.hostname);
  const jsonLd = findProductJsonLd($);

  const meta = (selector: string): string =>
    ($(selector).attr('content') ?? '').trim();

  const ogTitle = meta('meta[property="og:title"]') || meta('meta[name="twitter:title"]');
  const docTitle = $('title').first().text().trim();
  const h1 = $('h1').first().text().trim();

  const jsonName = typeof jsonLd?.name === 'string' ? jsonLd.name.trim() : '';
  const name = (jsonName || ogTitle || h1 || docTitle).slice(0, 140);

  let brand = meta('meta[property="product:brand"]') || meta('meta[name="brand"]');
  if (!brand && jsonLd?.brand) {
    if (typeof jsonLd.brand === 'string') {
      brand = jsonLd.brand;
    } else if (typeof jsonLd.brand === 'object' && jsonLd.brand !== null) {
      const b = jsonLd.brand as Record<string, unknown>;
      if (typeof b.name === 'string') brand = b.name;
    }
  }

  let imageUrl =
    meta('meta[property="og:image"]') ||
    meta('meta[property="og:image:secure_url"]') ||
    meta('meta[name="twitter:image"]');
  if (!imageUrl && jsonLd?.image) {
    if (typeof jsonLd.image === 'string') imageUrl = jsonLd.image;
    else if (Array.isArray(jsonLd.image) && typeof jsonLd.image[0] === 'string') {
      imageUrl = jsonLd.image[0];
    }
  }

  let resolvedImage: string | null = null;
  if (imageUrl) {
    try {
      const imgUrl = new URL(imageUrl, pageUrl);
      if (imgUrl.protocol === 'https:' || imgUrl.protocol === 'http:') {
        resolvedImage = imgUrl.toString();
      }
    } catch {
      resolvedImage = null;
    }
  }

  let price: number | null = parseNumericPrice(
    meta('meta[property="product:price:amount"]') ||
      meta('meta[property="og:price:amount"]'),
  );
  let currency =
    meta('meta[property="product:price:currency"]') ||
    meta('meta[property="og:price:currency"]') ||
    'INR';

  if (jsonLd?.offers) {
    const offersRaw = Array.isArray(jsonLd.offers) ? jsonLd.offers[0] : jsonLd.offers;
    if (offersRaw && typeof offersRaw === 'object') {
      const offers = offersRaw as Record<string, unknown>;
      if (price === null) {
        price = parseNumericPrice(offers.price ?? offers.lowPrice);
      }
      if (typeof offers.priceCurrency === 'string' && offers.priceCurrency.trim()) {
        currency = offers.priceCurrency.trim().toUpperCase().slice(0, 8);
      }
    }
  }

  const description = (
    (typeof jsonLd?.description === 'string' ? jsonLd.description : '') ||
    meta('meta[property="og:description"]') ||
    meta('meta[name="description"]')
  )
    .trim()
    .slice(0, 1200);

  const colour =
    typeof jsonLd?.color === 'string' ? jsonLd.color.trim().slice(0, 60) : '';

  const category = inferCategoryFromText(`${name} ${description}`);

  return {
    name,
    brand: brand.trim().slice(0, 80),
    category,
    colour,
    price,
    currency,
    description,
    platform,
    external_image_url: resolvedImage,
    product_url: pageUrl.toString(),
  };
}

export async function scrapeProductUrl(rawUrl: string): Promise<ProductScrapeResponse> {
  let safeUrl: URL;
  try {
    safeUrl = await assertSafePublicUrl(rawUrl);
  } catch (err) {
    return {
      ok: false,
      blocked: true,
      reason: err instanceof Error ? err.message : 'Invalid URL',
      platform: 'Website',
      product: null,
    };
  }

  const platform = inferPlatformFromHost(safeUrl.hostname);

  try {
    let currentUrl = safeUrl;
    let response: Response | null = null;
    for (let hop = 0; hop < 4; hop += 1) {
      response = await fetch(currentUrl.toString(), {
        method: 'GET',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) break;
        const nextUrl = new URL(location, currentUrl);
        currentUrl = await assertSafePublicUrl(nextUrl.toString());
        continue;
      }
      break;
    }

    if (!response) {
      throw new Error('No response received.');
    }

    if (response.status === 401 || response.status === 403 || response.status === 429) {
      return {
        ok: false,
        blocked: true,
        statusCode: response.status,
        reason: `${platform} blocked automated extraction (HTTP ${response.status}). Save the link and enter product details manually.`,
        platform,
        product: null,
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        blocked: true,
        statusCode: response.status,
        reason: `${platform} returned HTTP ${response.status}. Enter details manually below.`,
        platform,
        product: null,
      };
    }

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
      return {
        ok: false,
        blocked: true,
        reason: 'URL did not return a readable HTML product page. Enter details manually.',
        platform,
        product: null,
      };
    }

    const html = (await response.text()).slice(0, 1_500_000);
    const extracted = extractMetadataFromHtml(html, safeUrl);

    if (!extracted.name) {
      return {
        ok: false,
        blocked: true,
        reason: `${platform} rendered an empty or client-only shell without product metadata. Enter details manually.`,
        platform,
        product: {
          platform,
          product_url: safeUrl.toString(),
          external_image_url: extracted.external_image_url,
        },
      };
    }

    return {
      ok: true,
      blocked: false,
      platform,
      product: extracted,
    };
  } catch (err) {
    return {
      ok: false,
      blocked: true,
      reason:
        err instanceof Error && err.name === 'TimeoutError'
          ? `${platform} timed out before metadata could load. Enter product details manually.`
          : `Unable to reach ${platform} from server (${err instanceof Error ? err.message : 'network error'}). Enter product details manually.`,
      platform,
      product: null,
    };
  }
}
