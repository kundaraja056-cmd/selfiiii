import { NextRequest, NextResponse } from 'next/server';
import { updateProductSchema } from '@/lib/schemas';
import type { ClothingCategory } from '@/lib/types';
import { authErrorResponse, requireAuthenticatedOwner } from '@/server/auth/requireOwner';
import { deleteProduct, updateProduct } from '@/server/db/supabaseRepo';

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

  const parsed = updateProductSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid product update.' },
      { status: 400 },
    );
  }

  if (parsed.data.image_path && !parsed.data.image_path.startsWith(`${auth.user.id}/`)) {
    return NextResponse.json({ error: 'Unauthorized image reference.' }, { status: 403 });
  }

  try {
    const product = await updateProduct(auth.supabase, auth.user.id, id, {
      ...parsed.data,
      category: parsed.data.category as ClothingCategory | undefined,
    });
    return NextResponse.json({ product });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update product.' },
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
    await deleteProduct(auth.supabase, auth.user.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete product.' },
      { status: 404 },
    );
  }
}
