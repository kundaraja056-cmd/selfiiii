'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Eye,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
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
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { writeWardrobeCache } from '@/lib/cache/indexedDb';
import { formatDateIST, formatDateTimeIST } from '@/lib/utils';
import {
  CURRENCIES,
  FASHION_AESTHETICS,
  FIT_PREFERENCE_OPTIONS,
  getColourSwatch,
  MENSWEAR_COLOURS,
  OCCASION_OPTIONS,
  PRODUCT_CATEGORIES,
} from '@/lib/constants';
import type {
  AppearanceAnalysisRecord,
  ProfilePhotoRecord,
  ProfileRecord,
  StylePreferenceRecord,
  StyleRecommendationRecord,
} from '@/lib/types';

interface StyleAnalysisClientProps {
  userId: string;
  geminiConfigured: boolean;
  geminiModel: string;
  initialProfile: ProfileRecord | null;
  initialPhotos: ProfilePhotoRecord[];
  initialPreferences: StylePreferenceRecord[];
  initialAnalyses: AppearanceAnalysisRecord[];
  initialRecommendations: StyleRecommendationRecord[];
  defaultTab?: 'appearance' | 'style-profile';
}

export function StyleAnalysisClient({
  userId,
  geminiConfigured,
  geminiModel,
  initialProfile,
  initialPhotos,
  initialPreferences,
  initialAnalyses,
  initialRecommendations,
  defaultTab = 'appearance',
}: StyleAnalysisClientProps) {
  const { notify } = useToast();

  const [sharePhotosWithAi, setSharePhotosWithAi] = useState(
    initialProfile?.privacy_settings?.share_photos_with_ai ?? false,
  );
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<string[]>(() =>
    initialPhotos.slice(0, 1).map((p) => p.id),
  );
  const [focusNotes, setFocusNotes] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analyses, setAnalyses] = useState<AppearanceAnalysisRecord[]>(initialAnalyses);
  const [activeAnalysisId, setActiveAnalysisId] = useState<string | null>(
    initialAnalyses[0]?.id ?? null,
  );
  const [deleteAnalysisId, setDeleteAnalysisId] = useState<string | null>(null);

  const activeAnalysis = useMemo(
    () => analyses.find((a) => a.id === activeAnalysisId) ?? analyses[0] ?? null,
    [analyses, activeAnalysisId],
  );

  // Editable confirmation / corrections on active analysis
  const [correctionText, setCorrectionText] = useState(
    activeAnalysis?.owner_corrections ?? '',
  );
  const [visiblePrefsEdit, setVisiblePrefsEdit] = useState(
    activeAnalysis?.visible_clothing_preferences?.join('\n') ?? '',
  );
  const [appearanceEdit, setAppearanceEdit] = useState(
    activeAnalysis?.general_appearance_observations?.join('\n') ?? '',
  );
  const [proportionsEdit, setProportionsEdit] = useState(
    activeAnalysis?.visible_proportions?.join('\n') ?? '',
  );
  const [coloursEdit, setColoursEdit] = useState(
    activeAnalysis?.colours_to_experiment?.join(', ') ?? '',
  );
  const [silhouettesEdit, setSilhouettesEdit] = useState(
    activeAnalysis?.silhouettes_to_explore?.join('\n') ?? '',
  );
  const [aestheticsEdit, setAestheticsEdit] = useState(
    activeAnalysis?.suitable_aesthetics?.join(', ') ?? '',
  );
  const [confirming, setConfirming] = useState(false);

  // Structured Personal Style Profile state
  const [aesthetics, setAesthetics] = useState<string[]>(
    initialPreferences.map((p) => p.aesthetic),
  );
  const [preferredColours, setPreferredColours] = useState<string[]>(
    initialProfile?.preferred_colours ?? [],
  );
  const [customColour, setCustomColour] = useState('');
  const [fitPreferences, setFitPreferences] = useState<string[]>(
    initialProfile?.fit_preferences ?? [],
  );
  const [favouriteCategories, setFavouriteCategories] = useState<string[]>(
    initialProfile?.favourite_categories ?? [],
  );
  const [preferredOccasions, setPreferredOccasions] = useState<string[]>(
    initialProfile?.preferred_occasions ?? [],
  );
  const [dislikedStyles, setDislikedStyles] = useState<string[]>(
    initialProfile?.disliked_styles ?? [],
  );
  const [dislikedInput, setDislikedInput] = useState('');
  const [budgetCurrency, setBudgetCurrency] = useState(
    initialProfile?.shopping_budget_currency ?? '₹',
  );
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
  const [styleNotes, setStyleNotes] = useState(initialProfile?.style_notes ?? '');
  const [savingStyleProfile, setSavingStyleProfile] = useState(false);

  const feedbackSummary = useMemo(() => {
    return {
      likedOrSaved: initialRecommendations.filter(
        (r) => r.feedback_status === 'liked' || r.feedback_status === 'saved',
      ),
      dislikedOrRejected: initialRecommendations.filter(
        (r) => r.feedback_status === 'disliked' || r.feedback_status === 'rejected',
      ),
    };
  }, [initialRecommendations]);

  const syncEditableFields = (rec: AppearanceAnalysisRecord | null) => {
    setCorrectionText(rec?.owner_corrections ?? '');
    setVisiblePrefsEdit(rec?.visible_clothing_preferences?.join('\n') ?? '');
    setAppearanceEdit(rec?.general_appearance_observations?.join('\n') ?? '');
    setProportionsEdit(rec?.visible_proportions?.join('\n') ?? '');
    setColoursEdit(rec?.colours_to_experiment?.join(', ') ?? '');
    setSilhouettesEdit(rec?.silhouettes_to_explore?.join('\n') ?? '');
    setAestheticsEdit(rec?.suitable_aesthetics?.join(', ') ?? '');
  };

  const togglePhotoSelection = (id: string) => {
    if (selectedPhotoIds.includes(id)) {
      setSelectedPhotoIds((prev) => prev.filter((x) => x !== id));
      return;
    }
    if (selectedPhotoIds.length >= 4) {
      notify('Select up to 4 photographs per analysis to minimize personal photo transfer.', 'info');
      return;
    }
    setSelectedPhotoIds((prev) => {
      if (prev.includes(id) || prev.length >= 4) return prev;
      return [...prev, id];
    });
  };

  const handleTogglePhotoConsent = async (checked: boolean) => {
    setSharePhotosWithAi(checked);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          privacy_settings: {
            share_photos_with_ai: checked,
          },
        }),
      });
      if (!res.ok) throw new Error('Update failed.');
      notify(
        checked
          ? 'Photo analysis permission enabled.'
          : 'Photo analysis permission disabled.',
        'success',
      );
    } catch {
      setSharePhotosWithAi(!checked);
      notify('Could not update privacy preference.', 'error');
    }
  };

  const handleRunAnalysis = async () => {
    setAnalysisError(null);
    if (!geminiConfigured) {
      setAnalysisError(
        'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY to .env.local first.',
      );
      return;
    }
    if (!sharePhotosWithAi) {
      setAnalysisError('Enable private photograph sharing consent above before analyzing photos.');
      return;
    }
    if (selectedPhotoIds.length === 0) {
      setAnalysisError('Select at least one photograph to analyze.');
      return;
    }

    setAnalyzing(true);
    try {
      const res = await fetch('/api/ai/style-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          photoIds: selectedPhotoIds,
          focusNotes: focusNotes.trim(),
        }),
      });
      const json = (await res.json()) as {
        analysis?: AppearanceAnalysisRecord;
        error?: string;
      };
      if (!res.ok || !json.analysis) {
        throw new Error(json.error ?? 'Gemini analysis failed.');
      }
      setAnalyses((prev) => [json.analysis!, ...prev]);
      setActiveAnalysisId(json.analysis.id);
      syncEditableFields(json.analysis);
      notify('Personal style analysis completed. Review and confirm observations below.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete style analysis.';
      setAnalysisError(msg);
      notify(msg, 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleConfirmObservations = async (confirmState: boolean) => {
    if (!activeAnalysis) return;
    setConfirming(true);
    const toLines = (raw: string) =>
      raw
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
    const toCsv = (raw: string) =>
      raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

    try {
      const res = await fetch('/api/ai/style-analysis', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          analysisId: activeAnalysis.id,
          owner_confirmed: confirmState,
          owner_corrections: correctionText.trim(),
          visible_clothing_preferences: toLines(visiblePrefsEdit),
          general_appearance_observations: toLines(appearanceEdit),
          visible_proportions: toLines(proportionsEdit),
          colours_to_experiment: toCsv(coloursEdit),
          silhouettes_to_explore: toLines(silhouettesEdit),
          suitable_aesthetics: toCsv(aestheticsEdit),
        }),
      });
      const json = (await res.json()) as {
        analysis?: AppearanceAnalysisRecord;
        error?: string;
      };
      if (!res.ok || !json.analysis) {
        throw new Error(json.error ?? 'Failed to save confirmation.');
      }
      setAnalyses((prev) =>
        prev.map((a) => (a.id === json.analysis!.id ? json.analysis! : a)),
      );
      notify(
        confirmState
          ? 'Observations confirmed. Stylist & recommendations will use these verified notes.'
          : 'Corrections saved to draft.',
        'success',
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update analysis.', 'error');
    } finally {
      setConfirming(false);
    }
  };

  const handleDeleteAnalysis = async () => {
    if (!deleteAnalysisId) return;
    try {
      const res = await fetch(
        `/api/ai/style-analysis?id=${encodeURIComponent(deleteAnalysisId)}`,
        { method: 'DELETE' },
      );
      if (!res.ok) throw new Error('Delete failed.');
      const next = analyses.filter((a) => a.id !== deleteAnalysisId);
      setAnalyses(next);
      setActiveAnalysisId(next[0]?.id ?? null);
      syncEditableFields(next[0] ?? null);
      setDeleteAnalysisId(null);
      notify('Analysis record deleted.', 'success');
    } catch {
      notify('Could not delete analysis.', 'error');
    }
  };

  const applyAiSuggestionsToProfile = () => {
    if (!activeAnalysis) return;
    setPreferredColours((prev) =>
      Array.from(new Set([...prev, ...activeAnalysis.colours_to_experiment])),
    );
    setAesthetics((prev) =>
      Array.from(new Set([...prev, ...activeAnalysis.suitable_aesthetics])),
    );
    notify(
      'Added suggested colours & aesthetics to your Structured Style Profile draft — click Save Style Profile to persist.',
      'info',
    );
  };

  const toggleItem = (
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    val: string,
  ) => {
    setter((prev) => (prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]));
  };

  const handleSaveStructuredProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const maxNum = budgetMaxItem.trim() ? Number(budgetMaxItem) : null;
    const monthlyNum = budgetMonthly.trim() ? Number(budgetMonthly) : null;

    if (
      (maxNum !== null && (Number.isNaN(maxNum) || maxNum < 0)) ||
      (monthlyNum !== null && (Number.isNaN(monthlyNum) || monthlyNum < 0))
    ) {
      notify('Budget numbers must be non-negative.', 'error');
      return;
    }

    setSavingStyleProfile(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: initialProfile?.name?.trim() || 'Owner',
          height: initialProfile?.height ?? '',
          weight: initialProfile?.weight ?? null,
          chest: initialProfile?.chest ?? null,
          waist: initialProfile?.waist ?? null,
          shoulders: initialProfile?.shoulders ?? null,
          inseam: initialProfile?.inseam ?? null,
          collar: initialProfile?.collar ?? null,
          preferred_sizes: initialProfile?.preferred_sizes ?? {},
          skin_tone: initialProfile?.skin_tone ?? '',
          preferred_colours: preferredColours,
          shopping_budget_currency: budgetCurrency,
          shopping_budget_max_item: maxNum,
          shopping_budget_monthly: monthlyNum,
          preferred_brands: initialProfile?.preferred_brands ?? [],
          fit_preferences: fitPreferences,
          favourite_categories: favouriteCategories,
          preferred_occasions: preferredOccasions,
          disliked_styles: dislikedStyles,
          style_notes: styleNotes.trim(),
          privacy_settings: {
            share_photos_with_ai: sharePhotosWithAi,
            share_wardrobe_with_ai: initialProfile?.privacy_settings?.share_wardrobe_with_ai ?? false,
            share_products_with_ai: initialProfile?.privacy_settings?.share_products_with_ai ?? true,
            share_photos_with_tryon:
              initialProfile?.privacy_settings?.share_photos_with_tryon ?? false,
          },
          aesthetics,
        }),
      });
      const json = (await res.json()) as { profile?: ProfileRecord; error?: string };
      if (!res.ok || !json.profile) {
        throw new Error(json.error ?? 'Failed to save structured style profile.');
      }
      void writeWardrobeCache(userId, 'profile_summary', json.profile);
      notify('Structured Personal Style Profile saved.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save style profile.', 'error');
    } finally {
      setSavingStyleProfile(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-[#E5E0D8] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#8C7E6E]">
            Phase 2 Intelligence
          </p>
          <h1 className="font-editorial mt-1 text-3xl text-[#1C1C1B] sm:text-4xl">
            Style Analysis & Identity
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#68645C]">
            Multimodal personal appearance observations paired with your editable structured style
            profile and feedback memory.
          </p>
        </div>

        <Button asChild variant="dark" size="sm">
          <Link href="/stylist">
            <Sparkles className="h-4 w-4" />
            Open AI Personal Stylist
          </Link>
        </Button>
      </div>

      {/* Gemini Provider & Privacy Status Banner */}
      <Card className="border-[#E5E0D8] bg-[#FAF8F4]">
        <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={geminiConfigured ? 'olive' : 'danger'}>
                {geminiConfigured ? `Gemini Connected (${geminiModel})` : 'Gemini API Unconfigured'}
              </Badge>
              <Badge variant={sharePhotosWithAi ? 'olive' : 'taupe'}>
                {sharePhotosWithAi ? 'Photo Consent Enabled' : 'Photo Consent Off'}
              </Badge>
            </div>
            <p className="text-xs leading-relaxed text-[#68645C]">
              {geminiConfigured
                ? 'Photos remain private in Supabase Storage and are sent transiently only when you explicitly run photo analysis below.'
                : 'Add server-side GEMINI_API_KEY in .env.local to enable Gemini multimodal photo analysis and personal styling.'}
            </p>
          </div>

          <label className="flex shrink-0 items-center gap-2.5 rounded-xl border border-[#E5E0D8] bg-white px-3.5 py-2 text-xs font-medium text-[#1C1C1B]">
            <Switch
              checked={sharePhotosWithAi}
              onCheckedChange={handleTogglePhotoConsent}
            />
            Allow Photo Analysis
          </label>
        </CardContent>
      </Card>

      <Tabs defaultValue={defaultTab}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="appearance">Appearance Analysis</TabsTrigger>
          <TabsTrigger value="style-profile">Structured Style Profile</TabsTrigger>
        </TabsList>

        {/* TAB 1: MULTIMODAL APPEARANCE ANALYSIS */}
        <TabsContent value="appearance" className="mt-6 space-y-8">
          <Card className="border-[#E5E0D8] bg-white">
            <CardHeader>
              <div className="flex items-center gap-2 text-[#55614C]">
                <Eye className="h-4 w-4" />
                <span className="text-xs font-medium uppercase tracking-wider">
                  Selective Multimodal Input
                </span>
              </div>
              <CardTitle>Choose Reference Photographs</CardTitle>
              <CardDescription>
                Select 1–4 photos for visual styling cues. We never estimate body measurements or
                clothing sizes from photographs.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-5">
              {initialPhotos.length > 0 ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {initialPhotos.map((photo) => {
                    const selected = selectedPhotoIds.includes(photo.id);
                    return (
                      <button
                        key={photo.id}
                        type="button"
                        onClick={() => togglePhotoSelection(photo.id)}
                        className={`relative overflow-hidden rounded-2xl border text-left transition ${
                          selected
                            ? 'border-[#55614C] ring-2 ring-[#55614C]/40'
                            : 'border-[#E5E0D8] opacity-85 hover:opacity-100'
                        }`}
                      >
                        <div className="aspect-[3/4] bg-[#EFEAE0]">
                          {photo.signed_url ? (
                            <img
                              src={photo.signed_url}
                              alt={photo.caption || photo.photo_type}
                              className="h-full w-full object-cover"
                            />
                          ) : null}
                        </div>
                        <div className="flex items-center justify-between bg-white px-2.5 py-2 text-[11px]">
                          <span className="capitalize font-medium text-[#1C1C1B]">
                            {photo.photo_type.replace('_', ' ')}
                          </span>
                          <span
                            className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                              selected
                                ? 'border-[#55614C] bg-[#55614C] text-white'
                                : 'border-[#D6CEC2]'
                            }`}
                          >
                            {selected && <Check className="h-2.5 w-2.5" />}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-[#D6CEC2] p-8 text-center">
                  <Camera className="mx-auto h-6 w-6 text-[#8C7E6E]" />
                  <p className="mt-2 text-sm font-medium text-[#1C1C1B]">
                    No profile photographs uploaded yet
                  </p>
                  <p className="mt-1 text-xs text-[#68645C]">
                    Upload portrait, front, side, or full-body reference photos in My Profile first.
                  </p>
                  <Button asChild variant="outline" size="sm" className="mt-4">
                    <Link href="/profile">Upload Photos in Profile</Link>
                  </Button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#55614C]">
                  {selectedPhotoIds.length} / 4 photo(s) selected · sent transiently (`store: false`)
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                <div className="space-y-1.5">
                  <Label htmlFor="analysis-notes">Optional Styling Focus</Label>
                  <Input
                    id="analysis-notes"
                    value={focusNotes}
                    onChange={(e) => setFocusNotes(e.target.value)}
                    placeholder="e.g. Looking for earth-tone smart casual silhouettes for college"
                  />
                </div>
                <Button
                  type="button"
                  variant="dark"
                  disabled={
                    analyzing ||
                    !geminiConfigured ||
                    !sharePhotosWithAi ||
                    selectedPhotoIds.length === 0
                  }
                  onClick={handleRunAnalysis}
                >
                  <Sparkles className="h-4 w-4" />
                  {analyzing ? 'Analyzing with Gemini...' : 'Run Appearance Analysis'}
                </Button>
              </div>

              {analysisError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#C87D72] bg-[#FBECEB] px-3.5 py-2.5 text-xs text-[#7D2F27]"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{analysisError}</span>
                </div>
              )}
            </CardContent>
          </Card>

          {analyzing && (
            <Card className="border-[#E5E0D8] bg-white p-6">
              <div className="space-y-3">
                <Skeleton className="h-6 w-52" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            </Card>
          )}

          {/* Latest / Selected Analysis Result + Confirmation & Corrections */}
          {activeAnalysis && !analyzing && (
            <Card className="border-[#E5E0D8] bg-white">
              <CardHeader className="flex flex-col gap-3 border-b border-[#ECE7DE] pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={activeAnalysis.owner_confirmed ? 'olive' : 'taupe'}>
                      {activeAnalysis.owner_confirmed ? 'Confirmed by Owner' : 'Pending Review'}
                    </Badge>
                    <Badge variant="outline">{activeAnalysis.model_used}</Badge>
                    <span className="text-[11px] text-[#78746C]">
                      {formatDateTimeIST(activeAnalysis.created_at)}
                    </span>
                  </div>
                  <CardTitle className="mt-2">Personal Appearance Dossier</CardTitle>
                </div>

                <div className="flex flex-wrap gap-2">
                  {analyses.length > 1 && (
                    <Select
                      value={activeAnalysis.id}
                      onValueChange={(id) => {
                        setActiveAnalysisId(id);
                        syncEditableFields(analyses.find((a) => a.id === id) ?? null);
                      }}
                    >
                      <SelectTrigger className="w-44">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {analyses.map((a, idx) => (
                          <SelectItem key={a.id} value={a.id}>
                            Run #{analyses.length - idx} · {formatDateIST(a.created_at)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={applyAiSuggestionsToProfile}
                  >
                    Apply Palette & Aesthetics
                  </Button>
                  <button
                    type="button"
                    onClick={() => setDeleteAnalysisId(activeAnalysis.id)}
                    className="rounded-xl p-2 text-[#9B3B2E] hover:bg-[#FBECEB]"
                    aria-label="Delete analysis"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </CardHeader>

              <CardContent className="space-y-6 pt-6">
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="space-y-2 rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] p-4">
                    <p className="text-xs font-medium uppercase tracking-wider text-[#8C7E6E]">
                      Visible Clothing Preferences
                    </p>
                    <ul className="space-y-1 text-xs text-[#1C1C1B]">
                      {activeAnalysis.visible_clothing_preferences.map((item) => (
                        <li key={item}>• {item}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-2 rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] p-4">
                    <p className="text-xs font-medium uppercase tracking-wider text-[#8C7E6E]">
                      General Appearance
                    </p>
                    <ul className="space-y-1 text-xs text-[#1C1C1B]">
                      {activeAnalysis.general_appearance_observations.map((item) => (
                        <li key={item}>• {item}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-2 rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] p-4">
                    <p className="text-xs font-medium uppercase tracking-wider text-[#8C7E6E]">
                      Visible Proportions
                    </p>
                    <ul className="space-y-1 text-xs text-[#1C1C1B]">
                      {activeAnalysis.visible_proportions.map((item) => (
                        <li key={item}>• {item}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="grid gap-6 md:grid-cols-2">
                  <div className="space-y-2">
                    <p className="text-xs font-medium uppercase tracking-wider text-[#8C7E6E]">
                      Colours Worth Experimenting With
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {activeAnalysis.colours_to_experiment.map((c) => (
                        <span
                          key={c}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E0D8] bg-[#FAF8F4] px-3 py-1 text-xs"
                        >
                          <span
                            className="h-3 w-3 rounded-full border border-black/15"
                            style={{ backgroundColor: getColourSwatch(c) }}
                          />
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-medium uppercase tracking-wider text-[#8C7E6E]">
                      Suitable Aesthetics
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {activeAnalysis.suitable_aesthetics.map((a) => (
                        <Badge key={a} variant="olive">
                          {a}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-medium uppercase tracking-wider text-[#8C7E6E]">
                    Silhouettes To Explore
                  </p>
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {activeAnalysis.silhouettes_to_explore.map((sil) => (
                      <li
                        key={sil}
                        className="rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] px-3.5 py-2.5 text-xs text-[#1C1C1B]"
                      >
                        {sil}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-1.5 rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] p-4 text-xs leading-relaxed text-[#4D4942]">
                  <p className="font-medium text-[#1C1C1B]">Consultant Reasoning</p>
                  <p>{activeAnalysis.reasoning}</p>
                  <p className="pt-1 text-[#78746C]">
                    <strong>Scope & Limitations:</strong> {activeAnalysis.limitations}
                  </p>
                </div>

                {/* Editable Owner Confirmation / Corrections */}
                <div className="space-y-4 border-t border-[#ECE7DE] pt-5">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#55614C]" />
                    <h3 className="font-editorial text-lg text-[#1C1C1B]">
                      Review, Correct & Confirm Observations
                    </h3>
                  </div>

                  <div className="grid gap-4 md:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="obs-clothing">Visible Clothing Preferences (one per line)</Label>
                      <Textarea
                        id="obs-clothing"
                        rows={4}
                        value={visiblePrefsEdit}
                        onChange={(e) => setVisiblePrefsEdit(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="obs-general">General Appearance Observations</Label>
                      <Textarea
                        id="obs-general"
                        rows={4}
                        value={appearanceEdit}
                        onChange={(e) => setAppearanceEdit(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="obs-proportions">Visible Proportions (non-numeric)</Label>
                      <Textarea
                        id="obs-proportions"
                        rows={4}
                        value={proportionsEdit}
                        onChange={(e) => setProportionsEdit(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 md:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="obs-colours">Colours to Experiment (comma-separated)</Label>
                      <Input
                        id="obs-colours"
                        value={coloursEdit}
                        onChange={(e) => setColoursEdit(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="obs-aesthetics">Suitable Aesthetics (comma-separated)</Label>
                      <Input
                        id="obs-aesthetics"
                        value={aestheticsEdit}
                        onChange={(e) => setAestheticsEdit(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="obs-silhouettes">Silhouettes to Explore (one per line)</Label>
                      <Textarea
                        id="obs-silhouettes"
                        rows={2}
                        value={silhouettesEdit}
                        onChange={(e) => setSilhouettesEdit(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="owner-corrections">Your Corrections or Confirmation Notes</Label>
                    <Textarea
                      id="owner-corrections"
                      rows={2}
                      value={correctionText}
                      onChange={(e) => setCorrectionText(e.target.value)}
                      placeholder="Correct anything inaccurate (e.g. 'Shadows made fabric look black, shirt is charcoal navy; I prefer relaxed rises')."
                    />
                  </div>

                  <div className="flex flex-wrap justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={confirming}
                      onClick={() => handleConfirmObservations(false)}
                    >
                      Save Corrections Draft
                    </Button>
                    <Button
                      type="button"
                      variant="dark"
                      disabled={confirming}
                      onClick={() => handleConfirmObservations(true)}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {confirming ? 'Saving...' : 'Confirm & Use in Stylist Context'}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* TAB 2: STRUCTURED PERSONAL STYLE PROFILE */}
        <TabsContent value="style-profile" className="mt-6 space-y-8">
          <Card className="border-[#E5E0D8] bg-[#FAF8F4]">
            <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1 text-xs text-[#4D4942]">
                <p className="font-medium text-[#1C1C1B]">
                  Physical Fit & Brand Context (from My Profile)
                </p>
                <p>
                  {[
                    initialProfile?.height && `Height: ${initialProfile.height}`,
                    initialProfile?.skin_tone && `Skin tone: ${initialProfile.skin_tone}`,
                    initialProfile?.preferred_sizes?.top &&
                      `Top ${initialProfile.preferred_sizes.top}`,
                    initialProfile?.preferred_sizes?.bottom &&
                      `Bottom ${initialProfile.preferred_sizes.bottom}`,
                    initialProfile?.preferred_sizes?.shoes &&
                      `Shoes ${initialProfile.preferred_sizes.shoes}`,
                    initialProfile?.preferred_brands?.length
                      ? `Brands: ${initialProfile.preferred_brands.join(', ')}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'No physical fit or brand baseline added yet.'}
                </p>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href="/profile">Edit Fit & Brands</Link>
              </Button>
            </CardContent>
          </Card>

          <form onSubmit={handleSaveStructuredProfile} className="space-y-6">
            <Card className="border-[#E5E0D8] bg-white">
              <CardHeader>
                <CardTitle>Structured Personal Style Profile</CardTitle>
                <CardDescription>
                  Every field here directly grounds the AI Personal Stylist and Recommendation
                  Engine.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-6">
                {/* Aesthetics */}
                <div className="space-y-2.5">
                  <Label>Preferred Aesthetics</Label>
                  <div className="flex flex-wrap gap-2">
                    {FASHION_AESTHETICS.map((aes) => {
                      const active = aesthetics.includes(aes);
                      return (
                        <button
                          key={aes}
                          type="button"
                          onClick={() => toggleItem(setAesthetics, aes)}
                          className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                            active
                              ? 'border-[#55614C] bg-[#55614C] text-[#F8F6F1]'
                              : 'border-[#E5E0D8] bg-[#FAF8F4] text-[#4D4942]'
                          }`}
                        >
                          {aes}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Fit Preferences */}
                <div className="space-y-2.5 border-t border-[#ECE7DE] pt-5">
                  <Label>Clothing Fit Preferences</Label>
                  <div className="flex flex-wrap gap-2">
                    {FIT_PREFERENCE_OPTIONS.map((fit) => {
                      const active = fitPreferences.includes(fit);
                      return (
                        <button
                          key={fit}
                          type="button"
                          onClick={() => toggleItem(setFitPreferences, fit)}
                          className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                            active
                              ? 'border-[#1C1C1B] bg-[#1C1C1B] text-[#F8F6F1]'
                              : 'border-[#E5E0D8] bg-white text-[#4D4942]'
                          }`}
                        >
                          {fit}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Favourite Categories */}
                <div className="space-y-2.5 border-t border-[#ECE7DE] pt-5">
                  <Label>Favourite Clothing Categories</Label>
                  <div className="flex flex-wrap gap-2">
                    {PRODUCT_CATEGORIES.map((cat) => {
                      const active = favouriteCategories.includes(cat);
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => toggleItem(setFavouriteCategories, cat)}
                          className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                            active
                              ? 'border-[#55614C] bg-[#55614C] text-[#F8F6F1]'
                              : 'border-[#E5E0D8] bg-white text-[#4D4942]'
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Preferred Occasions */}
                <div className="space-y-2.5 border-t border-[#ECE7DE] pt-5">
                  <Label>Preferred Occasions</Label>
                  <div className="flex flex-wrap gap-2">
                    {OCCASION_OPTIONS.map((occ) => {
                      const active = preferredOccasions.includes(occ);
                      return (
                        <button
                          key={occ}
                          type="button"
                          onClick={() => toggleItem(setPreferredOccasions, occ)}
                          className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                            active
                              ? 'border-[#1C1C1B] bg-[#1C1C1B] text-[#F8F6F1]'
                              : 'border-[#E5E0D8] bg-white text-[#4D4942]'
                          }`}
                        >
                          {occ}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Colours */}
                <div className="space-y-3 border-t border-[#ECE7DE] pt-5">
                  <Label>Preferred Colours</Label>
                  <div className="flex flex-wrap gap-2">
                    {MENSWEAR_COLOURS.map((c) => {
                      const active = preferredColours.includes(c.name);
                      return (
                        <button
                          key={c.name}
                          type="button"
                          onClick={() => toggleItem(setPreferredColours, c.name)}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${
                            active
                              ? 'border-[#1C1C1B] bg-[#1C1C1B] text-[#F8F6F1]'
                              : 'border-[#E5E0D8] bg-white text-[#1C1C1B]'
                          }`}
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-black/15"
                            style={{ backgroundColor: c.hex }}
                          />
                          {c.name}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex max-w-sm gap-2">
                    <Input
                      value={customColour}
                      onChange={(e) => setCustomColour(e.target.value)}
                      placeholder="Add custom shade..."
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        const v = customColour.trim();
                        if (v && !preferredColours.includes(v)) {
                          setPreferredColours((prev) => [...prev, v]);
                        }
                        setCustomColour('');
                      }}
                    >
                      <Plus className="h-4 w-4" />
                      Add
                    </Button>
                  </div>
                </div>

                {/* Budget */}
                <div className="grid gap-4 border-t border-[#ECE7DE] pt-5 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="sp-curr">Currency</Label>
                    <Select value={budgetCurrency} onValueChange={setBudgetCurrency}>
                      <SelectTrigger id="sp-curr">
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
                  <div className="space-y-1.5">
                    <Label htmlFor="sp-max">Max Per Garment</Label>
                    <Input
                      id="sp-max"
                      type="number"
                      min="0"
                      step="any"
                      value={budgetMaxItem}
                      onChange={(e) => setBudgetMaxItem(e.target.value)}
                      placeholder="e.g. 3000"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="sp-mon">Monthly Target</Label>
                    <Input
                      id="sp-mon"
                      type="number"
                      min="0"
                      step="any"
                      value={budgetMonthly}
                      onChange={(e) => setBudgetMonthly(e.target.value)}
                      placeholder="e.g. 10000"
                    />
                  </div>
                </div>

                {/* Disliked Styles */}
                <div className="space-y-3 border-t border-[#ECE7DE] pt-5">
                  <Label htmlFor="disliked-input">Disliked Styles / Cuts / Colours</Label>
                  <div className="flex max-w-md gap-2">
                    <Input
                      id="disliked-input"
                      value={dislikedInput}
                      onChange={(e) => setDislikedInput(e.target.value)}
                      placeholder="e.g. Skinny jeans, Neon colours, Loud logos"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const clean = dislikedInput.trim();
                          if (clean && !dislikedStyles.includes(clean)) {
                            setDislikedStyles((prev) => [...prev, clean]);
                          }
                          setDislikedInput('');
                        }
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        const clean = dislikedInput.trim();
                        if (clean && !dislikedStyles.includes(clean)) {
                          setDislikedStyles((prev) => [...prev, clean]);
                        }
                        setDislikedInput('');
                      }}
                    >
                      Add
                    </Button>
                  </div>
                  {dislikedStyles.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {dislikedStyles.map((item) => (
                        <Badge key={item} variant="danger" className="gap-1.5 pr-1.5">
                          <span>{item}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setDislikedStyles((prev) => prev.filter((x) => x !== item))
                            }
                            aria-label={`Remove ${item}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5 border-t border-[#ECE7DE] pt-5">
                  <Label htmlFor="style-notes">Personal Style Notes</Label>
                  <Textarea
                    id="style-notes"
                    rows={3}
                    value={styleNotes}
                    onChange={(e) => setStyleNotes(e.target.value)}
                    placeholder="Climate notes, fabric sensitivities, or goals (e.g. 'Hot humid campus — breathable linen & cotton over heavy layering')."
                  />
                </div>
              </CardContent>
            </Card>

            <div className="flex justify-end">
              <Button type="submit" variant="dark" size="lg" disabled={savingStyleProfile}>
                <Save className="h-4 w-4" />
                {savingStyleProfile ? 'Saving Style Profile...' : 'Save Structured Style Profile'}
              </Button>
            </div>
          </form>

          {/* Stored Feedback Context Summary */}
          <Card className="border-[#E5E0D8] bg-white">
            <CardHeader>
              <CardTitle className="text-xl">Style Feedback Context Memory</CardTitle>
              <CardDescription>
                Saved likes, saves, dislikes, and rejections passed as context into future
                recommendations.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-[#55614C]/25 bg-[#EEF1EA]/50 p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-[#55614C]">
                  Liked & Saved Signals ({feedbackSummary.likedOrSaved.length})
                </p>
                {feedbackSummary.likedOrSaved.length > 0 ? (
                  <ul className="mt-2 space-y-1 text-xs text-[#1C1C1B]">
                    {feedbackSummary.likedOrSaved.slice(0, 6).map((item) => (
                      <li key={item.id}>
                        • {item.title} ({item.feedback_status})
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-[#68645C]">
                    No liked or saved recommendations yet. Rate suggestions in AI Stylist.
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-[#C87D72]/35 bg-[#FDF8F7] p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-[#7D2F27]">
                  Disliked & Rejected Avoidances ({feedbackSummary.dislikedOrRejected.length})
                </p>
                {feedbackSummary.dislikedOrRejected.length > 0 ? (
                  <ul className="mt-2 space-y-1 text-xs text-[#1C1C1B]">
                    {feedbackSummary.dislikedOrRejected.slice(0, 6).map((item) => (
                      <li key={item.id}>
                        • {item.title} ({item.feedback_status})
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-[#68645C]">
                    No rejected directions yet.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={deleteAnalysisId !== null}
        onOpenChange={(o) => !o && setDeleteAnalysisId(null)}
        title="Delete style analysis?"
        description="Permanently remove this Gemini observation record from your profile history."
        confirmLabel="Delete Analysis"
        onConfirm={handleDeleteAnalysis}
      />
    </div>
  );
}
