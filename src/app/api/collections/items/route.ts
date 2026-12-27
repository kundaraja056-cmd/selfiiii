import { NextRequest, NextResponse } from 'next/server';
import { collectionItemMutationSchema } from '@/lib/schemas';
import { authErrorResponse, requireAuthenticatedOwner } from '@/server/auth/requireOwner';
import { addCollectionItem, removeCollectionItem } from '@/server/db/supabaseRepo';

export async function POST(request: NextRequest) {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = collectionItemMutationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid collection item.' },
      { status: 400 },
    );
  }

  try {
    const item = await addCollectionItem(auth.supabase, auth.user.id, parsed.data);
    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to add to collection.' },
      { status: 400 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  const collectionId = request.nextUrl.searchParams.get('collection_id');
  const productId = request.nextUrl.searchParams.get('product_id');
  const ownedClothingId = request.nextUrl.searchParams.get('owned_clothing_id');

  if (!collectionId || (!productId && !ownedClothingId)) {
    return NextResponse.json(
      { error: 'collection_id and either product_id or owned_clothing_id are required.' },
      { status: 400 },
    );
  }

  try {
    await removeCollectionItem(auth.supabase, auth.user.id, collectionId, {
      product_id: productId,
      owned_clothing_id: ownedClothingId,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to remove item from collection.' },
      { status: 400 },
    );
  }
}
