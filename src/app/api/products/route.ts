import { NextRequest, NextResponse } from 'next/server';
import { createProductSchema } from '@/lib/schemas';
import type { ClothingCategory } from '@/lib/types';
import {
  authErrorResponse,
  ensureOwnerProfile,
  requireAuthenticatedOwner,
} from '@/server/auth/requireOwner';
import { createProduct, listProducts } from '@/server/db/supabaseRepo';

export async function GET() {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  try {
    await ensureOwnerProfile(auth.supabase, auth.user);
    const products = await listProducts(auth.supabase, auth.user.id);
    return NextResponse.json({ products });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load products.' },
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

  const parsed = createProductSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid product details.' },
      { status: 400 },
    );
  }

  if (parsed.data.image_path && !parsed.data.image_path.startsWith(`${auth.user.id}/`)) {
    return NextResponse.json({ error: 'Unauthorized image reference.' }, { status: 403 });
  }

  try {
    await ensureOwnerProfile(auth.supabase, auth.user);
    const product = await createProduct(auth.supabase, auth.user.id, {
      name: parsed.data.name,
      image_path: parsed.data.image_path ?? null,
      external_image_url: parsed.data.external_image_url,
      product_url: parsed.data.product_url,
      brand: parsed.data.brand,
      category: parsed.data.category as ClothingCategory,
      colour: parsed.data.colour,
      price: parsed.data.price,
      currency: parsed.data.currency,
      size: parsed.data.size,
      description: parsed.data.description,
      platform: parsed.data.platform,
      source_type: parsed.data.source_type,
      is_favourite: parsed.data.is_favourite,
      is_inspiration: parsed.data.is_inspiration,
    });
    return NextResponse.json({ product }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save product.' },
      { status: 500 },
    );
  }
}
