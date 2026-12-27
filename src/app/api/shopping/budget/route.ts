import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { purchasePrioritySchema } from '@/lib/schemas';
import { authErrorResponse, requireAuthenticatedOwner } from '@/server/auth/requireOwner';
import {
  getProfileBundle,
  listProductEvaluations,
  listProducts,
  updateProduct,
} from '@/server/db/supabaseRepo';
import { calculateShoppingBudgetSummary } from '@/server/shopping/budgetEngine';

const updatePrioritySchema = z
  .object({
    productId: z.string().uuid('Invalid product ID'),
    purchase_priority: purchasePrioritySchema.optional(),
    planned_for_month: z.boolean().optional(),
  })
  .refine(
    (d) => d.purchase_priority !== undefined || d.planned_for_month !== undefined,
    { message: 'Provide purchase_priority or planned_for_month.' },
  );

export async function GET() {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  try {
    const [profileBundle, products, evaluations] = await Promise.all([
      getProfileBundle(auth.supabase, auth.user.id),
      listProducts(auth.supabase, auth.user.id),
      listProductEvaluations(auth.supabase, auth.user.id).catch(() => []),
    ]);

    const budget = calculateShoppingBudgetSummary(
      profileBundle.profile,
      products,
      evaluations,
    );
    return NextResponse.json({ budget });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to compute shopping budget.' },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = updatePrioritySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid budget update.' },
      { status: 400 },
    );
  }

  try {
    const patch: {
      purchase_priority?: 'high' | 'medium' | 'low';
      planned_for_month?: boolean;
    } = {};
    if (parsed.data.purchase_priority !== undefined) {
      patch.purchase_priority = parsed.data.purchase_priority;
    }
    if (parsed.data.planned_for_month !== undefined) {
      patch.planned_for_month = parsed.data.planned_for_month;
    }

    const updated = await updateProduct(
      auth.supabase,
      auth.user.id,
      parsed.data.productId,
      patch,
    );
    return NextResponse.json({ product: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update product priority.' },
      { status: 404 },
    );
  }
}
