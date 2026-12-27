import { redirect } from 'next/navigation';
import { getOwnerEmail, isAuthorizedOwnerEmail, isSupabaseConfigured } from '@/lib/supabase/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { ensureOwnerProfile } from './requireOwner';

export async function getAuthenticatedPageContext() {
  if (!isSupabaseConfigured() || !getOwnerEmail()) {
    redirect('/login?reason=setup_required');
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    redirect('/login?reason=setup_required');
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
    redirect('/login');
  }

  if (!isAuthorizedOwnerEmail(user.email)) {
    redirect('/login?error=owner_only');
  }

  await ensureOwnerProfile(supabase, user);

  return {
    supabase,
    user,
    email: user.email.toLowerCase(),
  };
}
