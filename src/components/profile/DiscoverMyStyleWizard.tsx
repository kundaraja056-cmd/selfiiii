'use client';

import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  FashionGlossaryDialog,
  FitSilhouetteSvg,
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
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  BEGINNER_AVOID_CHOICES,
  BEGINNER_BUDGET_TIERS,
  BEGINNER_FIT_CHOICES,
  BEGINNER_IMPRESSION_CHOICES,
  BEGINNER_OCCASION_CHOICES,
  COLOUR_ROLE_HINTS,
  CURRENCIES,
  MENSWEAR_COLOURS,
  PROFILE_PHOTO_TYPES,
} from '@/lib/constants';
import { formatNumberIN } from '@/lib/utils';
import type {
  AppearanceAnalysisRecord,
  BeginnerOnboardingAnswers,
  ProfileBundle,
  ProfilePhotoRecord,
  ProfileRecord,
  StyleDirectionRecord,
} from '@/lib/types';
import { uploadPrivateImageFile } from '@/lib/uploadHelper';

interface DiscoverMyStyleWizardProps {
  geminiConfigured: boolean;
  geminiModel: string;
  initialProfile: ProfileRecord | null;
  photos: ProfilePhotoRecord[];
  onPhotoUploaded: (photo: ProfilePhotoRecord) => void;
  onConsentChanged: (sharePhotos: boolean) => void;
  onDiscoveryCompleted: (payload: {
    directions: StyleDirectionRecord[];
    savedAnalysis: AppearanceAnalysisRecord | null;
    bundle: ProfileBundle;
    welcomeNote: string;
    nextStepTip: string;
  }) => void;
}

const STEPS = [
  { key: 'lifestyle', label: '1. Daily Life' },
  { key: 'comfort', label: '2. Fit & Feel' },
  { key: 'colours', label: '3. Colours & Dislikes' },
  { key: 'impression', label: '4. Your Vibe' },
  { key: 'budget', label: '5. Budget' },
  { key: 'photos', label: '6. Optional Photos' },
] as const;

