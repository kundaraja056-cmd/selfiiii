'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Heart,
  HelpCircle,
  Plus,
  Sparkles,
  ThumbsDown,
} from 'lucide-react';
import { FashionGlossaryDialog } from '@/components/profile/BeginnerGlossaryAndExamples';
import { useToast } from '@/components/ToastProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  getColourSwatch,
  VISUAL_DISCOVERY_LOOKBOOK,
  type VisualDiscoveryLookbookCard,
} from '@/lib/constants';
import type {
  FashionInspirationRecord,
  ProductRecord,
  VisualDiscoveryReaction,
  VisualReactionType,
} from '@/lib/types';

interface VisualDiscoveryModeProps {
  initialReactions: VisualDiscoveryReaction[];
  userInspirations: FashionInspirationRecord[];
  userProducts: ProductRecord[];
  onReactionsUpdated: (reactions: VisualDiscoveryReaction[]) => void;
}

interface UnifiedVisualCard {
  id: string;
  source: 'lookbook' | 'user_inspiration' | 'saved_product';
  title: string;
  styleTag: string;
  imageUrl: string;
  plainDescription: string;
  whyItWorks: string;
  colours: string[];
  fitLabel: string;
  occasions: string[];
  piecesSummary: string;
}

export function VisualDiscoveryMode({
  initialReactions,
  userInspirations,
  userProducts,
  onReactionsUpdated,
}: VisualDiscoveryModeProps) {
  const { notify } = useToast();
  const [reactions, setReactions] = useState<VisualDiscoveryReaction[]>(initialReactions);
  const [busyCardId, setBusyCardId] = useState<string | null>(null);
  const [similarFocus, setSimilarFocus] = useState<{
    sourceTitle: string;
    cardIds: string[];
  } | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'loved' | 'unrated'>('all');

  const allCards = useMemo<UnifiedVisualCard[]>(() => {
    const lookbookCards: UnifiedVisualCard[] = VISUAL_DISCOVERY_LOOKBOOK.map(
      (c: VisualDiscoveryLookbookCard) => ({
        id: c.id,
        source: 'lookbook',
        title: c.title,
        styleTag: c.styleTag,
        imageUrl: c.imageUrl,
        plainDescription: c.plainDescription,
        whyItWorks: c.whyItWorks,
        colours: c.colours,
        fitLabel: c.fitLabel,
        occasions: c.occasions,
        piecesSummary: `${c.outfitPieces.top} · ${c.outfitPieces.bottom} · ${c.outfitPieces.footwear}`,
      }),
    );

    const inspirationCards: UnifiedVisualCard[] = userInspirations
      .filter((i) => Boolean(i.display_image_url))
      .map((i) => ({
        id: `insp-${i.id}`,
        source: 'user_inspiration',
        title: i.title,
        styleTag: i.linked_styles[0] || 'Saved Inspiration',
        imageUrl: i.display_image_url!,
        plainDescription: i.notes || 'Your saved visual outfit reference.',
        whyItWorks: 'Uploaded to your personal inspiration archive.',
        colours: [],
        fitLabel: '',
        occasions: [],
        piecesSummary: i.linked_styles.join(', ') || 'Personal lookbook reference',
      }));

    const productCards: UnifiedVisualCard[] = userProducts
      .filter((p) => Boolean(p.display_image_url))
      .slice(0, 6)
      .map((p) => ({
        id: `prod-${p.id}`,
        source: 'saved_product',
        title: p.name,
        styleTag: p.category,
        imageUrl: p.display_image_url!,
        plainDescription: p.description || `${p.brand || p.platform} saved piece.`,
        whyItWorks: 'From your Discover wishlist — react to help the stylist learn your taste.',
        colours: p.colour ? [p.colour] : [],
        fitLabel: '',
        occasions: [],
        piecesSummary: `${p.category}${p.colour ? ` · ${p.colour}` : ''}`,
      }));

    return [...inspirationCards, ...lookbookCards, ...productCards];
  }, [userInspirations, userProducts]);

  const reactionsByCardId = useMemo(() => {
    const map = new Map<string, VisualDiscoveryReaction>();
    for (const r of reactions) map.set(r.card_id, r);
    return map;
  }, [reactions]);

  const visibleCards = useMemo(() => {
    return allCards.filter((c) => {
      const react = reactionsByCardId.get(c.id)?.reaction;
      if (filterMode === 'loved') return react === 'love' || react === 'similar';
      if (filterMode === 'unrated') return !react;
      return true;
    });
  }, [allCards, filterMode, reactionsByCardId]);

  const similarCards = useMemo(() => {
    if (!similarFocus) return [];
    return allCards.filter((c) => similarFocus.cardIds.includes(c.id));
  }, [allCards, similarFocus]);

  const summaryStats = useMemo(() => {
    const loved = reactions.filter((r) => r.reaction === 'love' || r.reaction === 'similar');
    const disliked = reactions.filter((r) => r.reaction === 'dislike');
    const topTags = Array.from(new Set(loved.map((l) => l.style_tag))).slice(0, 4);
    const topColours = Array.from(new Set(loved.flatMap((l) => l.colours))).slice(0, 5);
    return {
      lovedCount: loved.length,
      dislikedCount: disliked.length,
      topTags,
      topColours,
    };
  }, [reactions]);

  const sendReaction = async (card: UnifiedVisualCard, reaction: VisualReactionType) => {
    setBusyCardId(card.id);
    try {
      const res = await fetch('/api/profile/visual-discovery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reaction: {
            card_id: card.id,
            title: card.title,
            style_tag: card.styleTag,
            reaction,
            colours: card.colours,
            fit_label: card.fitLabel,
            occasions: card.occasions,
            image_url: card.imageUrl,
          },
          requestSimilarReason: reaction === 'similar',
        }),
      });
      const json = (await res.json()) as {
        reactions?: VisualDiscoveryReaction[];
        similarCardIds?: string[];
        error?: string;
      };
      if (!res.ok || !json.reactions) {
        throw new Error(json.error ?? 'Could not record reaction.');
      }

      setReactions(json.reactions);
      onReactionsUpdated(json.reactions);

      if (reaction === 'similar' && json.similarCardIds && json.similarCardIds.length > 0) {
        setSimilarFocus({ sourceTitle: card.title, cardIds: json.similarCardIds });
        notify(`Showing outfits similar to "${card.title}".`, 'info');
      } else if (reaction === 'love') {
        notify(`Saved "${card.title}" as inspiration — AI learned from this look.`, 'success');
      } else if (reaction === 'dislike') {
        notify(`Noted — AI will steer away from "${card.title}" and similar vibes.`, 'info');
      } else {
        notify(`Marked "${card.title}" as unsure.`, 'info');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save reaction.', 'error');
    } finally {
      setBusyCardId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Intro & Live Learned Strip */}
      <Card className="border-[#E5E0D8] bg-[#FAF8F4]">
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="olive">{summaryStats.lovedCount} Loved / Liked</Badge>
              <Badge variant="danger">{summaryStats.dislikedCount} Not My Style</Badge>
              {summaryStats.topTags.map((tag) => (
                <Badge key={tag} variant="taupe">
                  Drawn to: {tag}
                </Badge>
              ))}
            </div>
            <p className="text-xs leading-relaxed text-[#68645C]">
              React instinctively to real men&apos;s outfits below — these style tags are{' '}
              <strong>examples, not labels you have to commit to</strong>. You can also save your own
              inspiration photos in{' '}
              <Link href="/shopping?tab=discovery" className="underline text-[#55614C]">
                Fashion Discovery
              </Link>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <FashionGlossaryDialog triggerLabel="Explain Outfit Terms" variant="outline" />
          </div>
        </CardContent>
      </Card>

      {/* "Show Me Something Similar" Focus Strip */}
      {similarFocus && similarCards.length > 0 && (
        <Card className="border-[#55614C]/40 bg-[#FAFDF8]">
          <CardContent className="space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#55614C]">
                <Sparkles className="h-4 w-4" />
                <span className="text-xs font-semibold uppercase tracking-wider">
                  Similar to &ldquo;{similarFocus.sourceTitle}&rdquo;
                </span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setSimilarFocus(null)}
              >
                Close Similar Looks
              </Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              {similarCards.map((card) => {
                const react = reactionsByCardId.get(card.id)?.reaction;
                return (
                  <div
                    key={card.id}
                    className="flex gap-3 rounded-2xl border border-[#E5E0D8] bg-white p-3"
                  >
                    <img
                      src={card.imageUrl}
                      alt={card.title}
                      className="h-24 w-20 shrink-0 rounded-xl object-cover bg-[#EFEAE0]"
                    />
                    <div className="min-w-0 space-y-1">
                      <Badge variant="taupe" className="text-[10px]">
                        {card.styleTag}
                      </Badge>
                      <p className="truncate text-sm font-medium text-[#1C1C1B]">{card.title}</p>
                      <p className="line-clamp-2 text-[11px] text-[#68645C]">
                        {card.plainDescription}
                      </p>
                      <button
                        type="button"
                        onClick={() => sendReaction(card, 'love')}
                        className="text-[11px] font-medium text-[#55614C] hover:underline"
                      >
                        {react === 'love' ? '✓ Loved' : '♥ I love this too'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {([
            ['all', `All Visual Outfits (${allCards.length})`],
            ['unrated', 'Not Reacted Yet'],
            ['loved', `Loved (${summaryStats.lovedCount})`],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilterMode(key)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                filterMode === key
                  ? 'border-[#1C1C1B] bg-[#1C1C1B] text-[#F8F6F1]'
                  : 'border-[#E5E0D8] bg-white text-[#4D4942] hover:bg-[#EFEAE0]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/shopping?tab=discovery">
            <Plus className="h-3.5 w-3.5" />
            Add Own Inspiration Photo
          </Link>
        </Button>
      </div>

      {/* Editorial Visual Outfit Grid */}
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {visibleCards.map((card) => {
          const currentReaction = reactionsByCardId.get(card.id)?.reaction;
          const busy = busyCardId === card.id;

          return (
            <Card
              key={card.id}
              className={`flex flex-col justify-between overflow-hidden transition ${
                currentReaction === 'love' || currentReaction === 'similar'
                  ? 'border-[#55614C] ring-1 ring-[#55614C]/30'
                  : currentReaction === 'dislike'
                    ? 'border-[#E7CFC3] opacity-75'
                    : 'border-[#E5E0D8] bg-white'
              }`}
            >
              <div>
                <div className="relative aspect-[3/4] w-full bg-[#EFEAE0]">
                  <img
                    src={card.imageUrl}
                    alt={`${card.title} — ${card.styleTag}`}
                    className="h-full w-full object-cover object-top"
                  />
                  <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                    <Badge variant="taupe" className="bg-white/90 text-[#1C1C1B] backdrop-blur-sm">
                      Example: {card.styleTag}
                    </Badge>
                    {card.source !== 'lookbook' && (
                      <Badge variant="olive" className="backdrop-blur-sm">
                        Your Archive
                      </Badge>
                    )}
                  </div>
                  {currentReaction && (
                    <div className="absolute right-3 top-3">
                      <Badge
                        variant={
                          currentReaction === 'dislike'
                            ? 'danger'
                            : currentReaction === 'unsure'
                              ? 'taupe'
                              : 'olive'
                        }
                        className="shadow-sm"
                      >
                        {currentReaction === 'love'
                          ? 'Loved'
                          : currentReaction === 'similar'
                            ? 'More Like This'
                            : currentReaction === 'dislike'
                              ? 'Not My Style'
                              : 'Unsure'}
                      </Badge>
                    </div>
                  )}
                </div>

                <CardContent className="space-y-3 p-4">
                  <div>
                    <h3 className="font-editorial text-xl text-[#1C1C1B]">{card.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#383836]">
                      {card.plainDescription}
                    </p>
                  </div>

                  <p className="rounded-xl bg-[#FAF8F4] px-3 py-2 text-[11px] leading-relaxed text-[#68645C]">
                    <strong className="text-[#1C1C1B]">What makes it work:</strong>{' '}
                    {card.whyItWorks}
                  </p>

                  <p className="text-[11px] text-[#4D4942]">
                    <strong className="font-medium text-[#1C1C1B]">Pieces:</strong>{' '}
                    {card.piecesSummary}
                  </p>

                  {card.colours.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {card.colours.map((c) => (
                        <span
                          key={c}
                          className="inline-flex items-center gap-1 rounded-full border border-[#E5E0D8] bg-white px-2 py-0.5 text-[10px] text-[#1C1C1B]"
                        >
                          <span
                            className="h-2 w-2 rounded-full border border-black/15"
                            style={{ backgroundColor: getColourSwatch(c) }}
                          />
                          {c}
                        </span>
                      ))}
                    </div>
                  )}
                </CardContent>
              </div>

              {/* 4 Reaction Buttons */}
              <div className="grid grid-cols-2 gap-1.5 border-t border-[#ECE7DE] bg-[#FAF8F4] p-3">
                <Button
                  type="button"
                  size="sm"
                  variant={currentReaction === 'love' ? 'default' : 'outline'}
                  disabled={busy}
                  onClick={() => sendReaction(card, 'love')}
                >
                  <Heart className="h-3.5 w-3.5" />
                  I love this
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={currentReaction === 'dislike' ? 'destructive' : 'outline'}
                  disabled={busy}
                  onClick={() => sendReaction(card, 'dislike')}
                >
                  <ThumbsDown className="h-3.5 w-3.5" />
                  Not my style
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={currentReaction === 'similar' ? 'dark' : 'outline'}
                  disabled={busy}
                  onClick={() => sendReaction(card, 'similar')}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  More similar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={currentReaction === 'unsure' ? 'secondary' : 'ghost'}
                  disabled={busy}
                  onClick={() => sendReaction(card, 'unsure')}
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  I&apos;m unsure
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      {visibleCards.length === 0 && (
        <Card className="border-dashed border-[#D6CEC2] bg-white/70 p-8 text-center">
          <CheckCircle2 className="mx-auto h-6 w-6 text-[#55614C]" />
          <p className="mt-2 font-editorial text-lg text-[#1C1C1B]">
            No outfits match this filter
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => setFilterMode('all')}
          >
            Show All Outfits
          </Button>
        </Card>
      )}
    </div>
  );
}
