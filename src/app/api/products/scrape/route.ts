import { NextRequest, NextResponse } from 'next/server';
import { scrapeUrlSchema } from '@/lib/schemas';
import { authErrorResponse, requireAuthenticatedOwner } from '@/server/auth/requireOwner';
import { scrapeProductUrl } from '@/server/services/productScraper';

export async function POST(request: NextRequest) {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = scrapeUrlSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Enter a valid product URL.' },
      { status: 400 },
    );
  }

  const result = await scrapeProductUrl(parsed.data.url);
  return NextResponse.json(result);
}