export function DiscoverMyStyleWizard({
  geminiConfigured,
  geminiModel,
  initialProfile,
  photos,
  onPhotoUploaded,
  onConsentChanged,
  onDiscoveryCompleted,
}: DiscoverMyStyleWizardProps) {
  const { notify } = useToast();
  const savedAnswers = initialProfile?.onboarding_answers;

  const [stepIndex, setStepIndex] = useState(0);
  const [occasions, setOccasions] = useState<string[]>(
    savedAnswers?.occasions ?? initialProfile?.preferred_occasions ?? [],
  );
  const [dailyLifestyleNote, setDailyLifestyleNote] = useState(
    savedAnswers?.daily_lifestyle_note ?? initialProfile?.style_notes ?? '',
  );
  const [fitFeels, setFitFeels] = useState<string[]>(
    savedAnswers?.fit_feels ?? initialProfile?.fit_preferences ?? [],
  );
  const [likedColours, setLikedColours] = useState<string[]>(
    savedAnswers?.liked_colours ?? initialProfile?.preferred_colours ?? [],
  );
  const [dislikedItems, setDislikedItems] = useState<string[]>(
    savedAnswers?.disliked_colours_or_styles ?? initialProfile?.disliked_styles ?? [],
  );
  const [customDislike, setCustomDislike] = useState('');
  const [impressionGoals, setImpressionGoals] = useState<string[]>(
    savedAnswers?.impression_goals ?? [],
  );

  const [currency, setCurrency] = useState(
    initialProfile?.shopping_budget_currency ?? '₹',
  );
  const [budgetTier, setBudgetTier] = useState(savedAnswers?.budget_tier ?? '');
  const [budgetMaxItem, setBudgetMaxItem] = useState(
    initialProfile?.shopping_budget_max_item != null
      ? String(initialProfile.shopping_budget_max_item)
      : '',
  );
  const [budgetMonthly, setBudgetMonthly] = useState(
    initialProfile?.shopping_budget_monthly != null
      ? String(initialProfile.shopping_budget_monthly)
      : '',
  );

  const [sharePhotosWithAi, setSharePhotosWithAi] = useState(
    initialProfile?.privacy_settings?.share_photos_with_ai ?? false,
  );
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<string[]>(() =>
    photos.slice(0, 2).map((p) => p.id),
  );
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [skippedQuestions, setSkippedQuestions] = useState<string[]>(
    savedAnswers?.skipped_questions ?? [],
  );
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const uploadRef = useRef<HTMLInputElement>(null);

  const toggleItem = (
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    val: string,
  ) => {
    setter((prev) =>
      prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val],
    );
  };

  const handleSelectBudgetTier = (tierId: string) => {
    setBudgetTier(tierId);
    const found = BEGINNER_BUDGET_TIERS.find((t) => t.id === tierId);
    if (!found) return;
    const maxVal = found.maxPerItemByCurrency[currency];
    const monthlyVal = found.monthlyByCurrency[currency];
    setBudgetMaxItem(maxVal != null ? String(maxVal) : '');
    setBudgetMonthly(monthlyVal != null ? String(monthlyVal) : '');
  };

  const handleToggleConsent = async (checked: boolean) => {
    setSharePhotosWithAi(checked);
    onConsentChanged(checked);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          privacy_settings: { share_photos_with_ai: checked },
        }),
      });
      if (!res.ok) throw new Error('Update failed');
    } catch {
      setSharePhotosWithAi(!checked);
      onConsentChanged(!checked);
      notify('Could not update photo privacy setting.', 'error');
    }
  };

  const handleQuickPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const { storage_path } = await uploadPrivateImageFile(file, 'profile');
      const res = await fetch('/api/profile/photos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          photo_type: 'full_body',
          storage_path,
          caption: 'Uploaded during Discover My Style',
        }),
      });
      const json = (await res.json()) as { photo?: ProfilePhotoRecord; error?: string };
      if (!res.ok || !json.photo) throw new Error(json.error ?? 'Upload failed');
      onPhotoUploaded(json.photo);
      setSelectedPhotoIds((prev) => Array.from(new Set([json.photo!.id, ...prev])).slice(0, 4));
      notify('Private reference photo added.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Photo upload failed.', 'error');
    } finally {
      setUploadingPhoto(false);
      if (uploadRef.current) uploadRef.current.value = '';
    }
  };

  const skipStep = (stepKey: string) => {
    setSkippedQuestions((prev) =>
      prev.includes(stepKey) ? prev : [...prev, stepKey],
    );
    if (stepIndex < STEPS.length - 1) {
      setStepIndex((i) => i + 1);
    }
  };

  const submitDiscovery = async (skipToAi: boolean) => {
    setError(null);
    if (!geminiConfigured) {
      setError(
        'GEMINI_API_KEY is not configured on the server yet. You can still fill any optional answers below manually.',
      );
      return;
    }

    const usePhotos = sharePhotosWithAi && selectedPhotoIds.length > 0 && !skipToAi;
    const answers: BeginnerOnboardingAnswers = {
      occasions,
      fit_feels: fitFeels,
      liked_colours: likedColours,
      disliked_colours_or_styles: dislikedItems,
      impression_goals: impressionGoals,
      budget_tier: budgetTier,
      daily_lifestyle_note: dailyLifestyleNote.trim(),
      skipped_questions: skipToAi
        ? STEPS.map((s) => s.key)
        : skippedQuestions,
    };

    const parsedMax = budgetMaxItem.trim() ? Number(budgetMaxItem) : null;
    const parsedMonthly = budgetMonthly.trim() ? Number(budgetMonthly) : null;

    setGenerating(true);
    try {
      const res = await fetch('/api/profile/discover-style', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          onboardingAnswers: answers,
          budgetCurrency: currency,
          budgetMaxItem:
            parsedMax !== null && !Number.isNaN(parsedMax) ? parsedMax : null,
          budgetMonthly:
            parsedMonthly !== null && !Number.isNaN(parsedMonthly) ? parsedMonthly : null,
          usePhotos,
          photoIds: usePhotos ? selectedPhotoIds : [],
          skipToAi,
          saveAnswersToProfile: true,
        }),
      });
      const json = (await res.json()) as {
        discovery?: { welcome_note: string; next_step_tip: string };
        directions?: StyleDirectionRecord[];
        savedAnalysis?: AppearanceAnalysisRecord | null;
        bundle?: ProfileBundle;
        error?: string;
      };
      if (!res.ok || !json.directions || !json.bundle) {
        throw new Error(json.error ?? 'Could not generate style directions.');
      }

      onDiscoveryCompleted({
        directions: json.directions,
        savedAnalysis: json.savedAnalysis ?? null,
        bundle: json.bundle,
        welcomeNote: json.discovery?.welcome_note ?? '',
        nextStepTip: json.discovery?.next_step_tip ?? '',
      });
      notify(
        `Created ${json.directions.length} personal style directions for you to review.`,
        'success',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to run style discovery.';
      setError(msg);
      notify(msg, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const currentStep = STEPS[stepIndex];

  return (
    <Card className="border-[#55614C]/35 bg-gradient-to-br from-[#FAF8F4] to-white shadow-sm">
      <CardHeader className="space-y-3 border-b border-[#ECE7DE] pb-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[#55614C]">
            <Sparkles className="h-4 w-4" />
            <span className="text-[11px] font-medium uppercase tracking-[0.22em]">
              Guided Onboarding · Discover My Style
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <FashionGlossaryDialog triggerLabel="Explain Fashion Terms" variant="outline" />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={generating || !geminiConfigured}
              onClick={() => submitDiscovery(true)}
            >
              <Wand2 className="h-3.5 w-3.5" />
              Skip Questions &amp; Let AI Suggest
            </Button>
          </div>
        </div>

        <div>
          <CardTitle className="font-editorial text-2xl text-[#1C1C1B]">
            Your Personal Style Guide — Step by Step
          </CardTitle>
          <CardDescription className="mt-1 text-sm text-[#68645C]">
            Answer only what feels obvious today. Every question is optional — if you&apos;re unsure,
            skip it and AI will suggest easy starting ideas for you to accept or tweak.
          </CardDescription>
        </div>

        {/* Clickable progress steps */}
        <div className="flex flex-wrap gap-1.5 pt-1" role="tablist" aria-label="Style discovery steps">
          {STEPS.map((s, idx) => {
            const active = idx === stepIndex;
            const skipped = skippedQuestions.includes(s.key);
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => setStepIndex(idx)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                  active
                    ? 'border-[#1C1C1B] bg-[#1C1C1B] text-[#F8F6F1]'
                    : skipped
                      ? 'border-[#E4DACD] bg-[#F4EFE8] text-[#7D6652]'
                      : 'border-[#E5E0D8] bg-white text-[#4D4942] hover:bg-[#EFEAE0]'
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </div>
      </CardHeader>

      <CardContent className="space-y-6 pt-6">
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-[#C87D72] bg-[#FBECEB] px-4 py-3 text-xs text-[#7D2F27]"
          >
            {error}
          </div>
        )}

        {/* STEP 1: LIFESTYLE & OCCASIONS */}
        {currentStep.key === 'lifestyle' && (
          <div className="space-y-5">
            <div>
              <h3 className="font-editorial text-xl text-[#1C1C1B]">
                Where do you usually spend your week?
              </h3>
              <p className="mt-1 text-xs text-[#68645C]">
                Pick any places or moments you want to feel comfortable and confident for (all
                optional).
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {BEGINNER_OCCASION_CHOICES.map((choice) => {
                const selected = occasions.includes(choice.mappedOccasion);
                return (
                  <button
                    key={choice.id}
                    type="button"
                    onClick={() => toggleItem(setOccasions, choice.mappedOccasion)}
                    className={`flex items-start justify-between gap-3 rounded-2xl border p-3.5 text-left transition ${
                      selected
                        ? 'border-[#55614C] bg-[#EEF1EB]/75'
                        : 'border-[#E5E0D8] bg-white hover:bg-[#FAF8F4]'
                    }`}
                  >
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-[#1C1C1B]">{choice.label}</p>
                      <p className="text-xs text-[#68645C]">{choice.hint}</p>
                    </div>
                    {selected && <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#55614C]" />}
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wiz-lifestyle-note">
                Anything about your weather or daily routine? (optional)
              </Label>
              <Textarea
                id="wiz-lifestyle-note"
                rows={2}
                value={dailyLifestyleNote}
                onChange={(e) => setDailyLifestyleNote(e.target.value)}
                placeholder="e.g. Hot weather at college, lots of walking, prefer breathable cotton over heavy jackets"
              />
            </div>
          </div>
        )}

        {/* STEP 2: COMFORT & FIT VISUALS */}
        {currentStep.key === 'comfort' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-editorial text-xl text-[#1C1C1B]">
                  How do you want clothes to feel on your body?
                </h3>
                <p className="mt-1 text-xs text-[#68645C]">
                  No measuring tape required — choose the feel and outline that sounds nicest to wear
                  all day.
                </p>
              </div>
              <FashionGlossaryDialog
                triggerLabel="Compare Fits Visually"
                initialFilter="Garment & Fit Term"
              />
            </div>

            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {BEGINNER_FIT_CHOICES.map((fit) => {
                const selected = fitFeels.includes(fit.mappedFit);
                return (
                  <button
                    key={fit.id}
                    type="button"
                    onClick={() => toggleItem(setFitFeels, fit.mappedFit)}
                    className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition ${
                      selected
                        ? 'border-[#1C1C1B] bg-[#F4EFE8]'
                        : 'border-[#E5E0D8] bg-white hover:bg-[#FAF8F4]'
                    }`}
                  >
                    <FitSilhouetteSvg variant={fit.id} className="h-16 w-12 shrink-0" />
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-start justify-between gap-1">
                        <p className="text-xs font-semibold text-[#1C1C1B]">
                          {fit.everydayTitle}
                        </p>
                        {selected && <Check className="h-3.5 w-3.5 shrink-0 text-[#55614C]" />}
                      </div>
                      <p className="text-[11px] leading-snug text-[#68645C]">
                        {fit.feelDescription}
                      </p>
                      <Badge variant="taupe" className="text-[10px]">
                        Called: {fit.mappedFit}
                      </Badge>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 3: COLOURS & DISLIKES */}
        {currentStep.key === 'colours' && (
          <div className="space-y-6">
            <div>
              <h3 className="font-editorial text-xl text-[#1C1C1B]">
                Which colours feel comfortable — and what would you rather avoid?
              </h3>
              <p className="mt-1 text-xs text-[#68645C]">
                Even picking 1 or 2 safe colours (or skipping completely) gives AI enough signal to
                build flattering combinations around your comfort zone.
              </p>
            </div>

            <div className="space-y-2.5">
              <Label>Colours I don&apos;t mind wearing (optional)</Label>
              <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
                {MENSWEAR_COLOURS.map((c) => {
                  const active = likedColours.includes(c.name);
                  return (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => toggleItem(setLikedColours, c.name)}
                      className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition ${
                        active
                          ? 'border-[#1C1C1B] bg-[#1C1C1B] text-[#F8F6F1]'
                          : 'border-[#E5E0D8] bg-white text-[#1C1C1B] hover:bg-[#FAF8F4]'
                      }`}
                    >
                      <span
                        className="mt-0.5 h-4 w-4 shrink-0 rounded-full border border-black/20"
                        style={{ backgroundColor: c.hex }}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-medium">{c.name}</p>
                        <p
                          className={`text-[10px] leading-tight ${
                            active ? 'text-[#E5E0D8]' : 'text-[#78746C]'
                          }`}
                        >
                          {COLOUR_ROLE_HINTS[c.name] ?? 'Versatile everyday tone'}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5 border-t border-[#ECE7DE] pt-5">
              <Label>Anything you dislike or definitely don&apos;t want to wear? (optional)</Label>
              <div className="flex flex-wrap gap-2">
                {BEGINNER_AVOID_CHOICES.map((avoid) => {
                  const active = dislikedItems.includes(avoid);
                  return (
                    <button
                      key={avoid}
                      type="button"
                      onClick={() => toggleItem(setDislikedItems, avoid)}
                      className={`rounded-full border px-3 py-1.5 text-xs transition ${
                        active
                          ? 'border-[#9B3B32] bg-[#F9EAE8] font-medium text-[#7D2F27]'
                          : 'border-[#E5E0D8] bg-white text-[#4D4942] hover:bg-[#FAF8F4]'
                      }`}
                    >
                      {avoid}
                    </button>
                  );
                })}
              </div>
              <div className="flex max-w-md gap-2 pt-1">
                <Input
                  value={customDislike}
                  onChange={(e) => setCustomDislike(e.target.value)}
                  placeholder="Add anything else you dislike (e.g. yellow, turtlenecks)..."
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const clean = customDislike.trim();
                      if (clean && !dislikedItems.includes(clean)) {
                        setDislikedItems((p) => [...p, clean]);
                      }
                      setCustomDislike('');
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const clean = customDislike.trim();
                    if (clean && !dislikedItems.includes(clean)) {
                      setDislikedItems((p) => [...p, clean]);
                    }
                    setCustomDislike('');
                  }}
                >
                  Add
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: WHAT OUTFITS SHOULD COMMUNICATE */}
        {currentStep.key === 'impression' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-editorial text-xl text-[#1C1C1B]">
                  How do you want to come across when people see you?
                </h3>
                <p className="mt-1 text-xs text-[#68645C]">
                  Forget fashion labels — just pick the impression that feels most like you on a
                  good day.
                </p>
              </div>
              <FashionGlossaryDialog
                triggerLabel="See Style Examples"
                initialFilter="Style Direction"
              />
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              {BEGINNER_IMPRESSION_CHOICES.map((imp) => {
                const selected = impressionGoals.includes(imp.label);
                return (
                  <button
                    key={imp.id}
                    type="button"
                    onClick={() => toggleItem(setImpressionGoals, imp.label)}
                    className={`space-y-1.5 rounded-2xl border p-4 text-left transition ${
                      selected
                        ? 'border-[#55614C] bg-[#EEF1EB]/75'
                        : 'border-[#E5E0D8] bg-white hover:bg-[#FAF8F4]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#1C1C1B]">{imp.label}</p>
                      {selected && <Check className="h-4 w-4 text-[#55614C]" />}
                    </div>
                    <p className="text-xs leading-relaxed text-[#4D4942]">
                      {imp.plainDescription}
                    </p>
                    <p className="rounded-lg bg-[#FAF8F4] px-2.5 py-1.5 text-[11px] text-[#68645C]">
                      <strong className="text-[#1C1C1B]">Looks like:</strong> {imp.examplePieces}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 5: BUDGET */}
        {currentStep.key === 'budget' && (
          <div className="space-y-5">
            <div>
              <h3 className="font-editorial text-xl text-[#1C1C1B]">
                What clothing budget feels realistic right now?
              </h3>
              <p className="mt-1 text-xs text-[#68645C]">
                Helps AI suggest realistic starter pieces you&apos;d actually consider buying
                (completely optional).
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {BEGINNER_BUDGET_TIERS.map((tier) => {
                const active = budgetTier === tier.id;
                const sampleMax = tier.maxPerItemByCurrency[currency];
                return (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => handleSelectBudgetTier(tier.id)}
                    className={`space-y-1 rounded-2xl border p-4 text-left transition ${
                      active
                        ? 'border-[#1C1C1B] bg-[#F4EFE8]'
                        : 'border-[#E5E0D8] bg-white hover:bg-[#FAF8F4]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-[#1C1C1B]">{tier.label}</p>
                      {sampleMax != null && (
                        <Badge variant="taupe">
                          ~{currency}
                          {formatNumberIN(sampleMax)} / item
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-[#68645C]">{tier.hint}</p>
                  </button>
                );
              })}
            </div>

            <div className="grid gap-3 rounded-2xl border border-[#E5E0D8] bg-white p-4 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="wiz-curr">Currency</Label>
                <Select value={currency} onValueChange={setCurrency}>
                  <SelectTrigger id="wiz-curr">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="wiz-max-item">Comfortable max per piece</Label>
                <Input
                  id="wiz-max-item"
                  type="number"
                  min="0"
                  value={budgetMaxItem}
                  onChange={(e) => setBudgetMaxItem(e.target.value)}
                  placeholder="Optional"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="wiz-monthly">Monthly budget</Label>
                <Input
                  id="wiz-monthly"
                  type="number"
                  min="0"
                  value={budgetMonthly}
                  onChange={(e) => setBudgetMonthly(e.target.value)}
                  placeholder="Optional"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 6: OPTIONAL PRIVATE PHOTOS & GENERATE */}
        {currentStep.key === 'photos' && (
          <div className="space-y-5">
            <div>
              <h3 className="font-editorial text-xl text-[#1C1C1B]">
                Optional: Let AI gently observe your reference photo(s)
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#68645C]">
                You can leave this off and still get great suggestions. If you opt in and select a
                photo, AI only notes visible clothing cues, colours worth experimenting with, and
                easy shapes — it <strong>never</strong> makes negative comments or claims exact body
                measurements.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E0D8] bg-white p-4">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#55614C]" />
                <div>
                  <p className="text-sm font-medium text-[#1C1C1B]">
                    Allow cautious photo observations during discovery
                  </p>
                  <p className="text-xs text-[#68645C]">
                    Photos stay in private Supabase storage and are sent with store=false only when
                    you click Generate below.
                  </p>
                </div>
              </div>
              <Switch
                checked={sharePhotosWithAi}
                onCheckedChange={handleToggleConsent}
              />
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label>Your Private Reference Photos ({photos.length})</Label>
                <div>
                  <input
                    ref={uploadRef}
                    type="file"
                    accept="image/*"
                    onChange={handleQuickPhotoUpload}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={uploadingPhoto}
                    onClick={() => uploadRef.current?.click()}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingPhoto ? 'Uploading...' : 'Add Photo Here'}
                  </Button>
                </div>
              </div>

              {photos.length > 0 ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {photos.map((photo) => {
                    const picked = selectedPhotoIds.includes(photo.id);
                    const slotLabel =
                      PROFILE_PHOTO_TYPES.find((t) => t.value === photo.photo_type)?.label ??
                      photo.photo_type;
                    return (
                      <button
                        key={photo.id}
                        type="button"
                        disabled={!sharePhotosWithAi}
                        onClick={() =>
                          setSelectedPhotoIds((prev) =>
                            prev.includes(photo.id)
                              ? prev.filter((x) => x !== photo.id)
                              : [...prev, photo.id].slice(0, 4),
                          )
                        }
                        className={`overflow-hidden rounded-xl border text-left transition disabled:opacity-50 ${
                          picked && sharePhotosWithAi
                            ? 'border-[#55614C] ring-2 ring-[#55614C]'
                            : 'border-[#E5E0D8]'
                        }`}
                      >
                        <div className="aspect-[3/4] bg-[#EFEAE0]">
                          {photo.signed_url && (
                            <img
                              src={photo.signed_url}
                              alt={slotLabel}
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>
                        <div className="flex items-center justify-between bg-white px-2 py-1.5 text-[11px]">
                          <span className="truncate font-medium text-[#1C1C1B]">{slotLabel}</span>
                          {picked && sharePhotosWithAi && (
                            <Check className="h-3.5 w-3.5 text-[#55614C]" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="flex items-center gap-3 rounded-xl border border-dashed border-[#D6CEC2] bg-[#FAF8F4] p-4 text-xs text-[#68645C]">
                  <Camera className="h-5 w-5 shrink-0 text-[#8C7E6E]" />
                  <span>
                    No photos uploaded yet — you can skip photos completely or click &ldquo;Add
                    Photo Here&rdquo;.
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Wizard Footer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ECE7DE] pt-4">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={stepIndex === 0}
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </Button>
            {stepIndex < STEPS.length - 1 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => skipStep(currentStep.key)}
              >
                <SkipForward className="h-3.5 w-3.5" />
                Skip this question
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {stepIndex < STEPS.length - 1 ? (
              <Button
                type="button"
                variant="dark"
                onClick={() => setStepIndex((i) => Math.min(STEPS.length - 1, i + 1))}
              >
                Next Question
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <Button
                type="button"
                variant="default"
                size="lg"
                disabled={generating || !geminiConfigured}
                onClick={() => submitDiscovery(false)}
              >
                <Sparkles className="h-4 w-4" />
                {generating
                  ? `Creating Style Directions (${geminiModel})...`
                  : 'Discover My 2–3 Style Directions'}
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
