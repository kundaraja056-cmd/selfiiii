import { NextRequest, NextResponse } from 'next/server';
import { createCollectionSchema } from '@/lib/schemas';
import {
  authErrorResponse,
  ensureOwnerProfile,
  requireAuthenticatedOwner,
} from '@/server/auth/requireOwner';
import { createCollection, listCollectionsWithItems } from '@/server/db/supabaseRepo';

export async function GET() {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  try {
    await ensureOwnerProfile(auth.supabase, auth.user);
    const collections = await listCollectionsWithItems(auth.supabase, auth.user.id);
    return NextResponse.json({ collections });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load collections.' },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = createCollectionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Collection name is required.' },
      { status: 400 },
    );
  }

  try {
    await ensureOwnerProfile(auth.supabase, auth.user);
    const collection = await createCollection(auth.supabase, auth.user.id, parsed.data);
    return NextResponse.json({ collection }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create collection.' },
      { status: 500 },
    );
  }
}
