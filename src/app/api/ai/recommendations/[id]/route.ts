import { NextRequest, NextResponse } from 'next/server';
import { recommendationFeedbackSchema } from '@/lib/schemas';
import type { RecommendationFeedbackStatus } from '@/lib/types';
import { authErrorResponse, requireAuthenticatedOwner } from '@/server/auth/requireOwner';
import {
  deleteStyleRecommendation,
  updateRecommendationFeedback,
} from '@/server/db/supabaseRepo';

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

  const parsed = recommendationFeedbackSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid feedback payload.' },
      { status: 400 },
    );
  }

  try {
    const recommendation = await updateRecommendationFeedback(
      auth.supabase,
      auth.user.id,
      id,
      parsed.data.feedback_status as RecommendationFeedbackStatus,
      parsed.data.feedback_note,
    );
    return NextResponse.json({ recommendation });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Recommendation not found.' },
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
    await deleteStyleRecommendation(auth.supabase, auth.user.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete recommendation.' },
      { status: 404 },
    );
  }
}
