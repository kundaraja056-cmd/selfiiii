import { NextRequest, NextResponse } from 'next/server';
import { authErrorResponse, requireAuthenticatedOwner } from '@/server/auth/requireOwner';
import { uploadPrivateImage, type StorageUploadScope } from '@/server/db/supabaseRepo';

const VALID_SCOPES = new Set<StorageUploadScope>([
  'profile',
  'products',
  'wardrobe',
  'tryon',
  'inspiration',
]);

export async function POST(request: NextRequest) {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  try {
    const formData = await request.formData();
    const file = formData.get('file');
    const rawScope = String(formData.get('scope') ?? 'products');

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Please select an image file to upload.' }, { status: 400 });
    }

    if (!VALID_SCOPES.has(rawScope as StorageUploadScope)) {
      return NextResponse.json({ error: 'Invalid upload scope.' }, { status: 400 });
    }

    const uploaded = await uploadPrivateImage(
      auth.supabase,
      auth.user.id,
      rawScope as StorageUploadScope,
      file,
    );

    return NextResponse.json(uploaded, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Upload failed.' },
      { status: 400 },
    );
  }
}
