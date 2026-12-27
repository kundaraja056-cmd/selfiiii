/**
 * Server-only Google Gemini configuration.
 * NEVER import this file in client components or expose keys to the browser.
 */

export const SUPPORTED_GEMINI_MODELS = [
  'gemini-helium',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-3.5-flash-lite',
] as const;

export const DEFAULT_GEMINI_MODEL = 'gemini-helium';

const DEPRECATED_OR_LEGACY_MODELS = new Set([
  'gemini-1.5-pro',
  'gemini-1.5-flash',
  'gemini-1.5-flash-8b',
  'gemini-2.0-flash',
  'gemini-2.0-flash-lite',
  'gemini-2.0-flash-exp',
  'gemini-2.5-pro',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-3-pro-preview',
  'gemini-3-flash-preview',
  'gemini-3.1-pro-preview',
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.6-flash',
  'gemini-3.7-flash',
  'gemini-3.8-flash',
  'gemini-4-argon',
  'gemini-4-hydrogen',
]);

export interface ResolvedGeminiModel {
  model: string;
  substitutedFrom: string | null;
}

export function getGeminiApiKey(): string | null {
  if (typeof window !== 'undefined') {
    throw new Error('Gemini API credentials must remain on the server.');
  }
  const key =
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_API_KEY?.trim() ||
    '';
  return key.length > 5 ? key : null;
}

export function isGeminiConfigured(): boolean {
  if (typeof window !== 'undefined') return false;
  return getGeminiApiKey() !== null;
}

export function resolveGeminiModel(): ResolvedGeminiModel {
  const configured = process.env.GEMINI_MODEL?.trim();
  if (!configured) {
    return { model: DEFAULT_GEMINI_MODEL, substitutedFrom: null };
  }

  const normalized = configured.replace(/^models\//, '').toLowerCase();
  if (
    DEPRECATED_OR_LEGACY_MODELS.has(normalized) ||
    normalized.startsWith('gemini-1.5-') ||
    normalized.startsWith('gemini-2.0-') ||
    normalized.startsWith('gemini-2.5-')
  ) {
    return { model: DEFAULT_GEMINI_MODEL, substitutedFrom: configured };
  }

  return { model: configured, substitutedFrom: null };
}

export function getGeminiModel(): string {
  return resolveGeminiModel().model;
}
