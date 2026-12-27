import { NextResponse } from 'next/server';
import { authErrorResponse, requireAuthenticatedOwner } from '@/server/auth/requireOwner';
import { exportAllOwnerData } from '@/server/db/supabaseRepo';

export async function GET() {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  try {
    const payload = await exportAllOwnerData(auth.supabase, auth.user.id);
    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="my-digital-wardrobe-export-${new Date().toISOString().slice(0, 10)}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to export wardrobe data.' },
      { status: 500 },
    );
  }
}
