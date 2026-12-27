import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authErrorResponse, requireAuthenticatedOwner } from '@/server/auth/requireOwner';
import { deleteAllOwnerData } from '@/server/db/supabaseRepo';

const deleteScopeSchema = z.object({
  scope: z.enum([
    'all',
    'photos',
    'products',
    'wardrobe',
    'collections',
    'ai_history',
    'tryon_history',
    'shopping_history',
  ]),
  confirmation: z.literal('DELETE'),
});

export async function DELETE(request: NextRequest) {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = deleteScopeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Please confirm deletion by submitting scope and confirmation = DELETE.' },
      { status: 400 },
    );
  }

  try {
    await deleteAllOwnerData(auth.supabase, auth.user.id, parsed.data.scope);
    return NextResponse.json({ ok: true, scope: parsed.data.scope });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete personal data.' },
      { status: 500 },
    );
  }
}
