import { NextRequest, NextResponse } from 'next/server';
import { createTryOnJobSchema } from '@/lib/schemas';
import {
  authErrorResponse,
  ensureOwnerProfile,
  requireAuthenticatedOwner,
} from '@/server/auth/requireOwner';
import { listTryOnJobs } from '@/server/db/supabaseRepo';
import { startTryOnGeneration } from '@/server/tryon/tryonService';
import { TryOnServiceError } from '@/server/tryon/types';

export async function GET() {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  try {
    const jobs = await listTryOnJobs(auth.supabase, auth.user.id);
    return NextResponse.json({ jobs });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load try-on jobs.' },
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

  const parsed = createTryOnJobSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid virtual try-on request.' },
      { status: 400 },
    );
  }

  try {
    await ensureOwnerProfile(auth.supabase, auth.user);
    const job = await startTryOnGeneration(auth.supabase, auth.user.id, parsed.data);
    return NextResponse.json(
      { job },
      { status: job.status === 'completed' ? 201 : 202 },
    );
  } catch (err) {
    if (err instanceof TryOnServiceError) {
      return NextResponse.json(
        { error: err.message, code: err.code, ...(err.extra ?? {}) },
        { status: err.statusCode },
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Virtual try-on failed.' },
      { status: 500 },
    );
  }
}
