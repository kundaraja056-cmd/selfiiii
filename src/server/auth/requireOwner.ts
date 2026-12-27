import type { SupabaseClient, User } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import {
  getOwnerEmail,
  isAuthorizedOwnerEmail,
  isSupabaseConfigured,
} from '@/lib/supabase/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type OwnerAuthResult =
  | { ok: true; supabase: SupabaseClient; user: User; email: string }
  | { ok: false; status: 401 | 403 | 503; error: string };

export async function requireAuthenticatedOwner(): Promise<OwnerAuthResult> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      status: 503,
      error:
        'Supabase environment variables are missing. Configure NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY (or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY), and OWNER_EMAIL.',
    };
  }

  if (!getOwnerEmail()) {
    return {
      ok: false,
      status: 503,
      error: 'OWNER_EMAIL is not configured on the server.',
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return {
      ok: false,
      status: 503,
      error: 'Unable to initialize Supabase server client.',
    };
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user || !user.email) {
    return {
      ok: false,
      status: 401,
      error: 'Authentication required. Sign in using your owner magic link.',
    };
  }

  if (!isAuthorizedOwnerEmail(user.email)) {
    await supabase.auth.signOut();
    return {
      ok: false,
      status: 403,
      error: 'Unauthorized account. Public registration is disabled on this private wardrobe.',
    };
  }

  return {
    ok: true,
    supabase,
    user,
    email: user.email.toLowerCase(),
  };
}

export function authErrorResponse(result: Extract<OwnerAuthResult, { ok: false }>): NextResponse {
  return NextResponse.json({ error: result.error }, { status: result.status });
}

export async function ensureOwnerProfile(
  supabase: SupabaseClient,
  user: User,
): Promise<void> {
  const email = (user.email ?? '').trim().toLowerCase();
  if (!email) return;

  const { data: existing } = await supabase
    .from('profiles')
    .select('id')
    .eq('id', user.id)
    .maybeSingle();

  if (!existing) {
    const defaultName =
      typeof user.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()
        ? user.user_metadata.full_name.trim()
        : '';
    await supabase.from('profiles').insert({
      id: user.id,
      owner_email: email,
      name: defaultName,
    });
  }
}
