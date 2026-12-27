'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import {
  Camera,
  Check,
  Eye,
  Info,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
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
import { PROFILE_PHOTO_TYPES } from '@/lib/constants';
import type {
  AppearanceAnalysisRecord,
  ProfilePhotoRecord,
  ProfilePhotoType,
  ProfileRecord,
} from '@/lib/types';
import { uploadPrivateImageFile } from '@/lib/uploadHelper';

interface AppearanceAnalysisModeProps {
  geminiConfigured: boolean;
  geminiModel: string;
  initialProfile: ProfileRecord | null;
  photos: ProfilePhotoRecord[];
  analyses: AppearanceAnalysisRecord[];
  onPhotoUploaded: (photo: ProfilePhotoRecord) => void;
  onConsentChanged: (consent: boolean) => void;
  onAnalysisCreated: (analysis: AppearanceAnalysisRecord) => void;
  onAnalysisConfirmed: (analysis: AppearanceAnalysisRecord) => void;
}

export function AppearanceAnalysisMode({
  geminiConfigured,
  geminiModel,
  initialProfile,
  photos,
  analyses,
  onPhotoUploaded,
  onConsentChanged,
  onAnalysisCreated,
  onAnalysisConfirmed,
}: AppearanceAnalysisModeProps) {
  const { notify } = useToast();
  const [sharePhotosWithAi, setSharePhotosWithAi] = useState(
    initialProfile?.privacy_settings?.share_photos_with_ai ?? false,
  );
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<string[]>(() =>
    photos.slice(0, 2).map((p) => p.id),
  );
  const [uploadType, setUploadType] = useState<ProfilePhotoType>('full_body');
  const [focusNotes, setFocusNotes] = useState('');
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [correctionText, setCorrectionText] = useState(analyses[0]?.owner_corrections ?? '');
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const latest = analyses[0] ?? null;

  const toggleConsent = async (checked: boolean) => {
    setSharePhotosWithAi(checked);
    onConsentChanged(checked);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ privacy_settings: { share_photos_with_ai: checked } }),
      });
      if (!res.ok) throw new Error('Update failed');
      notify(checked ? 'Photo analysis enabled.' : 'Photo analysis turned off.', 'info');
    } catch {
      setSharePhotosWithAi(!checked);
      onConsentChanged(!checked);
      notify('Could not update photo consent.', 'error');
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { storage_path } = await uploadPrivateImageFile(file, 'profile');
      const res = await fetch('/api/profile/photos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          photo_type: uploadType,
          storage_path,
          caption: 'Appearance discovery reference',
        }),
      });
      const json = (await res.json()) as { photo?: ProfilePhotoRecord; error?: string };
      if (!res.ok || !json.photo) throw new Error(json.error ?? 'Upload failed');
      onPhotoUploaded(json.photo);
      setSelectedPhotoIds((prev) => Array.from(new Set([json.photo!.id, ...prev])).slice(0, 4));
      notify('Private reference photo saved.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Photo upload failed.', 'error');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const runPhotoAnalysis = async () => {
    setError(null);
    if (!geminiConfigured) {
      setError('GEMINI_API_KEY is not configured on the server.');
      return;
    }
    if (!sharePhotosWithAi) {
      setError('Turn on permission below before sharing private photos for observations.');
      return;
    }
    if (selectedPhotoIds.length === 0) {
      setError('Select at least 1 photo first.');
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
        throw new Error(json.error ?? 'Photo analysis failed.');
      }
      onAnalysisCreated(json.analysis);
      setCorrectionText('');
      notify('Gentle photo observations saved as an editable draft.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not analyze photo.';
      setError(msg);
      notify(msg, 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const confirmObservations = async () => {
    if (!latest) return;
    setConfirming(true);
    try {
      const res = await fetch('/api/ai/style-analysis', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          analysisId: latest.id,
          owner_confirmed: true,
          owner_corrections: correctionText.trim(),
        }),
      });
      const json = (await res.json()) as {
        analysis?: AppearanceAnalysisRecord;
        error?: string;
      };
      if (!res.ok || !json.analysis) throw new Error(json.error ?? 'Confirmation failed');
      onAnalysisConfirmed(json.analysis);
      notify('Confirmed photo observations in your profile.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save confirmation.', 'error');
    } finally {
      setConfirming(false);
    }
  };

  const userEnteredMeasurements = [
    initialProfile?.height && `Height: ${initialProfile.height}`,
    initialProfile?.preferred_sizes?.top && `Top Size: ${initialProfile.preferred_sizes.top}`,
    initialProfile?.preferred_sizes?.bottom &&
      `Bottom Size: ${initialProfile.preferred_sizes.bottom}`,
    initialProfile?.preferred_sizes?.shoes && `Shoes: ${initialProfile.preferred_sizes.shoes}`,
    initialProfile?.skin_tone && `Skin Tone (Self-Selected): ${initialProfile.skin_tone}`,
  ].filter(Boolean) as string[];

  return (
    <div className="space-y-6">
      {/* Privacy & Respectful Analysis Pledge */}
      <Card className="border-[#E5E0D8] bg-[#FAF8F4]">
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#55614C]" />
            <div className="space-y-1">
              <p className="text-sm font-medium text-[#1C1C1B]">
                Optional Photo Observations (Consent-First &amp; Respectful)
              </p>
              <p className="text-xs leading-relaxed text-[#68645C]">
                AI focuses strictly on clothing proportions, colours worth experimenting with,
                silhouettes, and outfit pairings. It <strong>never</strong> makes negative
                judgments, infers sensitive attributes, or guesses body measurements or sizes.
              </p>
            </div>
          </div>
          <label className="flex shrink-0 items-center gap-2 rounded-xl border border-[#E5E0D8] bg-white px-3.5 py-2 text-xs font-medium text-[#1C1C1B]">
            <Switch checked={sharePhotosWithAi} onCheckedChange={toggleConsent} />
            Allow Photo Analysis
          </label>
        </CardContent>
      </Card>

      {/* Upload & Photo Selector */}
      <Card className="border-[#E5E0D8] bg-white">
        <CardHeader>
          <CardTitle>Upload &amp; Select Reference Photographs</CardTitle>
          <CardDescription>
            Choose up to 4 angles (Profile/Face, Full Body, Front, Side). Stored privately in
            Supabase Storage.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-3 rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] p-4 sm:grid-cols-[180px_1fr_auto] sm:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="aa-slot">Angle</Label>
              <Select
                value={uploadType}
                onValueChange={(v) => setUploadType(v as ProfilePhotoType)}
              >
                <SelectTrigger id="aa-slot">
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
              <Label htmlFor="aa-focus">Optional question for your photos</Label>
              <Input
                id="aa-focus"
                value={focusNotes}
                onChange={(e) => setFocusNotes(e.target.value)}
                placeholder="e.g. Which collar shapes or colours look cleanest for campus?"
              />
            </div>
            <div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={handleUpload}
                className="hidden"
              />
              <Button
                type="button"
                variant="outline"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
              >
                <Upload className="h-4 w-4" />
                {uploading ? 'Uploading...' : 'Upload Photo'}
              </Button>
            </div>
          </div>

          {photos.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {photos.map((photo) => {
                const picked = selectedPhotoIds.includes(photo.id);
                const label =
                  PROFILE_PHOTO_TYPES.find((t) => t.value === photo.photo_type)?.label ??
                  photo.photo_type;
                return (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() =>
                      setSelectedPhotoIds((prev) =>
                        prev.includes(photo.id)
                          ? prev.filter((x) => x !== photo.id)
                          : [...prev, photo.id].slice(0, 4),
                      )
                    }
                    className={`overflow-hidden rounded-xl border text-left transition ${
                      picked
                        ? 'border-[#55614C] ring-2 ring-[#55614C]'
                        : 'border-[#E5E0D8]'
                    }`}
                  >
                    <div className="aspect-[3/4] bg-[#EFEAE0]">
                      {photo.signed_url && (
                        <img
                          src={photo.signed_url}
                          alt={label}
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                    <div className="flex items-center justify-between bg-white px-2.5 py-2 text-xs">
                      <span className="truncate font-medium text-[#1C1C1B]">{label}</span>
                      {picked && <Check className="h-3.5 w-3.5 text-[#55614C]" />}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center gap-3 rounded-xl border border-dashed border-[#D6CEC2] p-5 text-xs text-[#68645C]">
              <Camera className="h-5 w-5 text-[#8C7E6E]" />
              <span>Upload any reference photo above if you want multimodal styling ideas.</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-[#C87D72] bg-[#FBECEB] px-3 py-2 text-xs text-[#7D2F27]"
            >
              {error}
            </div>
          )}

          <div className="flex justify-end">
            <Button
              type="button"
              variant="dark"
              disabled={analyzing || !geminiConfigured || !sharePhotosWithAi || selectedPhotoIds.length === 0}
              onClick={runPhotoAnalysis}
            >
              <Sparkles className="h-4 w-4" />
              {analyzing
                ? `Analyzing Safely (${geminiModel})...`
                : 'Get Gentle Photo Style Observations'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Clear Distinction: AI Visual Observations vs User-Provided Measurements */}
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card className="border-[#E5E0D8] bg-white">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#55614C]">
                <Eye className="h-4 w-4" />
                <span className="text-[11px] font-medium uppercase tracking-[0.2em]">
                  AI Visual Observations (Interpretive Only)
                </span>
              </div>
              {latest && (
                <Badge variant={latest.owner_confirmed ? 'olive' : 'taupe'}>
                  {latest.owner_confirmed ? 'Confirmed by You' : 'Unconfirmed AI Draft'}
                </Badge>
              )}
            </div>
            <CardTitle>Proportions, Colours &amp; Silhouettes</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            {latest ? (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-[#FAF8F4] p-3">
                    <p className="font-semibold text-[#1C1C1B]">Clothing &amp; Balance Cues</p>
                    <ul className="mt-1.5 space-y-1 text-[#4D4942]">
                      {latest.visible_proportions.map((v, i) => (
                        <li key={i}>• {v}</li>
                      ))}
                      {latest.visible_clothing_preferences.map((v, i) => (
                        <li key={`p-${i}`}>• {v}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-xl bg-[#FAF8F4] p-3">
                    <p className="font-semibold text-[#1C1C1B]">Silhouettes &amp; Shapes to Try</p>
                    <ul className="mt-1.5 space-y-1 text-[#4D4942]">
                      {latest.silhouettes_to_explore.map((s, i) => (
                        <li key={i}>• {s}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="font-semibold text-[#1C1C1B]">Colours Worth Experimenting With</p>
                  <div className="flex flex-wrap gap-1.5">
                    {latest.colours_to_experiment.map((c) => (
                      <Badge key={c} variant="taupe">
                        {c}
                      </Badge>
                    ))}
                  </div>
                </div>

                <p className="flex items-start gap-2 rounded-xl border border-[#ECE7DE] bg-[#FAF8F4] p-3 text-[11px] text-[#68645C]">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8C7E6E]" />
                  <span>{latest.limitations}</span>
                </p>

                {!latest.owner_confirmed && (
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      value={correctionText}
                      onChange={(e) => setCorrectionText(e.target.value)}
                      placeholder="Correct or add context (e.g. 'I prefer looser pants')..."
                      className="h-8 text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="default"
                      disabled={confirming}
                      onClick={confirmObservations}
                      className="shrink-0"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {confirming ? 'Saving...' : 'Confirm Observations'}
                    </Button>
                  </div>
                )}
              </>
            ) : (
              <p className="py-6 text-center text-[#78746C]">
                No photo observations yet. Upload a photo and opt in above when ready.
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="border-[#E5E0D8] bg-[#FAF8F4]">
          <CardHeader>
            <CardTitle className="text-lg">Reliable User-Entered Baseline</CardTitle>
            <CardDescription className="text-xs">
              Actual sizes and measurements you chose to provide — always kept separate from AI
              photo guesses.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {userEnteredMeasurements.length > 0 ? (
              <ul className="space-y-1.5 rounded-xl border border-[#E5E0D8] bg-white p-3 text-[#1C1C1B]">
                {userEnteredMeasurements.map((line) => (
                  <li key={line}>• {line}</li>
                ))}
              </ul>
            ) : (
              <p className="rounded-xl border border-dashed border-[#D6CEC2] bg-white p-3 text-[#68645C]">
                No sizes or height entered yet — completely optional.
              </p>
            )}
            <Button asChild variant="outline" size="sm" className="w-full">
              <Link href="/profile">Edit Optional Sizes in Profile</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
