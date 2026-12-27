'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Eye,
  Info,
  Layers,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  ThumbsDown,
} from 'lucide-react';
import {
  StyleLookPreviewSvg,
  TermHelpInline,
} from '@/components/profile/BeginnerGlossaryAndExamples';
import { useToast } from '@/components/ToastProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  BEGINNER_FIT_CHOICES,
  getColourSwatch,
  MENSWEAR_COLOURS,
  VISUAL_DISCOVERY_LOOKBOOK,
} from '@/lib/constants';
import type {
  AppearanceAnalysisRecord,
  ProfileBundle,
  StyleDirectionRecord,
} from '@/lib/types';

interface StyleDirectionsPanelProps {
  directions: StyleDirectionRecord[];
  latestAnalysis: AppearanceAnalysisRecord | null;
  welcomeNote?: string;
  nextStepTip?: string;
  geminiConfigured?: boolean;
  requestingAlternatives?: boolean;
  onRequestAlternatives?: () => void;
  onDirectionUpdated: (
    updatedDirection: StyleDirectionRecord,
    updatedBundle: ProfileBundle,
    wasCombined?: boolean,
  ) => void;
  onAnalysisConfirmed: (updated: AppearanceAnalysisRecord) => void;
}

const REJECT_REASONS = [
  'Too formal for my daily life',
  'Colours feel unfamiliar',
  'Too loose or boxy for me',
  'Over my comfortable budget',
];

