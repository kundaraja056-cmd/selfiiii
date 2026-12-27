import type { EmailOtpType } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { isAuthorizedOwnerEmail } from '@/lib/supabase/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { ensureOwnerProfile } from '@/server/auth/requireOwner';

function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) {
    return '/';
  }
  return raw;
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;
  const nextPath = safeNextPath(searchParams.get('next'));

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.redirect(`${origin}/login?reason=setup_required`);
  }

  let authError: string | null = null;
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) authError = error.message;
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });
    if (error) authError = error.message;
  } else {
    authError = 'Missing authentication token.';
  }

  if (authError) {
    return NextResponse.redirect(
      `${origin}/login?error=callback_failed`,
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !isAuthorizedOwnerEmail(user.email)) {
    await supabase.auth.signOut();
    return NextResponse.redirect(`${origin}/login?error=owner_only`);
  }

  await ensureOwnerProfile(supabase, user);

  return NextResponse.redirect(`${origin}${nextPath}`);
}
