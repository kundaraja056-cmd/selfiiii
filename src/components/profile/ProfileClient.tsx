'use client';

import React, { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { FashionGlossaryDialog } from '@/components/profile/BeginnerGlossaryAndExamples';
import { DiscoverMyStyleWizard } from '@/components/profile/DiscoverMyStyleWizard';
import { StyleDirectionsPanel } from '@/components/profile/StyleDirectionsPanel';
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
import { Textarea } from '@/components/ui/textarea';
import { writeWardrobeCache } from '@/lib/cache/indexedDb';
import {
  BEGINNER_FIT_CHOICES,
  BEGINNER_OCCASION_CHOICES,
  CURRENCIES,
  FASHION_AESTHETICS,
  FASHION_TERM_GLOSSARY,
  getColourSwatch,
  MENSWEAR_COLOURS,
  PRODUCT_CATEGORIES,
  PROFILE_PHOTO_TYPES,
  SKIN_TONE_OPTIONS,
} from '@/lib/constants';
import type {
  AppearanceAnalysisRecord,
  PreferenceProvenanceMap,
  PreferenceProvenanceSource,
  ProfileBundle,
  ProfilePhotoRecord,
  ProfilePhotoType,
  ProfileRecord,
  StyleDirectionRecord,
  StylePreferenceRecord,
} from '@/lib/types';
import { uploadPrivateImageFile } from '@/lib/uploadHelper';

interface ProfileClientProps {
  userId: string;
  initialProfile: ProfileRecord | null;
  initialPhotos: ProfilePhotoRecord[];
  initialPreferences: StylePreferenceRecord[];
  geminiConfigured?: boolean;
  geminiModel?: string;
  initialDirections?: StyleDirectionRecord[];
  initialAnalyses?: AppearanceAnalysisRecord[];
}

type ProvenanceKind = keyof PreferenceProvenanceMap;

export function ProfileClient({
  userId,
  initialProfile,
  initialPhotos,
  initialPreferences,
  geminiConfigured = false,
  geminiModel = 'gemini-helium',
  initialDirections = [],
  initialAnalyses = [],
}: ProfileClientProps) {
  const { notify } = useToast();

  // Basic & optional physical info (existing DB fields preserved)
  const [name, setName] = useState(initialProfile?.name ?? '');
  const [height, setHeight] = useState(initialProfile?.height ?? '');
  const [weight, setWeight] = useState(initialProfile?.weight ?? '');
  const [chest, setChest] = useState(initialProfile?.chest ?? '');
  const [waist, setWaist] = useState(initialProfile?.waist ?? '');
  const [shoulders, setShoulders] = useState(initialProfile?.shoulders ?? '');
  const [inseam, setInseam] = useState(initialProfile?.inseam ?? '');
  const [collar, setCollar] = useState(initialProfile?.collar ?? '');

  const [sizeTop, setSizeTop] = useState(initialProfile?.preferred_sizes?.top ?? '');
  const [sizeBottom, setSizeBottom] = useState(initialProfile?.preferred_sizes?.bottom ?? '');
  const [sizeShoes, setSizeShoes] = useState(initialProfile?.preferred_sizes?.shoes ?? '');
  const [sizeJacket, setSizeJacket] = useState(initialProfile?.preferred_sizes?.jacket ?? '');
  const [skinTone, setSkinTone] = useState(initialProfile?.skin_tone ?? '');

  // Lifestyle & style preferences (all optional)
  const [occasions, setOccasions] = useState<string[]>(
    initialProfile?.preferred_occasions ?? [],
  );
  const [fitPreferences, setFitPreferences] = useState<string[]>(
    initialProfile?.fit_preferences ?? [],
  );
  const [favouriteCategories, setFavouriteCategories] = useState<string[]>(
    initialProfile?.favourite_categories ?? [],
  );
  const [preferredColours, setPreferredColours] = useState<string[]>(
    initialProfile?.preferred_colours ?? [],
  );
  const [customColour, setCustomColour] = useState('');
  const [aesthetics, setAesthetics] = useState<string[]>(
    initialPreferences.map((p) => p.aesthetic),
  );
  const [dislikedStyles, setDislikedStyles] = useState<string[]>(
    initialProfile?.disliked_styles ?? [],
  );
  const [dislikedInput, setDislikedInput] = useState('');
  const [styleNotes, setStyleNotes] = useState(initialProfile?.style_notes ?? '');

  // Budget & brands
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
  const [preferredBrands, setPreferredBrands] = useState<string[]>(
    initialProfile?.preferred_brands ?? [],
  );
  const [brandInput, setBrandInput] = useState('');

  // Provenance: confirmed by user vs AI suggestion
  const [provenance, setProvenance] = useState<PreferenceProvenanceMap>(() => ({
    aesthetics: {
      ...(initialProfile?.preference_provenance?.aesthetics ?? {}),
      ...Object.fromEntries(
        initialPreferences
          .filter((p) => !initialProfile?.preference_provenance?.aesthetics?.[p.aesthetic])
          .map((p) => [
            p.aesthetic,
            (p.notes === 'ai_suggested' ? 'ai_suggested' : 'confirmed') as PreferenceProvenanceSource,
          ]),
      ),
    },
    colours: { ...(initialProfile?.preference_provenance?.colours ?? {}) },
    fits: { ...(initialProfile?.preference_provenance?.fits ?? {}) },
    occasions: { ...(initialProfile?.preference_provenance?.occasions ?? {}) },
    categories: { ...(initialProfile?.preference_provenance?.categories ?? {}) },
  }));

  // Photos
  const [photos, setPhotos] = useState<ProfilePhotoRecord[]>(initialPhotos);
  const [uploadType, setUploadType] = useState<ProfilePhotoType>('profile');
  const [photoCaption, setPhotoCaption] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProfilePhotoRecord | null>(null);
  const [deletingPhoto, setDeletingPhoto] = useState(false);
  const [privacySettings, setPrivacySettings] = useState(
    initialProfile?.privacy_settings ?? {
      share_photos_with_ai: false,
      share_wardrobe_with_ai: false,
      share_products_with_ai: true,
      share_photos_with_tryon: false,
    },
  );

  // Discovery Wizard & Style Directions
  const hasAnyPrefs =
    initialPreferences.length > 0 ||
    (initialProfile?.preferred_colours?.length ?? 0) > 0 ||
    (initialProfile?.fit_preferences?.length ?? 0) > 0 ||
    initialDirections.length > 0;
  const [wizardOpen, setWizardOpen] = useState(!hasAnyPrefs);
  const [directions, setDirections] = useState<StyleDirectionRecord[]>(initialDirections);
  const [analyses, setAnalyses] = useState<AppearanceAnalysisRecord[]>(initialAnalyses);
  const [welcomeNote, setWelcomeNote] = useState('');
  const [nextStepTip, setNextStepTip] = useState('');
  const [requestingAlternatives, setRequestingAlternatives] = useState(false);
  const [provenanceBusyKey, setProvenanceBusyKey] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [resetLearnOpen, setResetLearnOpen] = useState<'ai_suggestions_only' | 'all_learned' | null>(null);
  const [resettingLearn, setResettingLearn] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleRequestAlternatives = async () => {
    setRequestingAlternatives(true);
    try {
      const usePhotos = privacySettings.share_photos_with_ai === true && photos.length > 0;
      const res = await fetch('/api/profile/discover-style', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          onboardingAnswers: {
            occasions,
            fit_feels: fitPreferences,
            liked_colours: preferredColours,
            disliked_colours_or_styles: dislikedStyles,
            impression_goals: [],
            budget_tier: '',
            daily_lifestyle_note: styleNotes,
            skipped_questions: [],
          },
          budgetCurrency,
          budgetMaxItem: budgetMaxItem ? Number(budgetMaxItem) : null,
          budgetMonthly: budgetMonthly ? Number(budgetMonthly) : null,
          usePhotos,
          photoIds: usePhotos ? photos.slice(0, 2).map((p) => p.id) : [],
          skipToAi: false,
          requestAlternatives: true,
          saveAnswersToProfile: false,
        }),
      });
      const json = (await res.json()) as {
        discovery?: { welcome_note: string; next_step_tip: string };
        directions?: StyleDirectionRecord[];
        bundle?: ProfileBundle;
        error?: string;
      };
      if (!res.ok || !json.directions || !json.bundle) {
        throw new Error(json.error ?? 'Could not request alternative style directions.');
      }
      setDirections((prev) => [...json.directions!, ...prev]);
      if (json.discovery?.welcome_note) setWelcomeNote(json.discovery.welcome_note);
      if (json.discovery?.next_step_tip) setNextStepTip(json.discovery.next_step_tip);
      applyBundleToState(json.bundle);
      notify('Generated fresh alternative style directions.', 'success');
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Unable to request alternative directions.',
        'error',
      );
    } finally {
      setRequestingAlternatives(false);
    }
  };

  const applyBundleToState = (bundle: ProfileBundle) => {
    const prof = bundle.profile;
    if (prof) {
      if (prof.name) setName(prof.name);
      setPreferredColours(prof.preferred_colours ?? []);
      setFitPreferences(prof.fit_preferences ?? []);
      setOccasions(prof.preferred_occasions ?? []);
      setFavouriteCategories(prof.favourite_categories ?? []);
      setDislikedStyles(prof.disliked_styles ?? []);
      setStyleNotes(prof.style_notes ?? '');
      setBudgetCurrency(prof.shopping_budget_currency ?? '₹');
      setBudgetMaxItem(
        prof.shopping_budget_max_item != null ? String(prof.shopping_budget_max_item) : '',
      );
      setBudgetMonthly(
        prof.shopping_budget_monthly != null ? String(prof.shopping_budget_monthly) : '',
      );
      setPrivacySettings(prof.privacy_settings);
      setProvenance({
        aesthetics: { ...(prof.preference_provenance?.aesthetics ?? {}) },
        colours: { ...(prof.preference_provenance?.colours ?? {}) },
        fits: { ...(prof.preference_provenance?.fits ?? {}) },
        occasions: { ...(prof.preference_provenance?.occasions ?? {}) },
        categories: { ...(prof.preference_provenance?.categories ?? {}) },
      });
      void writeWardrobeCache(userId, 'profile_summary', prof);
    }
    setAesthetics(bundle.style_preferences.map((s) => s.aesthetic));
  };

  const getSource = (kind: ProvenanceKind, value: string): PreferenceProvenanceSource =>
    provenance[kind]?.[value] ?? 'confirmed';

  const setConfirmedProvenance = (kind: ProvenanceKind, value: string) => {
    setProvenance((prev) => ({
      ...prev,
      [kind]: { ...(prev[kind] ?? {}), [value]: 'confirmed' },
    }));
  };

  const toggleConfirmedValue = (
    kind: ProvenanceKind,
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    value: string,
  ) => {
    const currentByKind: Record<ProvenanceKind, string[]> = {
      occasions,
      fits: fitPreferences,
      colours: preferredColours,
      aesthetics,
      categories: favouriteCategories,
    };
    if (!currentByKind[kind].includes(value)) {
      setConfirmedProvenance(kind, value);
    }
    setter((prev) =>
      prev.includes(value) ? prev.filter((x) => x !== value) : [...prev, value],
    );
  };

  const addCustomColour = () => {
    const clean = customColour.trim();
    if (!clean) return;
    if (!preferredColours.includes(clean)) {
      setPreferredColours((prev) => [...prev, clean]);
    }
    setConfirmedProvenance('colours', clean);
    setCustomColour('');
  };

  const addBrand = () => {
    const clean = brandInput.trim();
    if (!clean) return;
    if (!preferredBrands.includes(clean)) {
      setPreferredBrands((prev) => [...prev, clean]);
    }
    setBrandInput('');
  };

  const addDislikedStyle = () => {
    const clean = dislikedInput.trim();
    if (!clean) return;
    if (!dislikedStyles.includes(clean)) {
      setDislikedStyles((prev) => [...prev, clean]);
    }
    setDislikedInput('');
  };

  const pendingSuggestions = useMemo(() => {
    const items: Array<{ kind: ProvenanceKind; label: string; value: string }> = [];
    const pairs: Array<[ProvenanceKind, string, string[]]> = [
      ['aesthetics', 'Style Direction', aesthetics],
      ['colours', 'Colour', preferredColours],
      ['fits', 'Fit', fitPreferences],
      ['occasions', 'Occasion', occasions],
      ['categories', 'Garment Type', favouriteCategories],
    ];
    for (const [kind, label, list] of pairs) {
      for (const value of list) {
        if (provenance[kind]?.[value] === 'ai_suggested') {
          items.push({ kind, label, value });
        }
      }
    }
    return items;
  }, [aesthetics, preferredColours, fitPreferences, occasions, favouriteCategories, provenance]);

  const handleSuggestionReview = async (
    mode: 'confirm_preference' | 'dismiss_preference',
    kind: ProvenanceKind,
    value: string,
  ) => {
    const busyKey = `${mode}:${kind}:${value}`;
    setProvenanceBusyKey(busyKey);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          [mode]: { kind, value },
        }),
      });
      const json = (await res.json()) as {
        profile?: ProfileRecord;
        style_preferences?: StylePreferenceRecord[];
        photos?: ProfilePhotoRecord[];
        error?: string;
      };
      if (!res.ok) throw new Error(json.error ?? 'Could not update preference.');
      if (json.profile && json.style_preferences) {
        applyBundleToState({
          profile: json.profile,
          photos: json.photos ?? photos,
          style_preferences: json.style_preferences,
        });
      }
      notify(
        mode === 'confirm_preference'
          ? `Confirmed "${value}" as part of your personal profile.`
          : `Removed AI suggestion "${value}".`,
        'success',
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed.', 'error');
    } finally {
      setProvenanceBusyKey(null);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!name.trim()) {
      setFormError('Your display name is required.');
      return;
    }

    const parsedMax = budgetMaxItem.trim() ? Number(budgetMaxItem) : null;
    const parsedMonthly = budgetMonthly.trim() ? Number(budgetMonthly) : null;

    if (
      (parsedMax !== null && (Number.isNaN(parsedMax) || parsedMax < 0)) ||
      (parsedMonthly !== null && (Number.isNaN(parsedMonthly) || parsedMonthly < 0))
    ) {
      setFormError('Budget values must be positive numbers.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        height: height.trim(),
        weight: weight.trim() || null,
        chest: chest.trim() || null,
        waist: waist.trim() || null,
        shoulders: shoulders.trim() || null,
        inseam: inseam.trim() || null,
        collar: collar.trim() || null,
        preferred_sizes: {
          top: sizeTop.trim() || undefined,
          bottom: sizeBottom.trim() || undefined,
          shoes: sizeShoes.trim() || undefined,
          jacket: sizeJacket.trim() || undefined,
        },
        skin_tone: skinTone.trim(),
        preferred_colours: preferredColours,
        shopping_budget_currency: budgetCurrency,
        shopping_budget_max_item: parsedMax,
        shopping_budget_monthly: parsedMonthly,
        preferred_brands: preferredBrands,
        fit_preferences: fitPreferences,
        favourite_categories: favouriteCategories,
        preferred_occasions: occasions,
        disliked_styles: dislikedStyles,
        style_notes: styleNotes.trim(),
        preference_provenance: provenance,
        privacy_settings: privacySettings,
        aesthetics,
      };

      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        profile?: ProfileRecord;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error ?? 'Failed to save profile.');
      }
      if (json.profile) {
        void writeWardrobeCache(userId, 'profile_summary', json.profile);
      }
      notify('Personal style profile saved.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save profile.';
      setFormError(msg);
      notify(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const { storage_path } = await uploadPrivateImageFile(file, 'profile');
      const res = await fetch('/api/profile/photos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          photo_type: uploadType,
          storage_path,
          caption: photoCaption.trim(),
        }),
      });
      const json = (await res.json()) as { photo?: ProfilePhotoRecord; error?: string };
      if (!res.ok || !json.photo) {
        throw new Error(json.error ?? 'Failed to link uploaded photograph.');
      }
      setPhotos((prev) => [json.photo!, ...prev]);
      setPhotoCaption('');
      notify('Private reference photograph saved.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Photo upload failed.', 'error');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const confirmDeletePhoto = async () => {
    if (!deleteTarget) return;
    setDeletingPhoto(true);
    try {
      const res = await fetch(`/api/profile/photos?id=${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const json = (await res.json()) as { error?: string };
        throw new Error(json.error ?? 'Failed to delete photograph.');
      }
      setPhotos((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      setDeleteTarget(null);
      notify('Photograph removed from private storage.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to delete photograph.', 'error');
    } finally {
      setDeletingPhoto(false);
    }
  };

  const latestAnalysis = analyses[0] ?? null;

  return (
    <div className="space-y-10">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#E5E0D8] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#8C7E6E]">
            Personal Stylist Onboarding
          </p>
          <h1 className="font-editorial mt-1 text-3xl text-[#1C1C1B] sm:text-4xl">
            My Fashion Profile
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#68645C]">
            Start from zero fashion knowledge — answer a few simple everyday questions (or skip
            any you&apos;re unsure about), review AI-suggested style directions, and confirm only
            what feels like you.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button asChild variant="default" size="sm">
            <Link href="/discover-style">
              <Wand2 className="h-4 w-4" />
              3-Mode Discovery Studio
            </Link>
          </Button>
          <FashionGlossaryDialog triggerLabel="Style Terms Explained" variant="outline" />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setWizardOpen((v) => !v)}
          >
            {wizardOpen ? (
              <>
                <ChevronUp className="h-4 w-4" />
                Hide Guide
              </>
            ) : (
              <>
                <ChevronDown className="h-4 w-4" />
                Discover My Style
              </>
            )}
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/style-analysis">
              <Eye className="h-4 w-4" />
              Photo Analysis
            </Link>
          </Button>
          <Button asChild variant="dark" size="sm">
            <Link href="/stylist">
              <Sparkles className="h-4 w-4" />
              Ask AI Stylist
            </Link>
          </Button>
        </div>
      </div>

      {/* Clear Distinction Banner: User-Confirmed vs AI-Suggested */}
      {pendingSuggestions.length > 0 && (
        <Card className="border-[#E4DACD] bg-[#FAF7F0]">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#7D6652]">
                <Sparkles className="h-4 w-4" />
                <span className="text-[11px] font-medium uppercase tracking-[0.2em]">
                  AI Suggestions Pending Your Review ({pendingSuggestions.length})
                </span>
              </div>
              <Badge variant="taupe">Not confirmed yet</Badge>
            </div>
            <CardDescription className="text-xs text-[#68645C]">
              These preferences were suggested by AI to help you get started. Confirm the ones you
              like or dismiss the rest — confirmed items appear with a green checkmark.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {pendingSuggestions.map((item) => {
              const busyConfirm =
                provenanceBusyKey === `confirm_preference:${item.kind}:${item.value}`;
              const busyDismiss =
                provenanceBusyKey === `dismiss_preference:${item.kind}:${item.value}`;
              return (
                <div
                  key={`${item.kind}:${item.value}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E4DACD] bg-white py-1 pl-3 pr-1.5 text-xs text-[#1C1C1B]"
                >
                  <span className="text-[10px] font-medium uppercase tracking-wider text-[#7D6652]">
                    {item.label}:
                  </span>
                  <span className="font-medium">{item.value}</span>
                  <button
                    type="button"
                    disabled={busyConfirm || busyDismiss}
                    onClick={() =>
                      handleSuggestionReview('confirm_preference', item.kind, item.value)
                    }
                    className="rounded-full bg-[#EEF1EB] p-1 text-[#45513D] hover:bg-[#D5DDD0]"
                    aria-label={`Confirm suggestion ${item.value}`}
                    title="Confirm into profile"
                  >
                    <Check className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={busyConfirm || busyDismiss}
                    onClick={() =>
                      handleSuggestionReview('dismiss_preference', item.kind, item.value)
                    }
                    className="rounded-full bg-[#F9EAE8] p-1 text-[#9B3B32] hover:bg-[#F1D5D1]"
                    aria-label={`Dismiss suggestion ${item.value}`}
                    title="Dismiss AI suggestion"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Guided "Discover My Style" Onboarding Wizard */}
      {wizardOpen && (
        <DiscoverMyStyleWizard
          geminiConfigured={geminiConfigured}
          geminiModel={geminiModel}
          initialProfile={initialProfile}
          photos={photos}
          onPhotoUploaded={(newPhoto) => setPhotos((prev) => [newPhoto, ...prev])}
          onConsentChanged={(consent) =>
            setPrivacySettings((prev) => ({ ...prev, share_photos_with_ai: consent }))
          }
          onDiscoveryCompleted={(payload) => {
            setDirections(payload.directions);
            if (payload.savedAnalysis) {
              setAnalyses((prev) => [payload.savedAnalysis!, ...prev]);
            }
            setWelcomeNote(payload.welcomeNote);
            setNextStepTip(payload.nextStepTip);
            applyBundleToState(payload.bundle);
          }}
        />
      )}

      {/* 2–3 Personal Style Directions & Respectful Photo Notes */}
      <StyleDirectionsPanel
        directions={directions}
        latestAnalysis={latestAnalysis}
        welcomeNote={welcomeNote}
        nextStepTip={nextStepTip}
        geminiConfigured={geminiConfigured}
        requestingAlternatives={requestingAlternatives}
        onRequestAlternatives={handleRequestAlternatives}
        onDirectionUpdated={(updatedDir, updatedBundle, wasCombined) => {
          if (wasCombined) {
            setDirections((prev) => [updatedDir, ...prev]);
          } else {
            setDirections((prev) =>
              prev.map((d) => (d.id === updatedDir.id ? updatedDir : d)),
            );
          }
          applyBundleToState(updatedBundle);
        }}
        onAnalysisConfirmed={(updatedAnalysis) => {
          setAnalyses((prev) =>
            prev.map((a) => (a.id === updatedAnalysis.id ? updatedAnalysis : a)),
          );
        }}
      />

      {/* Learned Preferences & Feedback Reset Controls */}
      <Card className="border-[#E5E0D8] bg-[#FAF8F4]">
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-[#8C7E6E]">
              Learned Style Memory Controls
            </p>
            <p className="mt-0.5 text-xs text-[#68645C]">
              Edit your preferences freely below, clear unconfirmed AI guesses while keeping
              confirmed choices, or reset all learned discovery history.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pendingSuggestions.length === 0}
              onClick={() => setResetLearnOpen('ai_suggestions_only')}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Clear AI Suggestions ({pendingSuggestions.length})
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setResetLearnOpen('all_learned')}
            >
              <Trash2 className="h-3.5 w-3.5 text-[#9B3B2E]" />
              Reset All Learned Feedback
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Private Reference Photographs */}
      <Card className="border-[#E5E0D8] bg-white">
        <CardHeader>
          <CardTitle>Private Reference Photographs (Optional)</CardTitle>
          <CardDescription>
            Photos stay private in Supabase Storage and are never judged negatively or used to
            estimate body measurements. Upload any angles you&apos;d like your AI stylist to keep
            in mind.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-3 rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] p-4 sm:grid-cols-[180px_1fr_auto] sm:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="photo-slot">Angle / Slot</Label>
              <Select
                value={uploadType}
                onValueChange={(v) => setUploadType(v as ProfilePhotoType)}
              >
                <SelectTrigger id="photo-slot">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROFILE_PHOTO_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="photo-caption">Caption (optional)</Label>
              <Input
                id="photo-caption"
                value={photoCaption}
                onChange={(e) => setPhotoCaption(e.target.value)}
                placeholder="e.g. Everyday outfit photo in daylight"
              />
            </div>

            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="hidden"
                id="profile-photo-upload"
              />
              <Button
                type="button"
                variant="dark"
                disabled={uploadingPhoto}
                onClick={() => fileInputRef.current?.click()}
                className="w-full sm:w-auto"
              >
                <Upload className="h-4 w-4" />
                {uploadingPhoto ? 'Uploading...' : 'Upload Photo'}
              </Button>
            </div>
          </div>

          {photos.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
              {photos.map((photo) => {
                const slotLabel =
                  PROFILE_PHOTO_TYPES.find((t) => t.value === photo.photo_type)?.label ??
                  photo.photo_type;
                return (
                  <div
                    key={photo.id}
                    className="group overflow-hidden rounded-2xl border border-[#E5E0D8] bg-[#FAF8F4]"
                  >
                    <div className="relative aspect-[3/4] bg-[#EFEAE0]">
                      {photo.signed_url ? (
                        <img
                          src={photo.signed_url}
                          alt={photo.caption || slotLabel}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-xs text-[#78746C]">
                          Signed URL unavailable
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(photo)}
                        className="absolute right-2.5 top-2.5 rounded-full bg-white/90 p-1.5 text-[#9B3B2E] shadow-sm transition hover:bg-white"
                        aria-label={`Delete ${slotLabel} photo`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="space-y-1 p-3">
                      <Badge variant="taupe">{slotLabel}</Badge>
                      {photo.caption && (
                        <p className="line-clamp-2 text-xs text-[#68645C]">{photo.caption}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#D6CEC2] py-8 text-center">
              <Camera className="h-7 w-7 text-[#8C7E6E]" strokeWidth={1.5} />
              <p className="mt-2 text-sm font-medium text-[#1C1C1B]">
                No reference photos uploaded yet (completely optional)
              </p>
              <p className="mt-1 text-xs text-[#68645C]">
                Add one anytime if you want gentle outfit &amp; colour observations or Virtual
                Try-On later.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Complete Editable Fashion Profile Form (Every preference optional; all fields kept) */}
      <form onSubmit={handleSaveProfile} className="space-y-8">
        {formError && (
          <div
            role="alert"
            className="rounded-xl border border-[#C87D72] bg-[#FBECEB] px-4 py-3 text-sm text-[#7D2F27]"
          >
            {formError}
          </div>
        )}

        {/* Everyday Life, Fit & Dislikes */}
        <Card className="border-[#E5E0D8] bg-white">
          <CardHeader>
            <CardTitle>Everyday Life, Comfort &amp; Dislikes</CardTitle>
            <CardDescription>
              All style questions are optional — pick only what feels right, and skip anything you
              haven&apos;t figured out yet.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="prof-name">
                  Full Name <span className="text-[#9B3B2E]">*</span>
                </Label>
                <Input
                  id="prof-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Aarav Kapoor"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prof-style-notes">
                  Daily Routine or Weather Notes (optional)
                </Label>
                <Input
                  id="prof-style-notes"
                  value={styleNotes}
                  onChange={(e) => setStyleNotes(e.target.value)}
                  placeholder="e.g. Warm campus weather, prefer cotton over wool"
                />
              </div>
            </div>

            {/* Daily Occasions */}
            <div className="space-y-2.5 border-t border-[#ECE7DE] pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label>Where You Dress For (optional)</Label>
                <span className="text-[11px] text-[#78746C]">
                  Confirmed items stay checked · AI suggestions stay labeled
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {BEGINNER_OCCASION_CHOICES.map((occ) => {
                  const selected = occasions.includes(occ.mappedOccasion);
                  const src = getSource('occasions', occ.mappedOccasion);
                  return (
                    <button
                      key={occ.id}
                      type="button"
                      onClick={() =>
                        toggleConfirmedValue('occasions', setOccasions, occ.mappedOccasion)
                      }
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition ${
                        selected
                          ? src === 'ai_suggested'
                            ? 'border-[#C9A87C] bg-[#FAF3E6] text-[#6B502D]'
                            : 'border-[#55614C] bg-[#EEF1EB] font-medium text-[#3E4A36]'
                          : 'border-[#E5E0D8] bg-white text-[#4D4942] hover:bg-[#FAF8F4]'
                      }`}
                    >
                      {selected &&
                        (src === 'ai_suggested' ? (
                          <Sparkles className="h-3 w-3" />
                        ) : (
                          <CheckCircle2 className="h-3 w-3" />
                        ))}
                      <span>{occ.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Comfort & Fit */}
            <div className="space-y-2.5 border-t border-[#ECE7DE] pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label>Comfortable Fits (optional)</Label>
                <FashionGlossaryDialog
                  triggerLabel="What do fit names mean?"
                  initialFilter="Garment & Fit Term"
                  variant="ghost"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {BEGINNER_FIT_CHOICES.map((fit) => {
                  const selected = fitPreferences.includes(fit.mappedFit);
                  const src = getSource('fits', fit.mappedFit);
                  return (
                    <button
                      key={fit.id}
                      type="button"
                      onClick={() =>
                        toggleConfirmedValue('fits', setFitPreferences, fit.mappedFit)
                      }
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition ${
                        selected
                          ? src === 'ai_suggested'
                            ? 'border-[#C9A87C] bg-[#FAF3E6] text-[#6B502D]'
                            : 'border-[#1C1C1B] bg-[#1C1C1B] text-[#F8F6F1]'
                          : 'border-[#E5E0D8] bg-[#FAF8F4] text-[#4D4942] hover:bg-[#EFEAE0]'
                      }`}
                    >
                      {selected &&
                        (src === 'ai_suggested' ? (
                          <Sparkles className="h-3 w-3" />
                        ) : (
                          <Check className="h-3 w-3" />
                        ))}
                      <span>
                        {fit.everydayTitle}{' '}
                        <span className="opacity-70">({fit.mappedFit})</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dislikes */}
            <div className="space-y-2.5 border-t border-[#ECE7DE] pt-5">
              <Label htmlFor="prof-dislike-input">
                Styles, Cuts or Colours You Avoid (optional)
              </Label>
              <div className="flex max-w-md gap-2">
                <Input
                  id="prof-dislike-input"
                  value={dislikedInput}
                  onChange={(e) => setDislikedInput(e.target.value)}
                  placeholder="e.g. Tight skinny jeans, neon yellow, big logos"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addDislikedStyle();
                    }
                  }}
                />
                <Button type="button" variant="outline" onClick={addDislikedStyle}>
                  <Plus className="h-4 w-4" />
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
                        aria-label={`Remove dislike ${item}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Colours, Categories & Optional Aesthetics */}
        <Card className="border-[#E5E0D8] bg-white">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Colours &amp; Style Directions (All Optional)</CardTitle>
                <CardDescription>
                  Green checkmarks are confirmed by you. Amber badges are AI starting suggestions
                  that you can confirm or replace anytime.
                </CardDescription>
              </div>
              <FashionGlossaryDialog triggerLabel="See Outfit Examples" variant="outline" />
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Colours */}
            <div className="space-y-3">
              <Label>Preferred Colours (optional)</Label>
              <div className="flex flex-wrap gap-2">
                {MENSWEAR_COLOURS.map((colour) => {
                  const selected = preferredColours.includes(colour.name);
                  const src = getSource('colours', colour.name);
                  return (
                    <button
                      key={colour.name}
                      type="button"
                      onClick={() =>
                        toggleConfirmedValue('colours', setPreferredColours, colour.name)
                      }
                      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition-colors ${
                        selected
                          ? src === 'ai_suggested'
                            ? 'border-[#C9A87C] bg-[#FAF3E6] text-[#6B502D]'
                            : 'border-[#1C1C1B] bg-[#1C1C1B] text-[#F8F6F1]'
                          : 'border-[#E5E0D8] bg-white text-[#1C1C1B] hover:bg-[#F3EFE8]'
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-black/15"
                        style={{ backgroundColor: colour.hex }}
                      />
                      <span>{colour.name}</span>
                      {selected &&
                        (src === 'ai_suggested' ? (
                          <Sparkles className="h-3 w-3" />
                        ) : (
                          <Check className="h-3 w-3" />
                        ))}
                    </button>
                  );
                })}
                {preferredColours
                  .filter((c) => !MENSWEAR_COLOURS.some((m) => m.name === c))
                  .map((custom) => {
                    const src = getSource('colours', custom);
                    return (
                      <button
                        key={custom}
                        type="button"
                        onClick={() =>
                          toggleConfirmedValue('colours', setPreferredColours, custom)
                        }
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs ${
                          src === 'ai_suggested'
                            ? 'border-[#C9A87C] bg-[#FAF3E6] text-[#6B502D]'
                            : 'border-[#1C1C1B] bg-[#1C1C1B] text-[#F8F6F1]'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: getColourSwatch(custom) }}
                        />
                        {custom}
                        <X className="h-3 w-3" />
                      </button>
                    );
                  })}
              </div>
              <div className="flex max-w-sm gap-2">
                <Input
                  value={customColour}
                  onChange={(e) => setCustomColour(e.target.value)}
                  placeholder="Add custom colour (e.g. Ecru)"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomColour();
                    }
                  }}
                />
                <Button type="button" variant="outline" onClick={addCustomColour}>
                  <Plus className="h-4 w-4" />
                  Add
                </Button>
              </div>
            </div>

            {/* Optional Fashion Aesthetics with Plain-English Explanations */}
            <div className="space-y-3 border-t border-[#ECE7DE] pt-5">
              <div>
                <Label>Style Directions / Aesthetics (optional — skip if unsure)</Label>
                <p className="mt-0.5 text-xs text-[#68645C]">
                  Each button shows a short everyday explanation so you never have to guess what a
                  fashion word means.
                </p>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {FASHION_AESTHETICS.map((aes) => {
                  const selected = aesthetics.includes(aes);
                  const src = getSource('aesthetics', aes);
                  const glossary = FASHION_TERM_GLOSSARY.find(
                    (g) => g.term.toLowerCase() === aes.toLowerCase(),
                  );
                  return (
                    <button
                      key={aes}
                      type="button"
                      onClick={() => toggleConfirmedValue('aesthetics', setAesthetics, aes)}
                      className={`space-y-1 rounded-2xl border p-3 text-left transition-colors ${
                        selected
                          ? src === 'ai_suggested'
                            ? 'border-[#C9A87C] bg-[#FAF3E6] text-[#5B4223]'
                            : 'border-[#55614C] bg-[#55614C] text-[#F8F6F1]'
                          : 'border-[#E5E0D8] bg-[#FAF8F4] text-[#4D4942] hover:bg-[#EFEAE0]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">{aes}</span>
                        {selected && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium">
                            {src === 'ai_suggested' ? (
                              <>
                                <Sparkles className="h-3 w-3" />
                                AI Draft
                              </>
                            ) : (
                              <>
                                <Check className="h-3 w-3" />
                                Confirmed
                              </>
                            )}
                          </span>
                        )}
                      </div>
                      {glossary && (
                        <p
                          className={`text-[11px] leading-snug ${
                            selected && src !== 'ai_suggested'
                              ? 'text-[#E5EAE0]'
                              : 'text-[#68645C]'
                          }`}
                        >
                          {glossary.plainMeaning}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Starter / Favourite Categories (optional) */}
            <div className="space-y-2.5 border-t border-[#ECE7DE] pt-5">
              <Label>Clothing Types You Want Help With (optional)</Label>
              <div className="flex flex-wrap gap-2">
                {PRODUCT_CATEGORIES.map((cat) => {
                  const selected = favouriteCategories.includes(cat);
                  const src = getSource('categories', cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() =>
                        toggleConfirmedValue('categories', setFavouriteCategories, cat)
                      }
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition ${
                        selected
                          ? src === 'ai_suggested'
                            ? 'border-[#C9A87C] bg-[#FAF3E6] text-[#6B502D]'
                            : 'border-[#55614C] bg-[#EEF1EB] font-medium text-[#3E4A36]'
                          : 'border-[#E5E0D8] bg-white text-[#4D4942] hover:bg-[#FAF8F4]'
                      }`}
                    >
                      {selected &&
                        (src === 'ai_suggested' ? (
                          <Sparkles className="h-3 w-3" />
                        ) : (
                          <Check className="h-3 w-3" />
                        ))}
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Budget & Brands */}
        <Card className="border-[#E5E0D8] bg-white">
          <CardHeader>
            <CardTitle>Clothing Budget &amp; Brands (Optional)</CardTitle>
            <CardDescription>
              Helps keep product verdicts and outfit ideas realistic for your wallet.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="budget-curr">Currency</Label>
                <Select value={budgetCurrency} onValueChange={setBudgetCurrency}>
                  <SelectTrigger id="budget-curr">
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
                <Label htmlFor="budget-max">Max Per Garment</Label>
                <Input
                  id="budget-max"
                  type="number"
                  min="0"
                  step="any"
                  value={budgetMaxItem}
                  onChange={(e) => setBudgetMaxItem(e.target.value)}
                  placeholder="e.g. 3500"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="budget-monthly">Monthly Budget</Label>
                <Input
                  id="budget-monthly"
                  type="number"
                  min="0"
                  step="any"
                  value={budgetMonthly}
                  onChange={(e) => setBudgetMonthly(e.target.value)}
                  placeholder="e.g. 10000"
                />
              </div>
            </div>

            <div className="space-y-3 border-t border-[#ECE7DE] pt-5">
              <Label htmlFor="brand-input">Preferred Brands (if any — optional)</Label>
              <div className="flex max-w-md gap-2">
                <Input
                  id="brand-input"
                  value={brandInput}
                  onChange={(e) => setBrandInput(e.target.value)}
                  placeholder="e.g. Uniqlo, Zara, Westside, local favourites"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addBrand();
                    }
                  }}
                />
                <Button type="button" variant="outline" onClick={addBrand}>
                  Add Brand
                </Button>
              </div>
              {preferredBrands.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {preferredBrands.map((brand) => (
                    <Badge key={brand} variant="outline" className="gap-1.5 pr-1.5">
                      <span>{brand}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setPreferredBrands((prev) => prev.filter((b) => b !== brand))
                        }
                        className="rounded-full p-0.5 hover:bg-[#EFEAE0]"
                        aria-label={`Remove ${brand}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Optional Sizes, Height & Measurements */}
        <Card className="border-[#E5E0D8] bg-white">
          <CardHeader>
            <CardTitle>Everyday Sizes &amp; Optional Measurements</CardTitle>
            <CardDescription>
              Leave anything blank if you don&apos;t know it yet. Photographs are never used to
              guess measurements or sizes.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="sz-top">Usual Top / Shirt Size</Label>
                <Input
                  id="sz-top"
                  value={sizeTop}
                  onChange={(e) => setSizeTop(e.target.value)}
                  placeholder="e.g. M or L"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sz-bottom">Usual Jeans / Pant Size</Label>
                <Input
                  id="sz-bottom"
                  value={sizeBottom}
                  onChange={(e) => setSizeBottom(e.target.value)}
                  placeholder="e.g. 32"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sz-shoes">Shoe Size</Label>
                <Input
                  id="sz-shoes"
                  value={sizeShoes}
                  onChange={(e) => setSizeShoes(e.target.value)}
                  placeholder="e.g. UK 9 / US 10"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sz-jacket">Jacket Size (optional)</Label>
                <Input
                  id="sz-jacket"
                  value={sizeJacket}
                  onChange={(e) => setSizeJacket(e.target.value)}
                  placeholder="e.g. M or 40"
                />
              </div>
            </div>

            <div className="grid gap-4 border-t border-[#ECE7DE] pt-5 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="prof-height">Height (optional)</Label>
                <Input
                  id="prof-height"
                  value={height}
                  onChange={(e) => setHeight(e.target.value)}
                  placeholder="e.g. 5'10'' or 178 cm"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prof-weight">Weight (optional)</Label>
                <Input
                  id="prof-weight"
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                  placeholder="Optional"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="skin-tone-select">Skin Tone (optional)</Label>
                <Select value={skinTone || undefined} onValueChange={setSkinTone}>
                  <SelectTrigger id="skin-tone-select">
                    <SelectValue placeholder="Skip or choose if you know it" />
                  </SelectTrigger>
                  <SelectContent>
                    {SKIN_TONE_OPTIONS.map((tone) => (
                      <SelectItem key={tone} value={tone}>
                        {tone}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-5">
              <div className="space-y-1.5">
                <Label htmlFor="m-chest">Chest (optional)</Label>
                <Input
                  id="m-chest"
                  value={chest}
                  onChange={(e) => setChest(e.target.value)}
                  placeholder="Optional"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="m-waist">Waist (optional)</Label>
                <Input
                  id="m-waist"
                  value={waist}
                  onChange={(e) => setWaist(e.target.value)}
                  placeholder="Optional"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="m-shoulders">Shoulders (optional)</Label>
                <Input
                  id="m-shoulders"
                  value={shoulders}
                  onChange={(e) => setShoulders(e.target.value)}
                  placeholder="Optional"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="m-inseam">Inseam (optional)</Label>
                <Input
                  id="m-inseam"
                  value={inseam}
                  onChange={(e) => setInseam(e.target.value)}
                  placeholder="Optional"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="m-collar">Collar (optional)</Label>
                <Input
                  id="m-collar"
                  value={collar}
                  onChange={(e) => setCollar(e.target.value)}
                  placeholder="Optional"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" variant="dark" size="lg" disabled={saving}>
            <Save className="h-4 w-4" />
            {saving ? 'Saving Profile...' : 'Save Fashion Profile'}
          </Button>
        </div>
      </form>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete reference photograph?"
        description="This permanently removes the photograph record and deletes the private image file from Supabase Storage."
        confirmLabel="Delete Photograph"
        loading={deletingPhoto}
        onConfirm={confirmDeletePhoto}
      />

      <ConfirmDialog
        open={resetLearnOpen !== null}
        onOpenChange={(o) => !o && setResetLearnOpen(null)}
        title={
          resetLearnOpen === 'ai_suggestions_only'
            ? 'Clear unconfirmed AI suggestions?'
            : 'Reset all learned feedback & discovery history?'
        }
        description={
          resetLearnOpen === 'ai_suggestions_only'
            ? 'Removes items marked as AI Suggestions while preserving all preferences you confirmed yourself.'
            : 'Resets AI suggestions, visual outfit reactions, conversational discovery history, photo observations, and recommendation feedback while keeping your closet items, Discover products, and profile photos.'
        }
        confirmLabel="Reset Learned Data"
        loading={resettingLearn}
        onConfirm={async () => {
          if (!resetLearnOpen) return;
          setResettingLearn(true);
          try {
            const res = await fetch('/api/profile/reset-learning', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ scope: resetLearnOpen }),
            });
            const json = (await res.json()) as { bundle?: ProfileBundle; error?: string };
            if (!res.ok || !json.bundle) throw new Error(json.error ?? 'Reset failed');
            applyBundleToState(json.bundle);
            if (resetLearnOpen === 'all_learned') {
              setDirections([]);
              setAnalyses([]);
            }
            setResetLearnOpen(null);
            notify('Learned style preferences reset cleanly.', 'success');
          } catch (err) {
            notify(err instanceof Error ? err.message : 'Unable to reset preferences.', 'error');
          } finally {
            setResettingLearn(false);
          }
        }}
      />
    </div>
  );
}
