import { NextRequest, NextResponse } from 'next/server';
import { VISUAL_DISCOVERY_LOOKBOOK } from '@/lib/constants';
import { visualDiscoveryActionSchema } from '@/lib/schemas';
import {
  authErrorResponse,
  ensureOwnerProfile,
  requireAuthenticatedOwner,
} from '@/server/auth/requireOwner';
import {
  getProfileBundle,
  listFashionInspirations,
  listProducts,
  listVisualDiscoveryReactions,
  saveVisualDiscoveryReaction,
} from '@/server/db/supabaseRepo';

export async function GET() {
  const auth = await requireAuthenticatedOwner();
  if (!auth.ok) return authErrorResponse(auth);

  try {
    const [bundle, products, inspirations] = await Promise.all([
      getProfileBundle(auth.supabase, auth.user.id),
      listProducts(auth.supabase, auth.user.id).catch(() => []),
      listFashionInspirations(auth.supabase, auth.user.id).catch(() => []),
    ]);

    const reactions = await listVisualDiscoveryReactions(
      auth.supabase,
      auth.user.id,
      bundle.profile,
    ).catch(() => []);

    return NextResponse.json({
      lookbook: VISUAL_DISCOVERY_LOOKBOOK,
      reactions,
      userInspirations: inspirations,
      userProducts: products.filter((p) => Boolean(p.display_image_url)),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load visual outfits.' },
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

  const parsed = visualDiscoveryActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid visual reaction.' },
      { status: 400 },
    );
  }

  try {
    await ensureOwnerProfile(auth.supabase, auth.user);
    const reactions = await saveVisualDiscoveryReaction(
      auth.supabase,
      auth.user.id,
      auth.email,
      {
        ...parsed.data.reaction,
        updated_at: new Date().toISOString(),
      },
    );

    let similarCardIds: string[] = [];
    if (parsed.data.reaction.reaction === 'similar' || parsed.data.requestSimilarReason) {
      const lookMatch = VISUAL_DISCOVERY_LOOKBOOK.find(
        (c) => c.id === parsed.data.reaction.card_id,
      );
      if (lookMatch) {
        similarCardIds = [...lookMatch.similarIds];
      } else {
        // Match user-saved inspiration/product card against curated lookbook by colours or style tag
        const targetColours = new Set(
          parsed.data.reaction.colours.map((c) => c.toLowerCase()),
        );
        const tag = parsed.data.reaction.style_tag.toLowerCase();
        similarCardIds = VISUAL_DISCOVERY_LOOKBOOK.map((c) => {
          const colourOverlap = c.colours.filter((x) =>
            targetColours.has(x.toLowerCase()),
          ).length;
          const styleMatch =
            c.styleTag.toLowerCase().includes(tag) ||
            c.mappedAesthetic.toLowerCase().includes(tag)
              ? 3
              : 0;
          return { id: c.id, score: styleMatch + colourOverlap };
        })
          .sort((a, b) => b.score - a.score)
          .slice(0, 3)
          .map((x) => x.id);
      }
    }

    return NextResponse.json({
      reactions,
      similarCardIds,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Could not save visual reaction.' },
      { status: 500 },
    );
  }
}
