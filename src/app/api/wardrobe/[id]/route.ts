import { NextRequest, NextResponse } from 'next/server';
import { updateOwnedClothingSchema } from '@/lib/schemas';
import type { ClothingCategory, LaundryStatus } from '@/lib/types';
import { authErrorResponse, requireAuthenticatedOwner } from '@/server/auth/requireOwner';
import { deleteOwnedClothing, updateOwnedClothing } from '@/server/db/supabaseRepo';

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

  const parsed = updateOwnedClothingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid garment update.' },
      { status: 400 },
    );
  }

  if (parsed.data.image_path && !parsed.data.image_path.startsWith(`${auth.user.id}/`)) {
    return NextResponse.json({ error: 'Unauthorized image reference.' }, { status: 403 });
  }

  const { mark_worn_today, ...rest } = parsed.data;
  try {
    const item = await updateOwnedClothing(
      auth.supabase,
      auth.user.id,
      id,
      {
        ...rest,
        category: rest.category as ClothingCategory | undefined,
        laundry_status: rest.laundry_status as LaundryStatus | undefined,
      },
      mark_worn_today,
    );
    return NextResponse.json({ item });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update garment.' },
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
    await deleteOwnedClothing(auth.supabase, auth.user.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete garment.' },
      { status: 404 },
    );
  }
}
