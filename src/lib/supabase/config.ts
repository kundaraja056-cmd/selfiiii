export interface SupabasePublicConfig {
  url: string;
  anonKey: string;
}

export function isValidSupabaseUrl(value: string | undefined): value is string {
  if (!value) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function getSupabaseClientKey(): string | undefined {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    undefined
  );
}

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const clientKey = getSupabaseClientKey();
  return isValidSupabaseUrl(url) && Boolean(clientKey && clientKey.length > 10);
}

export function getSupabasePublicConfig(): SupabasePublicConfig | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const clientKey = getSupabaseClientKey();
  if (!isValidSupabaseUrl(url) || !clientKey) {
    return null;
  }
  return { url, anonKey: clientKey };
}

export function getOwnerEmail(): string | null {
  const raw = process.env.OWNER_EMAIL?.trim().toLowerCase();
  return raw && raw.includes('@') ? raw : null;
}

export function isAuthorizedOwnerEmail(email: string | null | undefined): boolean {
  const ownerEmail = getOwnerEmail();
  if (!ownerEmail) {
    return false;
  }
  if (!email) {
    return false;
  }
  return email.trim().toLowerCase() === ownerEmail;
}

export function getSiteUrl(fallbackOrigin?: string): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured && isValidSupabaseUrl(configured)) {
    return configured.replace(/\/+$/, '');
  }
  if (fallbackOrigin && isValidSupabaseUrl(fallbackOrigin)) {
    return fallbackOrigin.replace(/\/+$/, '');
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL.replace(/^https?:\/\//, '')}`;
  }
  return 'http://localhost:3000';
}

export function getMissingEnvReport(): string[] {
  const missing: string[] = [];
  if (!isValidSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL)) {
    missing.push('NEXT_PUBLIC_SUPABASE_URL');
  }
  if (!getSupabaseClientKey()) {
    missing.push('NEXT_PUBLIC_SUPABASE_ANON_KEY (or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)');
  }
  if (!getOwnerEmail()) {
    missing.push('OWNER_EMAIL');
  }
  return missing;
}

export const STORAGE_BUCKET = 'wardrobe-private';
export const SIGNED_URL_TTL_SECONDS = 3600;
