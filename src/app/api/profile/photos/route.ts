import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { profilePhotoTypeSchema } from '@/lib/schemas';
import {
  authErrorResponse,
  ensureOwnerProfile,
  requireAuthenticatedOwner,
} from '@/server/auth/requireOwner';
import { addProfilePhoto, deleteProfilePhoto } from '@/server/db/supabaseRepo';

const createPhotoRecordSchema = z.object({
  photo_type: profilePhotoTypeSchema,
  storage_path: z.string().trim().min(1, 'Storage path is required'),
  caption: z.string().trim().max(160).default(''),
});

export async function POST(request: NextRequest) {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = createPhotoRecordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid photograph data.' },
      { status: 400 },
    );
  }

  if (!parsed.data.storage_path.startsWith(`${auth.user.id}/`)) {
    return NextResponse.json(
      { error: 'Unauthorized storage object path.' },
      { status: 403 },
    );
  }

  try {
    await ensureOwnerProfile(auth.supabase, auth.user);
    const photo = await addProfilePhoto(
      auth.supabase,
      auth.user.id,
      parsed.data.photo_type,
      parsed.data.storage_path,
      parsed.data.caption,
    );
    return NextResponse.json({ photo }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save photograph.' },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  const id = request.nextUrl.searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'Photograph id is required.' }, { status: 400 });
  }

  try {
    await deleteProfilePhoto(auth.supabase, auth.user.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete photograph.' },
      { status: 404 },
    );
  }
}
