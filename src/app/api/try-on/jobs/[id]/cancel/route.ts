import { NextRequest, NextResponse } from 'next/server';
import { authErrorResponse, requireAuthenticatedOwner } from '@/server/auth/requireOwner';
import { cancelTryOnJob } from '@/server/tryon/tryonService';
import { TryOnServiceError } from '@/server/tryon/types';

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  const { id } = await context.params;
  try {
    const result = await cancelTryOnJob(auth.supabase, auth.user.id, id);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof TryOnServiceError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.statusCode },
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to cancel try-on job.' },
      { status: 500 },
    );
  }
}
