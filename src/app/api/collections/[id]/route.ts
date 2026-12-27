import { NextRequest, NextResponse } from 'next/server';
import { updateCollectionSchema } from '@/lib/schemas';
import { authErrorResponse, requireAuthenticatedOwner } from '@/server/auth/requireOwner';
import { deleteCollection, updateCollection } from '@/server/db/supabaseRepo';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = updateCollectionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid collection update.' },
      { status: 400 },
    );
  }

  try {
    const collection = await updateCollection(auth.supabase, auth.user.id, id, parsed.data);
    return NextResponse.json({ collection });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update collection.' },
      { status: 404 },
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  const { id } = await context.params;
  try {
    await deleteCollection(auth.supabase, auth.user.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete collection.' },
      { status: 404 },
    );
  }
}
