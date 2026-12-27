import { NextRequest, NextResponse } from 'next/server';
import { magicLinkSchema } from '@/lib/schemas';
import {
  getOwnerEmail,
  getSiteUrl,
  isAuthorizedOwnerEmail,
  isSupabaseConfigured,
} from '@/lib/supabase/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: 'Supabase is not configured. Add environment variables first.' },
      { status: 503 },
    );
  }

  if (!getOwnerEmail()) {
    return NextResponse.json(
      { error: 'OWNER_EMAIL is missing on the server.' },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = magicLinkSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid email address.' },
      { status: 400 },
    );
  }

  const email = parsed.data.email.toLowerCase();
  if (!isAuthorizedOwnerEmail(email)) {
    return NextResponse.json(
      {
        error:
          'This private wardrobe allows single-owner access only. Public registration is disabled.',
      },
      { status: 403 },
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { error: 'Unable to connect to Supabase authentication.' },
      { status: 503 },
    );
  }

  const origin = getSiteUrl(request.nextUrl.origin);
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: `${origin}/auth/callback`,
      shouldCreateUser: true,
    },
  });

  if (error) {
    return NextResponse.json(
      { error: error.message || 'Unable to send magic link email.' },
      { status: 400 },
    );
  }

  return NextResponse.json({
    ok: true,
    message: 'Magic link dispatched to your private owner inbox.',
  });
}
