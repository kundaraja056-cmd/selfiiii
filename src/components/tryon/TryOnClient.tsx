'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Bookmark,
  Camera,
  CheckCircle2,
  Clock,
  DollarSign,
  ImagePlus,
  Layers,
  Lock,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useToast } from '@/components/ToastProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type {
  ClothingCategory,
  ProductRecord,
  ProfilePhotoRecord,
  ProfileRecord,
  TryOnGarmentCategory,
  TryOnGarmentPhotoType,
  TryOnGarmentSource,
  TryOnJobRecord,
  TryOnProviderId,
} from '@/lib/types';
import { uploadPrivateImageFile } from '@/lib/uploadHelper';
import { formatDateIST, formatNumberIN } from '@/lib/utils';
import type { TryOnProviderCatalogEntry } from '@/server/tryon/types';

interface TryOnClientProps {
  providers: TryOnProviderCatalogEntry[];
  defaultProviderId: TryOnProviderId | null;
  initialProfile: ProfileRecord | null;
  initialPhotos: ProfilePhotoRecord[];
  initialProducts: ProductRecord[];
  initialJobs: TryOnJobRecord[];
  initialMonthlySpendUsd: number;
  initialProductId?: string;
}

const ALLOWED_CLIENT_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_CLIENT_BYTES = 8 * 1024 * 1024;

function inferTryOnCategory(category?: ClothingCategory): TryOnGarmentCategory {
  if (!category) return 'auto';
  if (category === 'Jeans' || category === 'Trousers') return 'lower_body';
  if (
    category === 'Shirts' ||
    category === 'T-shirts' ||
    category === 'Jackets' ||
    category === 'Hoodies'
  ) {
    return 'upper_body';
  }
  return 'auto';
}

