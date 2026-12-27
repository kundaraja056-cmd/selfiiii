import { NextRequest, NextResponse } from 'next/server';
import { resetLearnedPreferencesSchema } from '@/lib/schemas';
import {
  authErrorResponse,
  ensureOwnerProfile,
  requireAuthenticatedOwner,
} from '@/server/auth/requireOwner';
import { resetLearnedPreferences } from '@/server/db/supabaseRepo';

export async function POST(request: NextRequest) {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = resetLearnedPreferencesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid reset scope.' },
      { status: 400 },
    );
  }

  try {
    await ensureOwnerProfile(auth.supabase, auth.user);
    const bundle = await resetLearnedPreferences(
      auth.supabase,
      auth.user.id,
      auth.email,
      parsed.data.scope,
    );
    return NextResponse.json({ ok: true, scope: parsed.data.scope, bundle });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Could not reset learned preferences.' },
      { status: 500 },
    );
  }
}
