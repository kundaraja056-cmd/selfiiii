import { NextResponse } from 'next/server';
import {
  authErrorResponse,
  ensureOwnerProfile,
  requireAuthenticatedOwner,
} from '@/server/auth/requireOwner';
import { getDashboardBundle } from '@/server/db/supabaseRepo';

export async function GET() {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  try {
    await ensureOwnerProfile(auth.supabase, auth.user);
    const dashboard = await getDashboardBundle(auth.supabase, auth.user.id);
    return NextResponse.json(dashboard);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load dashboard.' },
      { status: 500 },
    );
  }
}
