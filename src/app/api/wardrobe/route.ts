import { NextRequest, NextResponse } from 'next/server';
import { createOwnedClothingSchema } from '@/lib/schemas';
import type { ClothingCategory, LaundryStatus } from '@/lib/types';
import {
  authErrorResponse,
  ensureOwnerProfile,
  requireAuthenticatedOwner,
} from '@/server/auth/requireOwner';
import { createOwnedClothing, listOwnedClothing } from '@/server/db/supabaseRepo';

export async function GET() {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  try {
    await ensureOwnerProfile(auth.supabase, auth.user);
    const items = await listOwnedClothing(auth.supabase, auth.user.id);
    return NextResponse.json({ items });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load wardrobe.' },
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

  const parsed = createOwnedClothingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid garment details.' },
      { status: 400 },
    );
  }

  if (!parsed.data.image_path.startsWith(`${auth.user.id}/`)) {
    return NextResponse.json({ error: 'Unauthorized image reference.' }, { status: 403 });
  }

  try {
    await ensureOwnerProfile(auth.supabase, auth.user);
    const item = await createOwnedClothing(auth.supabase, auth.user.id, {
      name: parsed.data.name,
      image_path: parsed.data.image_path,
      category: parsed.data.category as ClothingCategory,
      colour: parsed.data.colour,
      brand: parsed.data.brand,
      size: parsed.data.size,
      laundry_status: parsed.data.laundry_status as LaundryStatus,
      notes: parsed.data.notes,
    });
    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save garment.' },
      { status: 500 },
    );
  }
}
