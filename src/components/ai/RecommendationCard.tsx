'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Bookmark,
  Check,
  MessageSquarePlus,
  SlidersHorizontal,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useToast } from '@/components/ToastProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { getColourSwatch } from '@/lib/constants';
import type {
  OwnedClothingRecord,
  ProductRecord,
  RecommendationFeedbackStatus,
  StyleRecommendationRecord,
} from '@/lib/types';

interface RecommendationCardProps {
  recommendation: StyleRecommendationRecord;
  productsMap?: Map<string, ProductRecord>;
  ownedMap?: Map<string, OwnedClothingRecord>;
  onUpdated?: (updated: StyleRecommendationRecord) => void;
  onDeleted?: (id: string) => void;
}

const FEEDBACK_LABEL: Record<RecommendationFeedbackStatus, string> = {
  none: 'Unrated',
  liked: 'Liked',
  saved: 'Saved Style',
  disliked: 'Disliked',
  rejected: 'Rejected',
};

export function RecommendationCard({
  recommendation,
  productsMap,
  ownedMap,
  onUpdated,
  onDeleted,
}: RecommendationCardProps) {
  const { notify } = useToast();
  const [updating, setUpdating] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteText, setNoteText] = useState(recommendation.feedback_note ?? '');

  const setFeedback = async (
    nextStatus: RecommendationFeedbackStatus,
    note?: string,
  ) => {
    setUpdating(true);
    try {
      const targetStatus =
        recommendation.feedback_status === nextStatus && note === undefined
          ? 'none'
          : nextStatus;

      const res = await fetch(`/api/ai/recommendations/${recommendation.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          feedback_status: targetStatus,
          ...(note !== undefined ? { feedback_note: note } : {}),
        }),
      });
      const json = (await res.json()) as {
        recommendation?: StyleRecommendationRecord;
        error?: string;
      };
      if (!res.ok || !json.recommendation) {
        throw new Error(json.error ?? 'Failed to save feedback.');
      }
      onUpdated?.(json.recommendation);
      if (note !== undefined) setNoteOpen(false);
      notify(
        targetStatus === 'none'
          ? 'Feedback cleared.'
          : `Marked "${recommendation.title}" as ${FEEDBACK_LABEL[targetStatus]}. Saved as contextual preference for future prompts.`,
        'success',
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save feedback.', 'error');
    } finally {
      setUpdating(false);
    }
  };

  const handleQuickProfileSync = async (mode: 'prefer_aesthetic' | 'avoid_style') => {
    setUpdating(true);
    try {
      const payload =
        mode === 'prefer_aesthetic'
          ? { add_aesthetic: recommendation.aesthetic }
          : { add_disliked_style: recommendation.title };

      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('Could not update preferences.');
      notify(
        mode === 'prefer_aesthetic'
          ? `Added "${recommendation.aesthetic}" to preferred aesthetics.`
          : `Added "${recommendation.title}" to disliked styles.`,
        'success',
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Preference update failed.', 'error');
    } finally {
      setUpdating(false);
    }
  };

  const handleDelete = async () => {
    setUpdating(true);
    try {
      const res = await fetch(`/api/ai/recommendations/${recommendation.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Delete failed.');
      onDeleted?.(recommendation.id);
      notify('Recommendation removed.', 'success');
    } catch {
      notify('Could not delete recommendation.', 'error');
    } finally {
      setUpdating(false);
    }
  };

  const refProducts = recommendation.referenced_product_ids
    .map((id) => productsMap?.get(id))
    .filter((p): p is ProductRecord => Boolean(p));

  const refOwned = recommendation.referenced_owned_ids
    .map((id) => ownedMap?.get(id))
    .filter((o): o is OwnedClothingRecord => Boolean(o));

  const isPositive =
    recommendation.feedback_status === 'liked' ||
    recommendation.feedback_status === 'saved';
  const isNegative =
    recommendation.feedback_status === 'disliked' ||
    recommendation.feedback_status === 'rejected';

  return (
    <Card className="border-[#E5E0D8] bg-white">
      <CardContent className="space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="outline" className="capitalize">
                {recommendation.recommendation_type.replace('_', ' ')}
              </Badge>
              {recommendation.category && (
                <Badge variant="taupe">{recommendation.category}</Badge>
              )}
              {recommendation.aesthetic && (
                <Badge variant="olive">{recommendation.aesthetic}</Badge>
              )}
              <Badge
                variant={
                  recommendation.confidence_level === 'high'
                    ? 'olive'
                    : recommendation.confidence_level === 'low'
                      ? 'danger'
                      : 'default'
                }
              >
                {recommendation.confidence_level} confidence
              </Badge>
            </div>
            <h3 className="font-editorial pt-1 text-xl text-[#1C1C1B]">
              {recommendation.title}
            </h3>
          </div>

          <div className="flex items-center gap-1.5">
            {recommendation.feedback_status !== 'none' && (
              <Badge variant={isPositive ? 'olive' : 'danger'}>
                {FEEDBACK_LABEL[recommendation.feedback_status]}
              </Badge>
            )}
            {onDeleted && (
              <button
                type="button"
                disabled={updating}
                onClick={handleDelete}
                className="rounded-lg p-1.5 text-[#78746C] hover:bg-[#FBECEB] hover:text-[#9B3B2E]"
                aria-label={`Delete recommendation ${recommendation.title}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Meta strip */}
        {(recommendation.occasion || recommendation.estimated_budget) && (
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#68645C]">
            {recommendation.occasion && (
              <span>
                <strong className="font-medium text-[#1C1C1B]">Occasion:</strong>{' '}
                {recommendation.occasion}
              </span>
            )}
            {recommendation.estimated_budget && (
              <span>
                <strong className="font-medium text-[#1C1C1B]">Budget Fit:</strong>{' '}
                {recommendation.estimated_budget}
              </span>
            )}
          </div>
        )}

        {/* Colour Swatches */}
        {recommendation.suggested_colours.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {recommendation.suggested_colours.map((colour) => (
              <span
                key={colour}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E0D8] bg-[#FAF8F4] px-2.5 py-0.5 text-[11px] text-[#1C1C1B]"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full border border-black/15"
                  style={{ backgroundColor: getColourSwatch(colour) }}
                />
                {colour}
              </span>
            ))}
          </div>
        )}

        {/* Explanation & Limitations */}
        <div className="space-y-2.5 text-sm leading-relaxed text-[#383836]">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#8C7E6E]">
              Why This Was Recommended
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-[#1C1C1B]">
              {recommendation.reasoning}
            </p>
          </div>

          {recommendation.pairing_notes && (
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#8C7E6E]">
                Pairing & Existing Pieces
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#4D4942]">
                {recommendation.pairing_notes}
              </p>
            </div>
          )}

          {recommendation.limitations && (
            <p className="rounded-xl border border-[#ECE7DE] bg-[#FAF8F4] px-3 py-2 text-[11px] leading-relaxed text-[#68645C]">
              <strong className="font-medium text-[#1C1C1B]">Note / Limitation:</strong>{' '}
              {recommendation.limitations.startsWith('visual_card:')
                ? 'Visual outfit reaction recorded from Discover My Style lookbook.'
                : recommendation.limitations}
            </p>
          )}
        </div>

        {/* Linked Saved Products & Owned Items */}
        {(refProducts.length > 0 || refOwned.length > 0) && (
          <div className="space-y-2 border-t border-[#ECE7DE] pt-3">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#78746C]">
              Referenced From Your Archive
            </p>
            <div className="flex flex-wrap gap-2">
              {refProducts.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center gap-2 rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] p-1.5 pr-3 text-xs"
                >
                  {p.display_image_url && (
                    <img
                      src={p.display_image_url}
                      alt={p.name}
                      className="h-9 w-7 rounded-md object-cover"
                    />
                  )}
                  <div>
                    <p className="font-medium text-[#1C1C1B]">{p.name}</p>
                    <p className="text-[10px] text-[#68645C]">
                      Discover ·{' '}
                      {p.price != null ? `${p.currency}${p.price}` : p.brand || p.platform}
                    </p>
                  </div>
                </div>
              ))}
              {refOwned.map((o) => (
                <div
                  key={o.id}
                  className="flex items-center gap-2 rounded-xl border border-[#55614C]/30 bg-[#EEF1EA]/60 p-1.5 pr-3 text-xs"
                >
                  {o.display_image_url && (
                    <img
                      src={o.display_image_url}
                      alt={o.name}
                      className="h-9 w-7 rounded-md object-cover"
                    />
                  )}
                  <div>
                    <p className="font-medium text-[#1C1C1B]">{o.name}</p>
                    <p className="text-[10px] text-[#55614C]">
                      Owned · {o.category} ({o.laundry_status})
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Saved Feedback Note */}
        {recommendation.feedback_note && !noteOpen && (
          <p className="text-xs italic text-[#68645C]">
            Your feedback note: &ldquo;{recommendation.feedback_note}&rdquo;
          </p>
        )}

        {noteOpen && (
          <div className="flex gap-2">
            <Input
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Optional note (e.g. Prefer olive over camel, avoid slim cuts)..."
              className="h-8 text-xs"
            />
            <Button
              type="button"
              size="sm"
              variant="dark"
              disabled={updating}
              onClick={() =>
                setFeedback(
                  recommendation.feedback_status === 'none'
                    ? 'liked'
                    : recommendation.feedback_status,
                  noteText.trim(),
                )
              }
            >
              <Check className="h-3.5 w-3.5" />
              Save Note
            </Button>
          </div>
        )}

        {/* Feedback Actions */}
        <div className="space-y-2.5 border-t border-[#ECE7DE] pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              <Button
                type="button"
                size="sm"
                variant={recommendation.feedback_status === 'liked' ? 'default' : 'outline'}
                disabled={updating}
                onClick={() => setFeedback('liked')}
              >
                <ThumbsUp className="h-3.5 w-3.5" />
                Like
              </Button>
              <Button
                type="button"
                size="sm"
                variant={recommendation.feedback_status === 'saved' ? 'dark' : 'outline'}
                disabled={updating}
                onClick={() => setFeedback('saved')}
              >
                <Bookmark className="h-3.5 w-3.5" />
                Save Style
              </Button>
              <Button
                type="button"
                size="sm"
                variant={recommendation.feedback_status === 'disliked' ? 'destructive' : 'outline'}
                disabled={updating}
                onClick={() => setFeedback('disliked')}
              >
                <ThumbsDown className="h-3.5 w-3.5" />
                Dislike
              </Button>
              <Button
                type="button"
                size="sm"
                variant={recommendation.feedback_status === 'rejected' ? 'destructive' : 'outline'}
                disabled={updating}
                onClick={() => setFeedback('rejected')}
              >
                <XCircle className="h-3.5 w-3.5" />
                Reject
              </Button>
            </div>

            <button
              type="button"
              onClick={() => setNoteOpen((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#68645C] hover:text-[#1C1C1B]"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              {noteOpen ? 'Hide Note' : 'Add Note'}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#78746C]">
            <div className="flex flex-wrap items-center gap-2">
              {isPositive && recommendation.aesthetic && (
                <button
                  type="button"
                  disabled={updating}
                  onClick={() => handleQuickProfileSync('prefer_aesthetic')}
                  className="font-medium text-[#55614C] hover:underline"
                >
                  + Pin &ldquo;{recommendation.aesthetic}&rdquo; to preferences
                </button>
              )}
              {isNegative && (
                <button
                  type="button"
                  disabled={updating}
                  onClick={() => handleQuickProfileSync('avoid_style')}
                  className="font-medium text-[#9B3B2E] hover:underline"
                >
                  + Add to Disliked Styles
                </button>
              )}
            </div>

            <Link
              href="/style-analysis?tab=style-profile"
              className="inline-flex items-center gap-1 font-medium text-[#55614C] hover:underline"
            >
              <SlidersHorizontal className="h-3 w-3" />
              Update Preferences
            </Link>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
