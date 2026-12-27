import { NextRequest, NextResponse } from 'next/server';
import { updateTryOnJobSchema } from '@/lib/schemas';
import { authErrorResponse, requireAuthenticatedOwner } from '@/server/auth/requireOwner';
import { deleteTryOnJob, updateTryOnJob } from '@/server/db/supabaseRepo';
import { syncTryOnJobProgress } from '@/server/tryon/tryonService';
import { TryOnServiceError } from '@/server/tryon/types';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  const { id } = await context.params;
  try {
    const job = await syncTryOnJobProgress(auth.supabase, auth.user.id, id);
    return NextResponse.json({ job });
  } catch (err) {
    if (err instanceof TryOnServiceError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.statusCode },
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to poll try-on job.' },
      { status: 500 },
    );
  }
}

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
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = updateTryOnJobSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid update payload.' },
      { status: 400 },
    );
  }

  try {
    const job = await updateTryOnJob(auth.supabase, auth.user.id, id, {
      is_saved: parsed.data.is_saved,
    });
    return NextResponse.json({ job });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Try-on job not found.' },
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
    await deleteTryOnJob(auth.supabase, auth.user.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete try-on result.' },
      { status: 404 },
    );
  }
}