export function TryOnClient({
  providers,
  defaultProviderId,
  initialProfile,
  initialPhotos,
  initialProducts,
  initialJobs,
  initialMonthlySpendUsd,
  initialProductId,
}: TryOnClientProps) {
  const { notify } = useToast();

  const configuredProviders = useMemo(
    () => providers.filter((p) => p.configured),
    [providers],
  );
  const anyConfigured = configuredProviders.length > 0;

  // Privacy & Cost control state
  const [sharePhotosWithTryOn, setSharePhotosWithTryOn] = useState(
    initialProfile?.privacy_settings?.share_photos_with_tryon === true,
  );
  const [monthlyBudgetInput, setMonthlyBudgetInput] = useState(
    initialProfile?.tryon_monthly_budget != null
      ? String(initialProfile.tryon_monthly_budget)
      : '2.00',
  );
  const [savedMonthlyBudget, setSavedMonthlyBudget] = useState(
    initialProfile?.tryon_monthly_budget != null
      ? Number(initialProfile.tryon_monthly_budget)
      : 2.0,
  );
  const [maxResolution, setMaxResolution] = useState<'768' | '1024' | '1536'>(
    initialProfile?.tryon_max_resolution ?? '1024',
  );
  const [savingLimits, setSavingLimits] = useState(false);

  // Person photo selection (prefer full_body or front)
  const [selectedPhotoId, setSelectedPhotoId] = useState<string>(() => {
    const preferred =
      initialPhotos.find((p) => p.photo_type === 'full_body') ??
      initialPhotos.find((p) => p.photo_type === 'front') ??
      initialPhotos[0];
    return preferred?.id ?? '';
  });

  // Garment selection
  const [garmentSource, setGarmentSource] = useState<TryOnGarmentSource>('discover_product');
  const [selectedProductId, setSelectedProductId] = useState<string>(
    initialProductId ?? initialProducts[0]?.id ?? '',
  );
  const [uploadedGarmentPath, setUploadedGarmentPath] = useState<string | null>(null);
  const [uploadedGarmentPreview, setUploadedGarmentPreview] = useState<string | null>(null);
  const [uploadedGarmentName, setUploadedGarmentName] = useState('');
  const [uploadingGarment, setUploadingGarment] = useState(false);

  const initialProduct = useMemo(
    () => initialProducts.find((p) => p.id === (initialProductId ?? initialProducts[0]?.id)),
    [initialProducts, initialProductId],
  );
  const [garmentCategory, setGarmentCategory] = useState<TryOnGarmentCategory>(() =>
    inferTryOnCategory(initialProduct?.category),
  );
  const [garmentPhotoType, setGarmentPhotoType] = useState<TryOnGarmentPhotoType>('auto');
  const [selectedProviderId, setSelectedProviderId] = useState<TryOnProviderId>(
    defaultProviderId ?? providers[0]?.id ?? 'fal_vton',
  );

  // Explicit Confirmation & Cost Controls
  const [confirmedGeneration, setConfirmedGeneration] = useState(false);
  const [disclaimerChecked, setDisclaimerChecked] = useState(false);
  const [allowDuplicate, setAllowDuplicate] = useState(false);

  // Jobs & Async Tracking
  const [jobs, setJobs] = useState<TryOnJobRecord[]>(initialJobs);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(
    initialJobs.find((j) => j.status === 'completed')?.id ?? initialJobs[0]?.id ?? null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [deleteTargetJob, setDeleteTargetJob] = useState<TryOnJobRecord | null>(null);
  const [historyFilter, setHistoryFilter] = useState<'all' | 'saved'>('all');
  const [nowMs, setNowMs] = useState<number | null>(null);

  const garmentFileRef = useRef<HTMLInputElement>(null);

  const selectedPhoto = useMemo(
    () => initialPhotos.find((p) => p.id === selectedPhotoId) ?? null,
    [initialPhotos, selectedPhotoId],
  );
  const selectedProduct = useMemo(
    () => initialProducts.find((p) => p.id === selectedProductId) ?? null,
    [initialProducts, selectedProductId],
  );
  const activeProviderMeta = useMemo(
    () => providers.find((p) => p.id === selectedProviderId) ?? providers[0],
    [providers, selectedProviderId],
  );

  const runningJob = useMemo(
    () => jobs.find((j) => j.status === 'queued' || j.status === 'processing') ?? null,
    [jobs],
  );

  const activeComparisonJob = useMemo(
    () => jobs.find((j) => j.id === selectedJobId) ?? jobs[0] ?? null,
    [jobs, selectedJobId],
  );

  const monthlySpendUsd = useMemo(() => {
    const now = new Date();
    const monthStartMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
    let sum = 0;
    let countedJobs = 0;
    for (const j of jobs) {
      if (Date.parse(j.created_at) >= monthStartMs) {
        countedJobs += 1;
        if (j.status === 'queued' || j.status === 'processing' || j.status === 'completed') {
          sum += Number(j.actual_cost_usd ?? j.estimated_cost_usd ?? 0);
        }
      }
    }
    return countedJobs === 0 ? initialMonthlySpendUsd : Number(sum.toFixed(4));
  }, [jobs, initialMonthlySpendUsd]);

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'saved') return jobs.filter((j) => j.is_saved);
    return jobs;
  }, [jobs, historyFilter]);

  // Non-blocking background polling for queued/processing jobs
  useEffect(() => {
    if (!runningJob) return;
    setNowMs(Date.now());
    const tickClock = setInterval(() => setNowMs(Date.now()), 1000);
    const pollTimer = setInterval(async () => {
      try {
        const res = await fetch(`/api/try-on/jobs/${runningJob.id}`);
        const json = (await res.json()) as { job?: TryOnJobRecord };
        if (res.ok && json.job) {
          setJobs((prev) => prev.map((j) => (j.id === json.job!.id ? json.job! : j)));
          if (json.job.status === 'completed') {
            setSelectedJobId(json.job.id);
            notify('Virtual Try-On visualization is ready for review.', 'success');
          } else if (json.job.status === 'failed') {
            notify(json.job.error_message || 'Virtual Try-On generation failed.', 'error');
          }
        }
      } catch {
        // Retry silently on transient network hiccup
      }
    }, 2500);

    return () => {
      clearInterval(tickClock);
      clearInterval(pollTimer);
    };
  }, [runningJob, notify]);

  const handleToggleTryOnConsent = async (checked: boolean) => {
    setSharePhotosWithTryOn(checked);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          privacy_settings: {
            share_photos_with_tryon: checked,
          },
        }),
      });
      if (!res.ok) throw new Error('Failed.');
      notify(
        checked
          ? 'Virtual Try-On photo consent enabled.'
          : 'Virtual Try-On photo consent disabled.',
        'success',
      );
    } catch {
      setSharePhotosWithTryOn(!checked);
      notify('Could not update privacy consent.', 'error');
    }
  };

  const handleSaveCostLimits = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(monthlyBudgetInput);
    if (Number.isNaN(num) || num < 0 || num > 1000) {
      notify('Monthly budget must be between $0.00 and $1,000.00.', 'error');
      return;
    }
    setSavingLimits(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tryon_monthly_budget: Number(num.toFixed(2)),
          tryon_max_resolution: maxResolution,
        }),
      });
      if (!res.ok) throw new Error('Update failed.');
      setSavedMonthlyBudget(Number(num.toFixed(2)));
      notify('Try-On cost limit and max resolution saved.', 'success');
    } catch {
      notify('Could not update Try-On cost limits.', 'error');
    } finally {
      setSavingLimits(false);
    }
  };

  const handleGarmentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubmitError(null);

    if (!ALLOWED_CLIENT_MIME.has(file.type.toLowerCase())) {
      setSubmitError('Unsupported garment format. Upload a JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size <= 0 || file.size > MAX_CLIENT_BYTES) {
      setSubmitError('Garment photograph must be under 8 MB.');
      return;
    }

    setUploadingGarment(true);
    try {
      const uploaded = await uploadPrivateImageFile(file, 'tryon');
      setUploadedGarmentPath(uploaded.storage_path);
      setUploadedGarmentPreview(uploaded.signed_url ?? URL.createObjectURL(file));
      if (!uploadedGarmentName.trim()) {
        setUploadedGarmentName(file.name.replace(/\.[^.]+$/, ''));
      }
      notify('Garment photograph uploaded to private storage.', 'success');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Garment upload failed.');
    } finally {
      setUploadingGarment(false);
      if (garmentFileRef.current) garmentFileRef.current.value = '';
    }
  };

  const handleSubmitTryOn = async () => {
    setSubmitError(null);

    if (!anyConfigured || !activeProviderMeta?.configured) {
      setSubmitError(
        'No approved virtual try-on provider credentials are configured on the server.',
      );
      return;
    }
    if (!sharePhotosWithTryOn) {
      setSubmitError('Enable Virtual Try-On photo consent above before submitting.');
      return;
    }
    if (!selectedPhotoId) {
      setSubmitError('Select a profile photograph first.');
      return;
    }
    if (garmentSource === 'discover_product' && !selectedProductId) {
      setSubmitError('Select a clothing product saved in Discover.');
      return;
    }
    if (
      (garmentSource === 'manual_upload' || garmentSource === 'screenshot') &&
      !uploadedGarmentPath
    ) {
      setSubmitError('Upload a garment photograph or product screenshot first.');
      return;
    }
    if (!confirmedGeneration || !disclaimerChecked) {
      setSubmitError(
        'Confirm both cost/provider transfer and the AI visualization disclaimer before generating.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/try-on/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profilePhotoId: selectedPhotoId,
          garmentSource,
          productId: garmentSource === 'discover_product' ? selectedProductId : null,
          garmentImagePath:
            garmentSource === 'discover_product' ? null : uploadedGarmentPath,
          garmentName:
            garmentSource === 'discover_product'
              ? selectedProduct?.name ?? ''
              : uploadedGarmentName.trim(),
          garmentCategory,
          garmentPhotoType,
          providerId: selectedProviderId,
          maxResolution: Number(maxResolution) as 768 | 1024 | 1536,
          confirmed: true,
          disclaimerAcknowledged: true,
          allowDuplicate,
        }),
      });
      const json = (await res.json()) as {
        job?: TryOnJobRecord;
        error?: string;
        existingJobId?: string;
      };
      if (!res.ok || !json.job) {
        if (json.existingJobId) {
          setSelectedJobId(json.existingJobId);
        }
        throw new Error(json.error ?? 'Failed to start Virtual Try-On job.');
      }
      setJobs((prev) => [json.job!, ...prev]);
      setSelectedJobId(json.job.id);
      setConfirmedGeneration(false);
      setAllowDuplicate(false);
      notify(
        json.job.status === 'completed'
          ? 'Virtual Try-On completed.'
          : 'Submitted try-on job — polling asynchronously without blocking browser.',
        'success',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to start try-on job.';
      setSubmitError(msg);
      notify(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelJob = async (jobId: string) => {
    setCancellingId(jobId);
    try {
      const res = await fetch(`/api/try-on/jobs/${jobId}/cancel`, { method: 'POST' });
      const json = (await res.json()) as { job?: TryOnJobRecord; detail?: string; error?: string };
      if (!res.ok || !json.job) throw new Error(json.error ?? 'Cancel failed.');
      setJobs((prev) => prev.map((j) => (j.id === json.job!.id ? json.job! : j)));
      notify(json.detail || 'Try-on generation cancelled.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not cancel generation.', 'error');
    } finally {
      setCancellingId(null);
    }
  };

  const handleToggleSaveResult = async (job: TryOnJobRecord) => {
    try {
      const res = await fetch(`/api/try-on/jobs/${job.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_saved: !job.is_saved }),
      });
      const json = (await res.json()) as { job?: TryOnJobRecord; error?: string };
      if (!res.ok || !json.job) throw new Error(json.error ?? 'Save failed.');
      setJobs((prev) => prev.map((j) => (j.id === json.job!.id ? json.job! : j)));
      notify(json.job.is_saved ? 'Visualization saved to archive.' : 'Removed saved flag.', 'success');
    } catch {
      notify('Could not update saved state.', 'error');
    }
  };

  const handleDeleteJob = async () => {
    if (!deleteTargetJob) return;
    try {
      const res = await fetch(`/api/try-on/jobs/${deleteTargetJob.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed.');
      const next = jobs.filter((j) => j.id !== deleteTargetJob.id);
      setJobs(next);
      if (selectedJobId === deleteTargetJob.id) {
        setSelectedJobId(next[0]?.id ?? null);
      }
      setDeleteTargetJob(null);
      notify('Generated visualization and private image deleted.', 'success');
    } catch {
      notify('Could not delete try-on result.', 'error');
    }
  };

  const overBudget =
    activeProviderMeta != null &&
    monthlySpendUsd + activeProviderMeta.estimatedCostUsd > savedMonthlyBudget + 1e-6;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-[#E5E0D8] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#8C7E6E]">
            Phase 3 Visualization Studio
          </p>
          <h1 className="font-editorial mt-1 text-3xl text-[#1C1C1B] sm:text-4xl">
            Photorealistic Virtual Try-On
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#68645C]">
            Provider-independent AI clothing visualization using your full-body photographs and
            Discover or uploaded garments, with explicit cost and privacy controls.
          </p>
        </div>

        <Button asChild variant="outline" size="sm">
          <Link href="/settings">Manage Privacy & Limits</Link>
        </Button>
      </div>

      {/* Clear Configuration Screen when NO provider credentials exist */}
      {!anyConfigured && (
        <Card className="border-[#C87D72]/60 bg-[#FAF8F4]">
          <CardHeader>
            <div className="flex items-center gap-2 text-[#9B3B2E]">
              <Lock className="h-4 w-4" />
              <span className="text-xs font-medium uppercase tracking-wider">
                Provider Approval & Credentials Required
              </span>
            </div>
            <CardTitle>No Virtual Try-On Provider Configured</CardTitle>
            <CardDescription>
              No paid virtual try-on credentials exist on the server. Add an API key in{' '}
              <code className="rounded bg-[#EFEAE0] px-1.5 py-0.5 text-xs">.env.local</code> only
              after approving a provider below. Fake or placeholder results are never generated.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              {providers.map((p) => (
                <div
                  key={p.id}
                  className={`rounded-2xl border p-4 ${
                    p.recommended
                      ? 'border-[#55614C] bg-white'
                      : 'border-[#E5E0D8] bg-white/80'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium text-[#1C1C1B]">{p.displayName}</p>
                    <div className="flex gap-1.5">
                      {p.recommended && <Badge variant="olive">Recommended Budget</Badge>}
                      {p.nonCommercialOnly && <Badge variant="danger">Non-Commercial Only</Badge>}
                    </div>
                  </div>
                  <p className="mt-1 text-xs text-[#55614C]">
                    Est. <strong>${p.estimatedCostUsd.toFixed(3)} / generation</strong> · Env:{' '}
                    <code className="rounded bg-[#F3EFE8] px-1">{p.requiredEnvVars.join(', ')}</code>
                  </p>
                  <p className="mt-1.5 text-xs text-[#68645C]">{p.mensClothingNotes}</p>
                  <p className="mt-1 text-[11px] text-[#78746C]">
                    <strong>License:</strong> {p.licenseSummary}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#78746C]">
                    <strong>Privacy:</strong> {p.retentionSummary}
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Privacy & Cost Control Strip */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="border-[#E5E0D8] bg-white">
          <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#55614C]" />
                <span className="text-xs font-medium uppercase tracking-wider text-[#55614C]">
                  Try-On Privacy Gate
                </span>
                <Badge variant={sharePhotosWithTryOn ? 'olive' : 'taupe'}>
                  {sharePhotosWithTryOn ? 'Consent Enabled' : 'Consent Off'}
                </Badge>
              </div>
              <p className="text-xs leading-relaxed text-[#68645C]">
                Photos leave this app <strong>only</strong> upon explicit generation confirmation and
                are sent transiently as encrypted base64 payloads solely to your selected provider.
                Private Storage URLs are never exposed.
              </p>
            </div>
            <label className="flex shrink-0 items-center gap-2.5 rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] px-3.5 py-2 text-xs font-medium text-[#1C1C1B]">
              <Switch
                checked={sharePhotosWithTryOn}
                onCheckedChange={handleToggleTryOnConsent}
              />
              Allow Try-On Upload
            </label>
          </CardContent>
        </Card>

        <Card className="border-[#E5E0D8] bg-white">
          <CardContent className="space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-[#8C7E6E]" />
                <span className="text-xs font-medium uppercase tracking-wider text-[#8C7E6E]">
                  Monthly Spend & Resolution Cap
                </span>
              </div>
              <Badge variant={overBudget ? 'danger' : 'olive'}>
                ${monthlySpendUsd.toFixed(2)} / ${savedMonthlyBudget.toFixed(2)} this month
              </Badge>
            </div>

            <form onSubmit={handleSaveCostLimits} className="grid gap-2.5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <div className="space-y-1">
                <Label htmlFor="tryon-budget" className="text-[11px]">
                  Monthly Limit (USD)
                </Label>
                <Input
                  id="tryon-budget"
                  type="number"
                  min="0"
                  max="1000"
                  step="0.25"
                  value={monthlyBudgetInput}
                  onChange={(e) => setMonthlyBudgetInput(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="tryon-res" className="text-[11px]">
                  Max Resolution
                </Label>
                <Select
                  value={maxResolution}
                  onValueChange={(v) => setMaxResolution(v as '768' | '1024' | '1536')}
                >
                  <SelectTrigger id="tryon-res" className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="768">768 px (Lowest cost)</SelectItem>
                    <SelectItem value="1024">1024 px (Balanced)</SelectItem>
                    <SelectItem value="1536">1536 px (High detail)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button type="submit" variant="outline" size="sm" disabled={savingLimits}>
                {savingLimits ? 'Saving...' : 'Save Limits'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Main Studio Workflow: Step 1 Person + Step 2 Garment + Step 3 Confirmation */}
      <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        {/* Step 1: Select Profile Photograph */}
        <Card className="border-[#E5E0D8] bg-white">
          <CardHeader>
            <CardTitle className="text-xl">1. Select Your Photograph</CardTitle>
            <CardDescription>
              Full-body photographs produce the most accurate garment drape and proportions.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {initialPhotos.length > 0 ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {initialPhotos.map((photo) => {
                  const active = selectedPhotoId === photo.id;
                  return (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => setSelectedPhotoId(photo.id)}
                      className={`overflow-hidden rounded-2xl border text-left transition ${
                        active
                          ? 'border-[#55614C] ring-2 ring-[#55614C]/40'
                          : 'border-[#E5E0D8] opacity-85 hover:opacity-100'
                      }`}
                    >
                      <div className="aspect-[3/4] bg-[#EFEAE0]">
                        {photo.signed_url && (
                          <img
                            src={photo.signed_url}
                            alt={photo.caption || photo.photo_type}
                            className="h-full w-full object-cover"
                          />
                        )}
                      </div>
                      <div className="flex items-center justify-between bg-white px-2.5 py-1.5 text-[11px]">
                        <span className="capitalize font-medium text-[#1C1C1B]">
                          {photo.photo_type.replace('_', ' ')}
                        </span>
                        {photo.photo_type === 'full_body' && (
                          <Badge variant="olive" className="px-1.5 py-0 text-[9px]">
                            Full Body
                          </Badge>
                        )}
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
                  Upload a full-body photograph in My Profile to use Virtual Try-On.
                </p>
                <Button asChild variant="outline" size="sm" className="mt-4">
                  <Link href="/profile">Upload Profile Photos</Link>
                </Button>
              </div>
            )}

            {selectedPhoto && selectedPhoto.photo_type !== 'full_body' && (
              <p className="rounded-xl border border-[#E4DACD] bg-[#FAF8F4] px-3 py-2 text-[11px] text-[#68645C]">
                Tip: Selected slot is <strong>{selectedPhoto.photo_type.replace('_', ' ')}</strong>.
                Full-body photos yield better lower-body and overall silhouette visualization.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Step 2: Select Garment Source */}
        <Card className="border-[#E5E0D8] bg-white">
          <CardHeader>
            <CardTitle className="text-xl">2. Select Clothing Garment</CardTitle>
            <CardDescription>
              Pick a saved Discover item, upload a clothing photograph, or upload a product
              screenshot.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Tabs
              value={garmentSource}
              onValueChange={(v) => setGarmentSource(v as TryOnGarmentSource)}
            >
              <TabsList className="flex-wrap">
                <TabsTrigger value="discover_product">
                  Discover ({initialProducts.length})
                </TabsTrigger>
                <TabsTrigger value="manual_upload">Manual Photo</TabsTrigger>
                <TabsTrigger value="screenshot">Screenshot</TabsTrigger>
              </TabsList>

              <TabsContent value="discover_product" className="mt-4 space-y-3">
                {initialProducts.length > 0 ? (
                  <>
                    <Select
                      value={selectedProductId}
                      onValueChange={(id) => {
                        setSelectedProductId(id);
                        const prod = initialProducts.find((p) => p.id === id);
                        if (prod) setGarmentCategory(inferTryOnCategory(prod.category));
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Choose saved Discover product" />
                      </SelectTrigger>
                      <SelectContent>
                        {initialProducts.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name} ({p.category}
                            {p.colour ? ` · ${p.colour}` : ''})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    {selectedProduct && (
                      <div className="flex items-center gap-3 rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] p-3">
                        <div className="h-20 w-16 shrink-0 overflow-hidden rounded-lg bg-[#EFEAE0]">
                          {selectedProduct.display_image_url && (
                            <img
                              src={selectedProduct.display_image_url}
                              alt={selectedProduct.name}
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>
                        <div className="min-w-0 space-y-1 text-xs">
                          <p className="truncate font-medium text-[#1C1C1B]">
                            {selectedProduct.name}
                          </p>
                          <p className="text-[#68645C]">
                            {[selectedProduct.brand || selectedProduct.platform, selectedProduct.category]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                          {selectedProduct.price != null && (
                            <p className="font-medium text-[#1C1C1B]">
                              {selectedProduct.currency}
                              {formatNumberIN(selectedProduct.price)}
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="rounded-xl border border-dashed border-[#D6CEC2] p-6 text-center text-xs text-[#68645C]">
                    No products saved in Discover yet. Switch to Manual Photo or Screenshot, or{' '}
                    <Link href="/discover" className="font-medium text-[#55614C] underline">
                      save a product in Discover
                    </Link>
                    .
                  </div>
                )}
              </TabsContent>

              <TabsContent value="manual_upload" className="mt-4 space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="manual-garment-name">Garment Label (optional)</Label>
                  <Input
                    id="manual-garment-name"
                    value={uploadedGarmentName}
                    onChange={(e) => setUploadedGarmentName(e.target.value)}
                    placeholder="e.g. Navy Linen Overshirt"
                  />
                </div>
                <input
                  ref={garmentFileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleGarmentUpload}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={uploadingGarment}
                  onClick={() => garmentFileRef.current?.click()}
                >
                  <ImagePlus className="h-4 w-4" />
                  {uploadingGarment ? 'Uploading...' : 'Upload Clothing Photo (JPEG/PNG/WebP)'}
                </Button>
                {uploadedGarmentPreview && (
                  <img
                    src={uploadedGarmentPreview}
                    alt="Uploaded garment preview"
                    className="h-32 w-24 rounded-xl border border-[#E5E0D8] object-cover"
                  />
                )}
              </TabsContent>

              <TabsContent value="screenshot" className="mt-4 space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="screenshot-garment-name">Product Title (optional)</Label>
                  <Input
                    id="screenshot-garment-name"
                    value={uploadedGarmentName}
                    onChange={(e) => setUploadedGarmentName(e.target.value)}
                    placeholder="e.g. Storefront Blazer Screenshot"
                  />
                </div>
                <input
                  ref={garmentFileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleGarmentUpload}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={uploadingGarment}
                  onClick={() => garmentFileRef.current?.click()}
                >
                  <ImagePlus className="h-4 w-4" />
                  {uploadingGarment ? 'Uploading...' : 'Upload Product Screenshot'}
                </Button>
                {uploadedGarmentPreview && (
                  <img
                    src={uploadedGarmentPreview}
                    alt="Uploaded screenshot preview"
                    className="h-32 w-24 rounded-xl border border-[#E5E0D8] object-cover"
                  />
                )}
              </TabsContent>
            </Tabs>

            <div className="grid gap-3 border-t border-[#ECE7DE] pt-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="garment-cat">Garment Category</Label>
                <Select
                  value={garmentCategory}
                  onValueChange={(v) => setGarmentCategory(v as TryOnGarmentCategory)}
                >
                  <SelectTrigger id="garment-cat">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="upper_body">Upper Body (Shirt / Jacket / Tee)</SelectItem>
                    <SelectItem value="lower_body">Lower Body (Jeans / Trousers)</SelectItem>
                    <SelectItem value="full_body">Full Body / Complete Outfit</SelectItem>
                    <SelectItem value="auto">Auto Detect</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="garment-photo-type">Garment Source Shot</Label>
                <Select
                  value={garmentPhotoType}
                  onValueChange={(v) => setGarmentPhotoType(v as TryOnGarmentPhotoType)}
                >
                  <SelectTrigger id="garment-photo-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto">Auto Detect</SelectItem>
                    <SelectItem value="flat_lay">Flat-Lay / Ghost Mannequin</SelectItem>
                    <SelectItem value="on_model">Worn on Model</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Step 3: Explicit Generation Confirmation Gate */}
      <Card className="border-[#E5E0D8] bg-[#FAF8F4]">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-xl">3. Confirm Cost & Generate Visualization</CardTitle>
            {anyConfigured && activeProviderMeta && (
              <Badge variant="olive">
                Active Provider: {activeProviderMeta.displayName} (~$
                {activeProviderMeta.estimatedCostUsd.toFixed(3)})
              </Badge>
            )}
          </div>
          <CardDescription>
            Paid API requests never run automatically. Review provider, cost, and limitations
            below before confirming.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {configuredProviders.length > 1 && (
            <div className="max-w-md space-y-1.5">
              <Label htmlFor="provider-select">Selected Configured Provider</Label>
              <Select
                value={selectedProviderId}
                onValueChange={(v) => setSelectedProviderId(v as TryOnProviderId)}
              >
                <SelectTrigger id="provider-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {configuredProviders.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.displayName} (~${p.estimatedCostUsd.toFixed(3)})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-2.5 rounded-xl border border-[#E5E0D8] bg-white p-4 text-xs text-[#1C1C1B]">
            <label className="flex items-start gap-2.5">
              <input
                type="checkbox"
                checked={confirmedGeneration}
                onChange={(e) => setConfirmedGeneration(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#55614C]"
              />
              <span>
                I confirm sending my selected profile and garment photographs transiently to{' '}
                <strong>{activeProviderMeta?.displayName ?? 'the selected provider'}</strong> at an
                estimated cost of{' '}
                <strong>~${activeProviderMeta?.estimatedCostUsd.toFixed(3) ?? '0.040'}</strong>.
              </span>
            </label>

            <label className="flex items-start gap-2.5">
              <input
                type="checkbox"
                checked={disclaimerChecked}
                onChange={(e) => setDisclaimerChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#55614C]"
              />
              <span>
                I understand the generated image is an <strong>AI visualization</strong> (identity,
                hair, and pose aim to be preserved, though minor artifacts can occur) and is{' '}
                <strong>not accurate proof of physical garment fit or sizing</strong>.
              </span>
            </label>

            <label className="flex items-start gap-2.5 text-[#68645C]">
              <input
                type="checkbox"
                checked={allowDuplicate}
                onChange={(e) => setAllowDuplicate(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#55614C]"
              />
              <span>
                Allow re-running an identical photograph + garment pair (duplicate protection is on
                by default).
              </span>
            </label>
          </div>

          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#C87D72] bg-[#FBECEB] px-3.5 py-2.5 text-xs text-[#7D2F27]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[#68645C]">
              {!anyConfigured
                ? 'Configure an approved provider credential in .env.local to enable generation.'
                : overBudget
                  ? 'Monthly spending limit reached — raise limit in Settings or above to proceed.'
                  : `Max output resolution: ${maxResolution}px`}
            </span>

            <Button
              type="button"
              variant="dark"
              disabled={
                submitting ||
                !anyConfigured ||
                !sharePhotosWithTryOn ||
                overBudget ||
                Boolean(runningJob) ||
                !confirmedGeneration ||
                !disclaimerChecked
              }
              onClick={handleSubmitTryOn}
            >
              <Sparkles className="h-4 w-4" />
              {submitting
                ? 'Submitting Job...'
                : runningJob
                  ? 'Generation In Progress...'
                  : 'Generate Virtual Try-On'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Non-Blocking Async Progress Banner */}
      {runningJob && (
        <Card className="border-[#55614C] bg-[#EEF1EA]/60">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <Clock className="h-5 w-5 animate-pulse text-[#55614C]" />
              <div>
                <p className="text-sm font-medium text-[#1C1C1B]">
                  Generating visualization for &ldquo;{runningJob.garment_name}&rdquo; ({runningJob.status})
                </p>
                <p className="text-xs text-[#55614C]">
                  Provider: {runningJob.provider_model} · Elapsed{' '}
                  {nowMs === null
                    ? '...'
                    : `${Math.max(0, Math.floor((nowMs - Date.parse(runningJob.created_at)) / 1000))}s`}{' '}
                  · Non-blocking async polling active
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={cancellingId === runningJob.id}
              onClick={() => handleCancelJob(runningJob.id)}
            >
              <XCircle className="h-3.5 w-3.5" />
              {cancellingId === runningJob.id ? 'Cancelling...' : 'Cancel Generation'}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Side-by-Side Comparison View */}
      {activeComparisonJob && (
        <Card className="border-[#E5E0D8] bg-white">
          <CardHeader className="flex flex-col gap-3 border-b border-[#ECE7DE] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant={
                    activeComparisonJob.status === 'completed'
                      ? 'olive'
                      : activeComparisonJob.status === 'failed' ||
                          activeComparisonJob.status === 'cancelled'
                        ? 'danger'
                        : 'taupe'
                  }
                >
                  {activeComparisonJob.status}
                </Badge>
                <Badge variant="outline">
                  AI Visualization — Not Proof of Physical Fit
                </Badge>
                <span className="text-xs text-[#68645C]">
                  Est/Actual Cost: $
                  {(
                    activeComparisonJob.actual_cost_usd ??
                    activeComparisonJob.estimated_cost_usd
                  ).toFixed(3)}
                </span>
              </div>
              <CardTitle className="mt-2">
                Side-by-Side Comparison: {activeComparisonJob.garment_name}
              </CardTitle>
            </div>

            <div className="flex flex-wrap gap-2">
              {activeComparisonJob.status === 'completed' && (
                <Button
                  type="button"
                  size="sm"
                  variant={activeComparisonJob.is_saved ? 'dark' : 'outline'}
                  onClick={() => handleToggleSaveResult(activeComparisonJob)}
                >
                  <Bookmark className="h-3.5 w-3.5" />
                  {activeComparisonJob.is_saved ? 'Saved to Archive' : 'Save Result'}
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="destructive"
                onClick={() => setDeleteTargetJob(activeComparisonJob)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Result
              </Button>
            </div>
          </CardHeader>

          <CardContent className="pt-6">
            <div className="grid gap-5 md:grid-cols-3">
              {/* Original Person */}
              <div className="space-y-2">
                <p className="text-xs font-medium uppercase tracking-wider text-[#8C7E6E]">
                  Original Photograph
                </p>
                <div className="aspect-[3/4] overflow-hidden rounded-2xl border border-[#E5E0D8] bg-[#EFEAE0]">
                  {activeComparisonJob.person_signed_url ? (
                    <img
                      src={activeComparisonJob.person_signed_url}
                      alt="Original owner photograph"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-[#78746C]">
                      Original unavailable
                    </div>
                  )}
                </div>
              </div>

              {/* Generated AI Visualization */}
              <div className="space-y-2">
                <p className="text-xs font-medium uppercase tracking-wider text-[#55614C]">
                  Generated AI Visualization
                </p>
                <div className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-[#55614C]/40 bg-[#EFEAE0]">
                  {activeComparisonJob.result_signed_url ? (
                    <>
                      <img
                        src={activeComparisonJob.result_signed_url}
                        alt={`AI visualization wearing ${activeComparisonJob.garment_name}`}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute bottom-2.5 left-2.5 rounded-full bg-black/75 px-2.5 py-1 text-[10px] font-medium text-white">
                        AI Visualization · Not Physical Fit Proof
                      </span>
                    </>
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center p-4 text-center text-xs text-[#68645C]">
                      <Layers className="mb-2 h-6 w-6 text-[#8C7E6E]" />
                      {activeComparisonJob.status === 'failed'
                        ? activeComparisonJob.error_message || 'Generation failed.'
                        : activeComparisonJob.status === 'cancelled'
                          ? 'Generation was cancelled.'
                          : 'Waiting for provider output...'}
                    </div>
                  )}
                </div>
              </div>

              {/* Selected Garment Reference + Metadata */}
              <div className="space-y-3">
                <p className="text-xs font-medium uppercase tracking-wider text-[#8C7E6E]">
                  Garment Reference
                </p>
                <div className="aspect-[3/4] max-h-64 overflow-hidden rounded-2xl border border-[#E5E0D8] bg-[#EFEAE0]">
                  {activeComparisonJob.garment_display_url ? (
                    <img
                      src={activeComparisonJob.garment_display_url}
                      alt={activeComparisonJob.garment_name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-[#78746C]">
                      No garment preview
                    </div>
                  )}
                </div>
                <div className="space-y-1 rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] p-3 text-xs text-[#4D4942]">
                  <p>
                    <strong>Provider:</strong> {activeComparisonJob.provider_model}
                  </p>
                  <p>
                    <strong>Category:</strong> {activeComparisonJob.garment_category}
                  </p>
                  <p>
                    <strong>Max Resolution:</strong> {activeComparisonJob.max_resolution}px
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Generation History */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#8C7E6E]">
              Visualization Archive
            </p>
            <h2 className="font-editorial text-2xl text-[#1C1C1B]">
              Generation History ({jobs.length})
            </h2>
          </div>

          <div className="flex gap-2">
            {(['all', 'saved'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setHistoryFilter(f)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-medium capitalize ${
                  historyFilter === f
                    ? 'border-[#1C1C1B] bg-[#1C1C1B] text-[#F8F6F1]'
                    : 'border-[#E5E0D8] bg-white text-[#68645C]'
                }`}
              >
                {f === 'saved' ? 'Saved Only' : 'All Runs'}
              </button>
            ))}
          </div>
        </div>

        {filteredHistory.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredHistory.map((job) => (
              <Card
                key={job.id}
                className={`overflow-hidden border transition ${
                  selectedJobId === job.id
                    ? 'border-[#55614C] ring-1 ring-[#55614C]'
                    : 'border-[#E5E0D8]'
                } bg-white`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedJobId(job.id)}
                  className="block w-full text-left"
                >
                  <div className="relative aspect-[3/4] bg-[#EFEAE0]">
                    {job.result_signed_url ? (
                      <img
                        src={job.result_signed_url}
                        alt={job.garment_name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center p-4 text-center text-xs text-[#68645C]">
                        {job.status}
                      </div>
                    )}
                    <div className="absolute left-2.5 top-2.5 flex gap-1.5">
                      <Badge variant={job.status === 'completed' ? 'olive' : 'taupe'}>
                        {job.status}
                      </Badge>
                      {job.is_saved && (
                        <Badge variant="default" className="bg-white/95">
                          <CheckCircle2 className="mr-1 h-3 w-3 text-[#55614C]" />
                          Saved
                        </Badge>
                      )}
                    </div>
                  </div>
                </button>
                <CardContent className="flex items-center justify-between gap-2 p-3.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[#1C1C1B]">{job.garment_name}</p>
                    <p className="text-[11px] text-[#78746C]">
                      ${(job.actual_cost_usd ?? job.estimated_cost_usd).toFixed(3)} ·{' '}
                      {formatDateIST(job.created_at)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleteTargetJob(job)}
                    className="rounded-lg p-1.5 text-[#9B3B2E] hover:bg-[#FBECEB]"
                    aria-label={`Delete try-on ${job.garment_name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Card className="border-dashed border-[#D6CEC2] bg-white/70 p-8 text-center">
            <p className="font-editorial text-lg text-[#1C1C1B]">No try-on visualizations yet</p>
            <p className="mt-1 text-xs text-[#68645C]">
              Approved generations appear here for side-by-side comparison, saving, or deletion.
            </p>
          </Card>
        )}
      </section>

      <ConfirmDialog
        open={deleteTargetJob !== null}
        onOpenChange={(o) => !o && setDeleteTargetJob(null)}
        title="Delete virtual try-on visualization?"
        description="Permanently deletes this try-on record and removes the generated image from private Supabase Storage."
        confirmLabel="Delete Result"
        onConfirm={handleDeleteJob}
      />
    </div>
  );
}
