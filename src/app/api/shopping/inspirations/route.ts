import { NextRequest, NextResponse } from 'next/server';
import { createInspirationSchema, updateInspirationSchema } from '@/lib/schemas';
import {
  authErrorResponse,
  ensureOwnerProfile,
  requireAuthenticatedOwner,
} from '@/server/auth/requireOwner';
import {
  createFashionInspiration,
  deleteFashionInspiration,
  listFashionInspirations,
  updateFashionInspiration,
} from '@/server/db/supabaseRepo';

export async function GET() {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  try {
    const inspirations = await listFashionInspirations(auth.supabase, auth.user.id);
    return NextResponse.json({ inspirations });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load inspirations.' },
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
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = createInspirationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid inspiration data.' },
      { status: 400 },
    );
  }

  if (parsed.data.image_path && !parsed.data.image_path.startsWith(`${auth.user.id}/`)) {
    return NextResponse.json(
      { error: 'Unauthorized storage path.' },
      { status: 403 },
    );
  }

  try {
    await ensureOwnerProfile(auth.supabase, auth.user);
    const inspiration = await createFashionInspiration(auth.supabase, auth.user.id, {
      title: parsed.data.title,
      image_path: parsed.data.image_path ?? null,
      external_image_url: parsed.data.external_image_url,
      source_url: parsed.data.source_url,
      linked_styles: parsed.data.linked_styles,
      linked_product_ids: parsed.data.linked_product_ids,
      linked_owned_ids: parsed.data.linked_owned_ids,
      notes: parsed.data.notes,
    });
    return NextResponse.json({ inspiration }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save inspiration.' },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  const id = request.nextUrl.searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'Inspiration id is required.' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = updateInspirationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid inspiration update.' },
      { status: 400 },
    );
  }

  try {
    const inspiration = await updateFashionInspiration(
      auth.supabase,
      auth.user.id,
      id,
      parsed.data,
    );
    return NextResponse.json({ inspiration });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update inspiration.' },
      { status: 404 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  const id = request.nextUrl.searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'Inspiration id is required.' }, { status: 400 });
  }

  try {
    await deleteFashionInspiration(auth.supabase, auth.user.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete inspiration.' },
      { status: 404 },
    );
  }
}