export function StyleDirectionsPanel({
  directions,
  latestAnalysis,
  welcomeNote,
  nextStepTip,
  geminiConfigured = false,
  requestingAlternatives = false,
  onRequestAlternatives,
  onDirectionUpdated,
  onAnalysisConfirmed,
}: StyleDirectionsPanelProps) {
  const { notify } = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [modifyId, setModifyId] = useState<string | null>(null);
  const [rejectId, setRejectId] = useState<string | null>(null);

  const [modifiedColours, setModifiedColours] = useState<string[]>([]);
  const [modifiedFit, setModifiedFit] = useState<string>('');
  const [feedbackNote, setFeedbackNote] = useState('');

  // Combine elements across 2–3 directions
  const [combineOpen, setCombineOpen] = useState(false);
  const [combineIds, setCombineIds] = useState<string[]>([]);
  const [combineTitle, setCombineTitle] = useState('');
  const [combineColours, setCombineColours] = useState<string[]>([]);
  const [combineFit, setCombineFit] = useState('');
  const [combineNote, setCombineNote] = useState('');
  const [combining, setCombining] = useState(false);

  const [confirmingPhotoNotes, setConfirmingPhotoNotes] = useState(false);
  const [photoCorrection, setPhotoCorrection] = useState(
    latestAnalysis?.owner_corrections ?? '',
  );

  if (directions.length === 0 && !latestAnalysis) {
    return null;
  }

  const startModify = (dir: StyleDirectionRecord) => {
    setRejectId(null);
    setModifyId((cur) => (cur === dir.id ? null : dir.id));
    setModifiedColours(
      dir.modified_colours.length > 0
        ? dir.modified_colours
        : dir.recommended_colours,
    );
    setModifiedFit(dir.modified_fit || dir.fit_suggestion);
    setFeedbackNote(dir.user_feedback_note || '');
  };

  const startReject = (dir: StyleDirectionRecord) => {
    setModifyId(null);
    setRejectId((cur) => (cur === dir.id ? null : dir.id));
    setFeedbackNote(dir.user_feedback_note || '');
  };

  const openCombineDrawer = () => {
    const firstTwo = directions.slice(0, 2);
    setCombineIds(firstTwo.map((d) => d.id));
    setCombineColours(
      Array.from(new Set(firstTwo.flatMap((d) => d.recommended_colours))).slice(0, 5),
    );
    setCombineFit(firstTwo[0]?.fit_suggestion ?? '');
    setCombineTitle('');
    setCombineNote('');
    setCombineOpen((v) => !v);
  };

  const submitAction = async (
    dir: StyleDirectionRecord,
    action: 'accept' | 'modify' | 'reject',
    customNote?: string,
  ) => {
    setBusyId(dir.id);
    try {
      const res = await fetch('/api/profile/discover-style', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          directionId: dir.id,
          action,
          feedbackNote: (customNote ?? feedbackNote).trim(),
          modifiedColours: action === 'modify' ? modifiedColours : undefined,
          modifiedFit: action === 'modify' ? modifiedFit : undefined,
          addDislikeNoteToProfile: action === 'reject',
        }),
      });
      const json = (await res.json()) as {
        direction?: StyleDirectionRecord;
        bundle?: ProfileBundle;
        error?: string;
      };
      if (!res.ok || !json.direction || !json.bundle) {
        throw new Error(json.error ?? 'Could not save decision.');
      }

      onDirectionUpdated(json.direction, json.bundle, false);
      setModifyId(null);
      setRejectId(null);
      setFeedbackNote('');

      notify(
        action === 'reject'
          ? `Noted "${dir.title}" is not for you — future AI suggestions will avoid this direction.`
          : `Confirmed "${dir.title}" into your Fashion Profile.`,
        'success',
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save feedback.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const submitCombine = async () => {
    if (combineIds.length < 2) {
      notify('Select at least 2 directions to combine.', 'info');
      return;
    }
    setCombining(true);
    try {
      const res = await fetch('/api/profile/discover-style', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          directionId: combineIds[0],
          action: 'combine',
          combineFromIds: combineIds,
          customTitle: combineTitle.trim() || undefined,
          modifiedColours: combineColours,
          modifiedFit: combineFit || undefined,
          feedbackNote: combineNote.trim(),
        }),
      });
      const json = (await res.json()) as {
        direction?: StyleDirectionRecord;
        bundle?: ProfileBundle;
        error?: string;
      };
      if (!res.ok || !json.direction || !json.bundle) {
        throw new Error(json.error ?? 'Could not combine directions.');
      }
      onDirectionUpdated(json.direction, json.bundle, true);
      setCombineOpen(false);
      notify(`Created custom combined style "${json.direction.title}" and saved to profile.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Combine failed.', 'error');
    } finally {
      setCombining(false);
    }
  };

  const handleConfirmPhotoObservations = async () => {
    if (!latestAnalysis) return;
    setConfirmingPhotoNotes(true);
    try {
      const res = await fetch('/api/ai/style-analysis', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          analysisId: latestAnalysis.id,
          owner_confirmed: true,
          owner_corrections: photoCorrection.trim(),
        }),
      });
      const json = (await res.json()) as {
        analysis?: AppearanceAnalysisRecord;
        error?: string;
      };
      if (!res.ok || !json.analysis) throw new Error(json.error ?? 'Confirmation failed');
      onAnalysisConfirmed(json.analysis);
      notify('Photo style observations confirmed in your profile.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save confirmation.', 'error');
    } finally {
      setConfirmingPhotoNotes(false);
    }
  };

  const resolveDirectionImage = (dir: StyleDirectionRecord): string | null => {
    if (dir.example_image_paths && dir.example_image_paths.length > 0) {
      return dir.example_image_paths[0];
    }
    const match = VISUAL_DISCOVERY_LOOKBOOK.find(
      (c) =>
        c.mappedAesthetic.toLowerCase() === dir.aesthetic.toLowerCase() ||
        c.styleTag.toLowerCase() === dir.aesthetic.toLowerCase(),
    );
    return match?.imageUrl ?? null;
  };

  return (
    <div className="space-y-6">
      {/* Stylist Welcome Note & Cautious Photo Observations */}
      {(welcomeNote || latestAnalysis) && (
        <Card className="border-[#E4DACD] bg-[#FAF8F4]">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#55614C]">
                <Eye className="h-4 w-4" />
                <span className="text-[11px] font-medium uppercase tracking-[0.2em]">
                  Stylist Notes &amp; Gentle Observations
                </span>
              </div>
              {latestAnalysis && (
                <Badge variant={latestAnalysis.owner_confirmed ? 'olive' : 'taupe'}>
                  {latestAnalysis.owner_confirmed ? 'Confirmed by You' : 'AI Draft Observation'}
                </Badge>
              )}
            </div>
            {welcomeNote && (
              <p className="pt-1 text-sm leading-relaxed text-[#1C1C1B]">{welcomeNote}</p>
            )}
          </CardHeader>

          {latestAnalysis && (
            <CardContent className="space-y-3 border-t border-[#ECE7DE] pt-4">
              <div className="grid gap-3 md:grid-cols-3">
                <div className="rounded-xl border border-[#E5E0D8] bg-white p-3">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[#8C7E6E]">
                    Visible Clothing Cues
                  </p>
                  <ul className="mt-1.5 space-y-1 text-xs text-[#383836]">
                    {latestAnalysis.visible_clothing_preferences.length > 0 ? (
                      latestAnalysis.visible_clothing_preferences.map((item, idx) => (
                        <li key={idx}>• {item}</li>
                      ))
                    ) : (
                      <li>• Clean everyday foundation</li>
                    )}
                  </ul>
                </div>

                <div className="rounded-xl border border-[#E5E0D8] bg-white p-3">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[#8C7E6E]">
                    Colour &amp; Light Cues
                  </p>
                  <ul className="mt-1.5 space-y-1 text-xs text-[#383836]">
                    {latestAnalysis.general_appearance_observations.map((item, idx) => (
                      <li key={idx}>• {item}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-[#E5E0D8] bg-white p-3">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[#8C7E6E]">
                    Fit &amp; Proportion Notes
                  </p>
                  <ul className="mt-1.5 space-y-1 text-xs text-[#383836]">
                    {latestAnalysis.visible_proportions.map((item, idx) => (
                      <li key={idx}>• {item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <p className="flex items-start gap-2 rounded-xl bg-white px-3 py-2 text-[11px] text-[#68645C]">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8C7E6E]" />
                <span>
                  {latestAnalysis.limitations ||
                    'Observations stay gentle and interpretive — exact body measurements and clothing sizes are never guessed from photos.'}
                </span>
              </p>

              {!latestAnalysis.owner_confirmed && (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <Input
                    value={photoCorrection}
                    onChange={(e) => setPhotoCorrection(e.target.value)}
                    placeholder="Optional correction or note (e.g. 'Feels accurate, prefer looser shirts')"
                    className="h-8 bg-white text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="default"
                    disabled={confirmingPhotoNotes}
                    onClick={handleConfirmPhotoObservations}
                    className="shrink-0"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {confirmingPhotoNotes ? 'Saving...' : 'Confirm Photo Notes'}
                  </Button>
                </div>
              )}
            </CardContent>
          )}
        </Card>
      )}

      {/* 2–3 Personal Style Directions */}
      {directions.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#8C7E6E]">
                Personalized Style Directions
              </p>
              <h2 className="font-editorial text-2xl text-[#1C1C1B]">
                Choose, Customize, Combine, or Request Alternatives
              </h2>
              <p className="mt-1 text-xs text-[#68645C]">
                AI suggestions stay separate until you accept or combine them. Practical trade-offs
                are shown candidly alongside benefits.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {directions.length >= 2 && (
                <Button type="button" variant="outline" size="sm" onClick={openCombineDrawer}>
                  <Layers className="h-3.5 w-3.5" />
                  Combine Elements
                </Button>
              )}
              {onRequestAlternatives && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={requestingAlternatives || !geminiConfigured}
                  onClick={onRequestAlternatives}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${requestingAlternatives ? 'animate-spin' : ''}`} />
                  {requestingAlternatives ? 'Finding Alternatives...' : 'Request Alternatives'}
                </Button>
              )}
              {nextStepTip && <Badge variant="olive">{nextStepTip}</Badge>}
            </div>
          </div>

          {/* Combine Elements Drawer */}
          {combineOpen && (
            <Card className="border-[#55614C]/40 bg-[#FAFDF8]">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg">
                  Combine Favourite Elements Into Your Own Style Blend
                </CardTitle>
                <CardDescription className="text-xs">
                  Pick 2 or more directions below, select which colours &amp; comfort fit to merge,
                  and save directly into your confirmed profile.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="flex flex-wrap gap-2">
                  {directions.map((d) => {
                    const active = combineIds.includes(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() =>
                          setCombineIds((prev) =>
                            prev.includes(d.id)
                              ? prev.filter((x) => x !== d.id)
                              : [...prev, d.id].slice(0, 3),
                          )
                        }
                        className={`rounded-full border px-3 py-1.5 font-medium ${
                          active
                            ? 'border-[#1C1C1B] bg-[#1C1C1B] text-[#F8F6F1]'
                            : 'border-[#E5E0D8] bg-white text-[#1C1C1B]'
                        }`}
                      >
                        {active ? '✓ ' : ''}
                        {d.title}
                      </button>
                    );
                  })}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="combine-title">Custom blend name (optional)</Label>
                    <Input
                      id="combine-title"
                      value={combineTitle}
                      onChange={(e) => setCombineTitle(e.target.value)}
                      placeholder="e.g. Relaxed Campus Neutrals"
                      className="h-8 bg-white text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Comfort fit to keep</Label>
                    <Select value={combineFit} onValueChange={setCombineFit}>
                      <SelectTrigger className="h-8 bg-white text-xs">
                        <SelectValue placeholder="Choose fit" />
                      </SelectTrigger>
                      <SelectContent>
                        {BEGINNER_FIT_CHOICES.map((f) => (
                          <SelectItem key={f.id} value={f.mappedFit}>
                            {f.everydayTitle} ({f.mappedFit})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Colours to include:</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {Array.from(
                      new Set([
                        ...directions
                          .filter((d) => combineIds.includes(d.id))
                          .flatMap((d) => d.recommended_colours),
                        ...MENSWEAR_COLOURS.slice(0, 6).map((c) => c.name),
                      ]),
                    ).map((c) => {
                      const picked = combineColours.includes(c);
                      return (
                        <button
                          key={c}
                          type="button"
                          onClick={() =>
                            setCombineColours((prev) =>
                              prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c],
                            )
                          }
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] ${
                            picked
                              ? 'border-[#55614C] bg-[#55614C] text-white'
                              : 'border-[#E5E0D8] bg-white text-[#1C1C1B]'
                          }`}
                        >
                          {c}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    value={combineNote}
                    onChange={(e) => setCombineNote(e.target.value)}
                    placeholder="What do you like about this mix?"
                    className="h-8 bg-white text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="dark"
                    disabled={combining || combineIds.length < 2}
                    onClick={submitCombine}
                    className="shrink-0"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {combining ? 'Combining...' : 'Save Combined Style'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          <div className="grid gap-5 lg:grid-cols-3">
            {directions.map((dir) => {
              const isAccepted =
                dir.status === 'accepted' ||
                dir.status === 'modified' ||
                dir.status === 'combined';
              const isRejected = dir.status === 'rejected';
              const busy = busyId === dir.id;
              const palette =
                dir.modified_colours.length > 0
                  ? dir.modified_colours
                  : dir.recommended_colours;
              const lookPhotoUrl = resolveDirectionImage(dir);

              return (
                <Card
                  key={dir.id}
                  className={`flex flex-col justify-between overflow-hidden transition ${
                    isAccepted
                      ? 'border-[#55614C] bg-[#FAFDF8]'
                      : isRejected
                        ? 'border-[#E7CFC3] bg-[#FDF8F7] opacity-80'
                        : 'border-[#E5E0D8] bg-white'
                  }`}
                >
                  <div>
                    {lookPhotoUrl && (
                      <div className="relative aspect-[4/3] w-full bg-[#EFEAE0]">
                        <img
                          src={lookPhotoUrl}
                          alt={`${dir.title} visual outfit example`}
                          className="h-full w-full object-cover object-top"
                        />
                        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                          <Badge
                            variant={
                              isAccepted ? 'olive' : isRejected ? 'danger' : 'taupe'
                            }
                            className="shadow-sm"
                          >
                            {dir.status === 'accepted'
                              ? 'Confirmed in Profile'
                              : dir.status === 'modified'
                                ? 'Customized & Confirmed'
                                : dir.status === 'combined'
                                  ? 'Combined & Confirmed'
                                  : dir.status === 'rejected'
                                    ? 'Marked Not For Me'
                                    : 'AI Suggestion'}
                          </Badge>
                        </div>
                      </div>
                    )}

                    <CardHeader className="space-y-2 pb-3">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        {!lookPhotoUrl && (
                          <Badge
                            variant={
                              isAccepted ? 'olive' : isRejected ? 'danger' : 'taupe'
                            }
                          >
                            {dir.status === 'accepted'
                              ? 'Confirmed in Profile'
                              : dir.status === 'modified'
                                ? 'Customized & Confirmed'
                                : dir.status === 'combined'
                                  ? 'Combined & Confirmed'
                                  : dir.status === 'rejected'
                                    ? 'Marked Not For Me'
                                    : 'AI Suggestion'}
                          </Badge>
                        )}
                        {dir.aesthetic && <Badge variant="outline">{dir.aesthetic}</Badge>}
                      </div>

                      <div className="flex items-start gap-3 pt-1">
                        <StyleLookPreviewSvg palette={palette} />
                        <div>
                          <CardTitle className="font-editorial text-xl text-[#1C1C1B]">
                            {dir.title}
                          </CardTitle>
                          <CardDescription className="mt-1 text-xs leading-relaxed text-[#383836]">
                            {dir.plain_english_summary}
                          </CardDescription>
                        </div>
                      </div>

                      {dir.aesthetic && <TermHelpInline term={dir.aesthetic} />}
                    </CardHeader>

                    <CardContent className="space-y-4 text-xs">
                      {dir.jargon_explained && (
                        <div className="rounded-xl bg-[#FAF8F4] p-2.5 text-[11px] leading-relaxed text-[#68645C]">
                          <strong className="text-[#1C1C1B]">Plain-English guide: </strong>
                          {dir.jargon_explained}
                        </div>
                      )}

                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8C7E6E]">
                          Why This Fits You
                        </p>
                        <p className="mt-1 leading-relaxed text-[#383836]">
                          {dir.why_it_fits_you}
                        </p>
                      </div>

                      {/* Practical Considerations / Disadvantages */}
                      {dir.practical_considerations && dir.practical_considerations.length > 0 && (
                        <div className="rounded-xl border border-[#ECE7DE] bg-[#FAF7F0] p-2.5">
                          <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#7D6652]">
                            <AlertCircle className="h-3 w-3" />
                            Things to Keep in Mind (Trade-offs)
                          </p>
                          <ul className="mt-1 space-y-0.5 text-[11px] text-[#4D4942]">
                            {dir.practical_considerations.map((note, idx) => (
                              <li key={idx}>• {note}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Colours */}
                      <div className="space-y-1.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8C7E6E]">
                          Suggested Colours
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {palette.map((c) => (
                            <span
                              key={c}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E0D8] bg-white px-2.5 py-0.5 text-[11px] text-[#1C1C1B]"
                            >
                              <span
                                className="h-2.5 w-2.5 rounded-full border border-black/15"
                                style={{ backgroundColor: getColourSwatch(c) }}
                              />
                              {c}
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Example Outfits */}
                      {dir.example_outfits.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8C7E6E]">
                            Example Everyday Outfits
                          </p>
                          <div className="space-y-2">
                            {dir.example_outfits.slice(0, 2).map((outfit, idx) => (
                              <div
                                key={idx}
                                className="rounded-xl border border-[#ECE7DE] bg-[#FAF8F4] p-2.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <p className="font-semibold text-[#1C1C1B]">
                                    {outfit.outfit_name}
                                  </p>
                                  {outfit.occasion && (
                                    <span className="text-[10px] text-[#55614C]">
                                      {outfit.occasion}
                                    </span>
                                  )}
                                </div>
                                <p className="mt-1 text-[11px] text-[#383836]">
                                  <strong>Wear:</strong> {outfit.top} · {outfit.bottom} ·{' '}
                                  {outfit.footwear}
                                  {outfit.layer_or_accessory
                                    ? ` · ${outfit.layer_or_accessory}`
                                    : ''}
                                </p>
                                <p className="mt-0.5 text-[11px] text-[#68645C]">
                                  {outfit.why_it_works}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Starter pieces & Budget */}
                      <div className="space-y-1">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8C7E6E]">
                          Easy Starter Categories &amp; Pieces
                        </p>
                        <ul className="space-y-0.5 text-[11px] text-[#383836]">
                          {dir.starter_pieces.map((p, idx) => (
                            <li key={idx}>• {p}</li>
                          ))}
                        </ul>
                        {dir.estimated_budget_note && (
                          <p className="pt-1 text-[11px] text-[#55614C]">
                            <strong>Budget fit:</strong> {dir.estimated_budget_note}
                          </p>
                        )}
                      </div>

                      {dir.user_feedback_note && modifyId !== dir.id && rejectId !== dir.id && (
                        <p className="rounded-lg bg-[#F4EFE8] px-2.5 py-1.5 text-[11px] italic text-[#4D4942]">
                          Your feedback: &ldquo;{dir.user_feedback_note}&rdquo;
                        </p>
                      )}

                      {/* Inline Customize Form */}
                      {modifyId === dir.id && (
                        <div className="space-y-3 rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] p-3">
                          <Label className="text-xs">Pick which colours you want to keep:</Label>
                          <div className="flex flex-wrap gap-1.5">
                            {Array.from(
                              new Set([
                                ...dir.recommended_colours,
                                ...MENSWEAR_COLOURS.slice(0, 6).map((c) => c.name),
                              ]),
                            ).map((c) => {
                              const picked = modifiedColours.includes(c);
                              return (
                                <button
                                  key={c}
                                  type="button"
                                  onClick={() =>
                                    setModifiedColours((prev) =>
                                      prev.includes(c)
                                        ? prev.filter((x) => x !== c)
                                        : [...prev, c],
                                    )
                                  }
                                  className={`rounded-full border px-2.5 py-0.5 text-[11px] ${
                                    picked
                                      ? 'border-[#1C1C1B] bg-[#1C1C1B] text-white'
                                      : 'border-[#E5E0D8] bg-white text-[#1C1C1B]'
                                  }`}
                                >
                                  {c}
                                </button>
                              );
                            })}
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Preferred comfort fit:</Label>
                            <Select value={modifiedFit} onValueChange={setModifiedFit}>
                              <SelectTrigger className="h-8 bg-white text-xs">
                                <SelectValue placeholder="Choose comfort fit" />
                              </SelectTrigger>
                              <SelectContent>
                                {BEGINNER_FIT_CHOICES.map((f) => (
                                  <SelectItem key={f.id} value={f.mappedFit}>
                                    {f.everydayTitle} ({f.mappedFit})
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <Input
                            value={feedbackNote}
                            onChange={(e) => setFeedbackNote(e.target.value)}
                            placeholder="Tell AI what to adjust (e.g. 'Prefer sneakers over loafers')..."
                            className="h-8 bg-white text-xs"
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="dark"
                            disabled={busy}
                            onClick={() => submitAction(dir, 'modify')}
                            className="w-full"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Save Custom Version to Profile
                          </Button>
                        </div>
                      )}

                      {/* Inline Reject Reason Form */}
                      {rejectId === dir.id && (
                        <div className="space-y-2.5 rounded-xl border border-[#E7CFC3] bg-[#FDF8F7] p-3">
                          <Label className="text-xs text-[#7D2F27]">
                            Why isn&apos;t this for you? (Helps future suggestions improve)
                          </Label>
                          <div className="flex flex-wrap gap-1.5">
                            {REJECT_REASONS.map((r) => (
                              <button
                                key={r}
                                type="button"
                                onClick={() => setFeedbackNote(r)}
                                className={`rounded-full border px-2.5 py-0.5 text-[11px] ${
                                  feedbackNote === r
                                    ? 'border-[#9B3B32] bg-[#9B3B32] text-white'
                                    : 'border-[#E7CFC3] bg-white text-[#7D2F27]'
                                }`}
                              >
                                {r}
                              </button>
                            ))}
                          </div>
                          <Input
                            value={feedbackNote}
                            onChange={(e) => setFeedbackNote(e.target.value)}
                            placeholder="Optional note..."
                            className="h-8 bg-white text-xs"
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            disabled={busy}
                            onClick={() => submitAction(dir, 'reject')}
                            className="w-full"
                          >
                            Confirm Not For Me
                          </Button>
                        </div>
                      )}
                    </CardContent>
                  </div>

                  {/* Card Footer Feedback Actions */}
                  <div className="flex flex-wrap gap-1.5 border-t border-[#ECE7DE] p-4">
                    <Button
                      type="button"
                      size="sm"
                      variant={dir.status === 'accepted' ? 'default' : 'dark'}
                      disabled={busy}
                      onClick={() => submitAction(dir, 'accept', '')}
                      className="flex-1"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {dir.status === 'accepted' ? 'Accepted' : 'Accept & Add'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => startModify(dir)}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      Modify
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => startReject(dir)}
                    >
                      <ThumbsDown className="h-3.5 w-3.5 text-[#9B3B32]" />
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
