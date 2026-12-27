'use client';

import React, { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  DollarSign,
  ImagePlus,
  Layers,
  Scale,
  ShoppingBag,
  Sparkles,
  Trash2,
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
import { Textarea } from '@/components/ui/textarea';
import { FASHION_AESTHETICS } from '@/lib/constants';
import type {
  FashionInspirationRecord,
  OutfitCombinationSuggestion,
  OwnedClothingRecord,
  ProductComparisonRecord,
  ProductEvaluationRecord,
  ProductRecord,
  ProductVerdict,
  ProfileRecord,
  PurchasePriority,
  WeeklyDigestRecord,
} from '@/lib/types';
import { uploadPrivateImageFile } from '@/lib/uploadHelper';
import { formatDateTimeIST, formatNumberIN } from '@/lib/utils';
import type { ShoppingBudgetSummary } from '@/server/shopping/budgetEngine';

interface ShoppingAgentClientProps {
  geminiConfigured: boolean;
  geminiModel: string;
  initialProfile: ProfileRecord | null;
  initialProducts: ProductRecord[];
  initialOwned: OwnedClothingRecord[];
  initialEvaluations: ProductEvaluationRecord[];
  initialComparisons: ProductComparisonRecord[];
  initialInspirations: FashionInspirationRecord[];
  initialDigests: WeeklyDigestRecord[];
  initialBudget: ShoppingBudgetSummary;
  defaultTab?: 'evaluate' | 'compare' | 'budget' | 'discovery' | 'weekly';
  initialProductId?: string;
}

function verdictBadgeVariant(verdict: ProductVerdict): 'olive' | 'taupe' | 'danger' {
  if (verdict === 'BUY') return 'olive';
  if (verdict === 'SKIP') return 'danger';
  return 'taupe';
}

function OutfitCombinationCards({
  outfits,
  productsMap,
  ownedMap,
}: {
  outfits: OutfitCombinationSuggestion[];
  productsMap: Map<string, ProductRecord>;
  ownedMap: Map<string, OwnedClothingRecord>;
}) {
  if (outfits.length === 0) {
    return (
      <p className="text-xs text-[#68645C]">
        No outfit combinations recorded for this entry yet.
      </p>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {outfits.map((outfit, idx) => {
        const linkedProducts = outfit.product_ids
          .map((id) => productsMap.get(id))
          .filter((p): p is ProductRecord => Boolean(p));
        const linkedOwned = outfit.owned_item_ids
          .map((id) => ownedMap.get(id))
          .filter((o): o is OwnedClothingRecord => Boolean(o));

        return (
          <div
            key={`${outfit.outfit_name}-${idx}`}
            className="space-y-3 rounded-2xl border border-[#E5E0D8] bg-[#FAF8F4] p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-editorial text-lg text-[#1C1C1B]">{outfit.outfit_name}</p>
              {outfit.occasion && <Badge variant="taupe">{outfit.occasion}</Badge>}
            </div>

            {(linkedProducts.length > 0 || linkedOwned.length > 0) && (
              <div className="flex flex-wrap gap-2">
                {linkedProducts.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center gap-2 rounded-xl border border-[#E5E0D8] bg-white p-1.5 pr-2.5 text-xs"
                  >
                    {p.display_image_url && (
                      <img
                        src={p.display_image_url}
                        alt={p.name}
                        className="h-10 w-8 rounded object-cover"
                      />
                    )}
                    <div>
                      <p className="font-medium text-[#1C1C1B]">{p.name}</p>
                      <p className="text-[10px] text-[#78746C]">
                        Discover · {p.price != null ? `${p.currency}${p.price}` : p.category}
                      </p>
                    </div>
                  </div>
                ))}

                {linkedOwned.map((o) => (
                  <div
                    key={o.id}
                    className="flex items-center gap-2 rounded-xl border border-[#55614C]/35 bg-[#EEF1EA]/70 p-1.5 pr-2.5 text-xs"
                  >
                    {o.display_image_url && (
                      <img
                        src={o.display_image_url}
                        alt={o.name}
                        className="h-10 w-8 rounded object-cover"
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
            )}

            {outfit.additional_pieces.length > 0 && (
              <div className="space-y-1">
                <p className="text-[10px] font-medium uppercase tracking-wider text-[#8C7E6E]">
                  Suggested Staples (not logged in wardrobe)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {outfit.additional_pieces.map((piece) => (
                    <Badge key={piece} variant="outline">
                      {piece}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {outfit.styling_note && (
              <p className="text-xs leading-relaxed text-[#4D4942]">{outfit.styling_note}</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function ShoppingAgentClient({
  geminiConfigured,
  geminiModel,
  initialProfile,
  initialProducts,
  initialOwned,
  initialEvaluations,
  initialComparisons,
  initialInspirations,
  initialDigests,
  initialBudget,
  defaultTab = 'evaluate',
  initialProductId,
}: ShoppingAgentClientProps) {
  const { notify } = useToast();

  const [products, setProducts] = useState<ProductRecord[]>(initialProducts);
  const [evaluations, setEvaluations] =
    useState<ProductEvaluationRecord[]>(initialEvaluations);
  const [comparisons, setComparisons] =
    useState<ProductComparisonRecord[]>(initialComparisons);
  const [inspirations, setInspirations] =
    useState<FashionInspirationRecord[]>(initialInspirations);
  const [digests, setDigests] = useState<WeeklyDigestRecord[]>(initialDigests);

  // Tab 1: Evaluation
  const [evalProductId, setEvalProductId] = useState<string>(
    initialProductId ?? initialProducts[0]?.id ?? '',
  );
  const [evaluating, setEvaluating] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);

  // Tab 2: Comparison
  const [compareIds, setCompareIds] = useState<string[]>(() =>
    initialProducts.slice(0, 2).map((p) => p.id),
  );
  const [comparing, setComparing] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);

  // Tab 3: Budget updating state
  const [updatingBudgetId, setUpdatingBudgetId] = useState<string | null>(null);

  // Tab 4: Fashion Discovery & Inspiration linking
  const [inspTitle, setInspTitle] = useState('');
  const [inspExternalUrl, setInspExternalUrl] = useState('');
  const [inspSourceUrl, setInspSourceUrl] = useState('');
  const [inspImagePath, setInspImagePath] = useState<string | null>(null);
  const [inspPreview, setInspPreview] = useState<string | null>(null);
  const [inspStyles, setInspStyles] = useState<string[]>([]);
  const [inspProductIds, setInspProductIds] = useState<string[]>([]);
  const [inspOwnedIds, setInspOwnedIds] = useState<string[]>([]);
  const [inspNotes, setInspNotes] = useState('');
  const [uploadingInsp, setUploadingInsp] = useState(false);
  const [savingInsp, setSavingInsp] = useState(false);
  const [deleteInspTarget, setDeleteInspTarget] =
    useState<FashionInspirationRecord | null>(null);
  const inspFileRef = useRef<HTMLInputElement>(null);

  // Tab 5: Weekly Fashion Assistant
  const [generatingDigest, setGeneratingDigest] = useState(false);
  const [digestError, setDigestError] = useState<string | null>(null);

  const productsMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products],
  );
  const ownedMap = useMemo(
    () => new Map(initialOwned.map((o) => [o.id, o])),
    [initialOwned],
  );
  const evalByProductMap = useMemo(() => {
    const m = new Map<string, ProductEvaluationRecord>();
    for (const ev of evaluations) {
      if (!m.has(ev.product_id)) m.set(ev.product_id, ev);
    }
    return m;
  }, [evaluations]);

  const activeEvaluation = useMemo(
    () => (evalProductId ? evalByProductMap.get(evalProductId) ?? null : null),
    [evalByProductMap, evalProductId],
  );

  // Recompute budget summary dynamically whenever products or evaluations update
  const budgetSummary = useMemo<ShoppingBudgetSummary>(() => {
    const primaryCurrency = initialProfile?.shopping_budget_currency || initialBudget.primary_currency;
    const monthlyBudget =
      initialProfile?.shopping_budget_monthly != null
        ? Number(initialProfile.shopping_budget_monthly)
        : null;
    const maxPerItem =
      initialProfile?.shopping_budget_max_item != null
        ? Number(initialProfile.shopping_budget_max_item)
        : null;

    const totalsByCurrency: Record<string, number> = {};
    let wishlistTotalPrimary = 0;
    let plannedTotalPrimary = 0;
    let highPriorityTotalPrimary = 0;
    let pricedCount = 0;
    let unpricedCount = 0;

    const items = products.map((product) => {
      const ev = evalByProductMap.get(product.id);
      const priority: PurchasePriority =
        product.purchase_priority ?? ev?.purchase_priority ?? 'medium';
      const planned = Boolean(product.planned_for_month);
      const currency = product.currency || primaryCurrency;
      const price = product.price != null ? Number(product.price) : null;

      if (price != null) {
        pricedCount += 1;
        totalsByCurrency[currency] = Number(
          ((totalsByCurrency[currency] ?? 0) + price).toFixed(2),
        );
        if (currency === primaryCurrency) {
          wishlistTotalPrimary += price;
          if (planned) plannedTotalPrimary += price;
          if (priority === 'high') highPriorityTotalPrimary += price;
        }
      } else {
        unpricedCount += 1;
      }

      return {
        product_id: product.id,
        name: product.name,
        brand: product.brand || product.platform,
        category: product.category,
        colour: product.colour,
        display_image_url: product.display_image_url ?? null,
        price,
        currency,
        verdict: ev?.verdict ?? null,
        purchase_priority: priority,
        planned_for_month: planned,
        within_item_cap:
          price != null && maxPerItem != null && currency === primaryCurrency
            ? price <= maxPerItem
            : null,
        percent_of_monthly_budget:
          price != null &&
          monthlyBudget != null &&
          monthlyBudget > 0 &&
          currency === primaryCurrency
            ? Number(((price / monthlyBudget) * 100).toFixed(1))
            : null,
      };
    });

    const pRank: Record<PurchasePriority, number> = { high: 0, medium: 1, low: 2 };
    const vRank: Record<ProductVerdict, number> = { BUY: 0, CONSIDER: 1, SKIP: 2 };
    items.sort((a, b) => {
      const pd = pRank[a.purchase_priority] - pRank[b.purchase_priority];
      if (pd !== 0) return pd;
      const av = a.verdict ? vRank[a.verdict] : 3;
      const bv = b.verdict ? vRank[b.verdict] : 3;
      return av - bv;
    });

    return {
      primary_currency: primaryCurrency,
      monthly_budget: monthlyBudget,
      max_per_item: maxPerItem,
      wishlist_total_primary: Number(wishlistTotalPrimary.toFixed(2)),
      planned_total_primary: Number(plannedTotalPrimary.toFixed(2)),
      high_priority_total_primary: Number(highPriorityTotalPrimary.toFixed(2)),
      estimated_remaining_after_planned:
        monthlyBudget != null ? Number((monthlyBudget - plannedTotalPrimary).toFixed(2)) : null,
      estimated_remaining_after_wishlist:
        monthlyBudget != null ? Number((monthlyBudget - wishlistTotalPrimary).toFixed(2)) : null,
      totals_by_currency: totalsByCurrency,
      priced_count: pricedCount,
      unpriced_count: unpricedCount,
      items,
    };
  }, [products, evalByProductMap, initialProfile, initialBudget.primary_currency]);

  const inspirationProducts = useMemo(
    () => products.filter((p) => p.is_inspiration),
    [products],
  );

  const handleEvaluateProduct = async () => {
    setEvalError(null);
    if (!evalProductId) return;
    if (!geminiConfigured) {
      setEvalError('GEMINI_API_KEY is not configured on the server.');
      return;
    }

    setEvaluating(true);
    try {
      const res = await fetch('/api/shopping/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: evalProductId }),
      });
      const json = (await res.json()) as {
        evaluation?: ProductEvaluationRecord;
        error?: string;
      };
      if (!res.ok || !json.evaluation) {
        throw new Error(json.error ?? 'Failed to evaluate product.');
      }
      setEvaluations((prev) => [
        json.evaluation!,
        ...prev.filter((e) => e.product_id !== json.evaluation!.product_id),
      ]);
      setProducts((prev) =>
        prev.map((p) =>
          p.id === json.evaluation!.product_id
            ? { ...p, purchase_priority: json.evaluation!.purchase_priority }
            : p,
        ),
      );
      notify(`Verdict ready: ${json.evaluation.verdict}`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to evaluate product.';
      setEvalError(msg);
      notify(msg, 'error');
    } finally {
      setEvaluating(false);
    }
  };

  const toggleCompareId = (id: string) => {
    if (compareIds.includes(id)) {
      setCompareIds((prev) => prev.filter((x) => x !== id));
      return;
    }
    if (compareIds.length >= 4) {
      notify('Select up to 4 products to compare side-by-side.', 'info');
      return;
    }
    setCompareIds((prev) => {
      if (prev.includes(id) || prev.length >= 4) return prev;
      return [...prev, id];
    });
  };

  const handleCompareProducts = async () => {
    setCompareError(null);
    if (compareIds.length < 2) {
      setCompareError('Select at least 2 saved products to compare.');
      return;
    }
    if (!geminiConfigured) {
      setCompareError('GEMINI_API_KEY is not configured on the server.');
      return;
    }

    setComparing(true);
    try {
      const res = await fetch('/api/shopping/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productIds: compareIds }),
      });
      const json = (await res.json()) as {
        comparison?: ProductComparisonRecord;
        error?: string;
      };
      if (!res.ok || !json.comparison) {
        throw new Error(json.error ?? 'Failed to compare products.');
      }
      setComparisons((prev) => [json.comparison!, ...prev]);
      notify('Product comparison completed.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to compare products.';
      setCompareError(msg);
      notify(msg, 'error');
    } finally {
      setComparing(false);
    }
  };

  const handleDeleteComparison = async (id: string) => {
    try {
      const res = await fetch(`/api/shopping/compare?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Delete failed.');
      setComparisons((prev) => prev.filter((c) => c.id !== id));
      notify('Comparison removed.', 'success');
    } catch {
      notify('Could not delete comparison.', 'error');
    }
  };

  const handleBudgetItemPatch = async (
    productId: string,
    patch: { purchase_priority?: PurchasePriority; planned_for_month?: boolean },
  ) => {
    setUpdatingBudgetId(productId);
    try {
      const res = await fetch('/api/shopping/budget', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId, ...patch }),
      });
      const json = (await res.json()) as { product?: ProductRecord; error?: string };
      if (!res.ok || !json.product) throw new Error(json.error ?? 'Update failed.');
      setProducts((prev) =>
        prev.map((p) => (p.id === json.product!.id ? json.product! : p)),
      );
      notify('Budget plan updated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update budget plan.', 'error');
    } finally {
      setUpdatingBudgetId(null);
    }
  };

  const handleInspUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingInsp(true);
    try {
      const uploaded = await uploadPrivateImageFile(file, 'inspiration');
      setInspImagePath(uploaded.storage_path);
      setInspPreview(uploaded.signed_url ?? URL.createObjectURL(file));
      notify('Inspiration photograph uploaded.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploadingInsp(false);
      if (inspFileRef.current) inspFileRef.current.value = '';
    }
  };

  const handleSaveInspiration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspTitle.trim()) {
      notify('Title is required for inspiration entries.', 'error');
      return;
    }
    if (!inspImagePath && !inspExternalUrl.trim()) {
      notify('Upload an inspiration image or provide an image URL.', 'error');
      return;
    }

    setSavingInsp(true);
    try {
      const res = await fetch('/api/shopping/inspirations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: inspTitle.trim(),
          image_path: inspImagePath,
          external_image_url: inspExternalUrl.trim(),
          source_url: inspSourceUrl.trim(),
          linked_styles: inspStyles,
          linked_product_ids: inspProductIds,
          linked_owned_ids: inspOwnedIds,
          notes: inspNotes.trim(),
        }),
      });
      const json = (await res.json()) as {
        inspiration?: FashionInspirationRecord;
        error?: string;
      };
      if (!res.ok || !json.inspiration) {
        throw new Error(json.error ?? 'Failed to save inspiration.');
      }
      setInspirations((prev) => [json.inspiration!, ...prev]);
      setInspTitle('');
      setInspExternalUrl('');
      setInspSourceUrl('');
      setInspImagePath(null);
      setInspPreview(null);
      setInspStyles([]);
      setInspProductIds([]);
      setInspOwnedIds([]);
      setInspNotes('');
      notify('Saved inspiration and linked styles/products.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save inspiration.', 'error');
    } finally {
      setSavingInsp(false);
    }
  };

  const handleDeleteInspiration = async () => {
    if (!deleteInspTarget) return;
    try {
      const res = await fetch(
        `/api/shopping/inspirations?id=${encodeURIComponent(deleteInspTarget.id)}`,
        { method: 'DELETE' },
      );
      if (!res.ok) throw new Error('Delete failed.');
      setInspirations((prev) => prev.filter((i) => i.id !== deleteInspTarget.id));
      setDeleteInspTarget(null);
      notify('Inspiration removed.', 'success');
    } catch {
      notify('Could not delete inspiration.', 'error');
    }
  };

  const handleGenerateWeeklyDigest = async () => {
    setDigestError(null);
    if (!geminiConfigured) {
      setDigestError('GEMINI_API_KEY is not configured on the server.');
      return;
    }
    setGeneratingDigest(true);
    try {
      const res = await fetch('/api/shopping/weekly-digest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const json = (await res.json()) as { digest?: WeeklyDigestRecord; error?: string };
      if (!res.ok || !json.digest) {
        throw new Error(json.error ?? 'Failed to generate weekly fashion summary.');
      }
      setDigests((prev) => [json.digest!, ...prev]);
      notify('Weekly Fashion Summary generated.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Weekly summary failed.';
      setDigestError(msg);
      notify(msg, 'error');
    } finally {
      setGeneratingDigest(false);
    }
  };

  const handleDeleteDigest = async (id: string) => {
    try {
      const res = await fetch(`/api/shopping/weekly-digest?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Delete failed.');
      setDigests((prev) => prev.filter((d) => d.id !== id));
      notify('Weekly summary deleted.', 'success');
    } catch {
      notify('Could not delete digest.', 'error');
    }
  };

  const toggleArr = (
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    val: string,
  ) => {
    setter((prev) => (prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]));
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-[#E5E0D8] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#8C7E6E]">
            Phase 4 Personal Buyer
          </p>
          <h1 className="font-editorial mt-1 text-3xl text-[#1C1C1B] sm:text-4xl">
            Personal AI Shopping Agent
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#68645C]">
            Honest BUY / CONSIDER / SKIP verdicts, owned-wardrobe outfit pairings, budget planning,
            multi-product comparisons, linked inspiration boards, and weekly summaries.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/discover">Open Discover</Link>
          </Button>
          <Button asChild variant="dark" size="sm">
            <Link href="/style-analysis?tab=style-profile">Edit Budget & Style Profile</Link>
          </Button>
        </div>
      </div>

      {/* Status Strip */}
      <Card className="border-[#E5E0D8] bg-[#FAF8F4]">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={geminiConfigured ? 'olive' : 'danger'}>
              {geminiConfigured ? `Gemini Ready (${geminiModel})` : 'GEMINI_API_KEY Unset'}
            </Badge>
            <Badge variant="outline">
              {products.length} Saved Product(s) · {initialOwned.length} Owned Item(s)
            </Badge>
            <Badge
              variant={
                initialProfile?.privacy_settings?.share_wardrobe_with_ai ? 'olive' : 'taupe'
              }
            >
              Owned Wardrobe AI Sharing:{' '}
              {initialProfile?.privacy_settings?.share_wardrobe_with_ai ? 'Enabled' : 'Hidden'}
            </Badge>
          </div>
          <Link href="/settings" className="font-medium text-[#55614C] hover:underline">
            Privacy Settings
          </Link>
        </CardContent>
      </Card>

      <Tabs defaultValue={defaultTab}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="evaluate">Product Verdicts ({evaluations.length})</TabsTrigger>
          <TabsTrigger value="compare">Compare Products ({comparisons.length})</TabsTrigger>
          <TabsTrigger value="budget">Shopping Budget</TabsTrigger>
          <TabsTrigger value="discovery">
            Fashion Discovery ({inspirations.length + inspirationProducts.length})
          </TabsTrigger>
          <TabsTrigger value="weekly">Weekly Assistant ({digests.length})</TabsTrigger>
        </TabsList>

        {/* TAB 1: PRODUCT EVALUATION + OUTFIT COMBINATIONS */}
        <TabsContent value="evaluate" className="mt-6 space-y-6">
          <Card className="border-[#E5E0D8] bg-white">
            <CardHeader>
              <CardTitle>Evaluate a Saved Product</CardTitle>
              <CardDescription>
                Evaluates colour, style, preferences, wardrobe compatibility, budget, versatility,
                and real owned-wardrobe outfit combinations.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {products.length > 0 ? (
                <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                  <div className="space-y-1.5">
                    <Label htmlFor="eval-product-select">Saved Discover Product</Label>
                    <Select value={evalProductId} onValueChange={setEvalProductId}>
                      <SelectTrigger id="eval-product-select">
                        <SelectValue placeholder="Choose a saved product" />
                      </SelectTrigger>
                      <SelectContent>
                        {products.map((p) => {
                          const ev = evalByProductMap.get(p.id);
                          return (
                            <SelectItem key={p.id} value={p.id}>
                              {p.name}
                              {p.price != null ? ` (${p.currency}${p.price})` : ' (Price unrecorded)'}
                              {ev ? ` · [${ev.verdict}]` : ''}
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                  </div>

                  <Button
                    type="button"
                    variant="dark"
                    disabled={evaluating || !evalProductId || !geminiConfigured}
                    onClick={handleEvaluateProduct}
                  >
                    <Sparkles className="h-4 w-4" />
                    {evaluating ? 'Evaluating...' : activeEvaluation ? 'Re-Evaluate Product' : 'Evaluate Product'}
                  </Button>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[#D6CEC2] p-6 text-center text-xs text-[#68645C]">
                  Save a product in Discover first to receive a BUY / CONSIDER / SKIP evaluation.
                </div>
              )}

              {evalError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#C87D72] bg-[#FBECEB] px-3 py-2 text-xs text-[#7D2F27]"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{evalError}</span>
                </div>
              )}
            </CardContent>
          </Card>

          {activeEvaluation && productsMap.get(activeEvaluation.product_id) && (
            <Card className="border-[#E5E0D8] bg-white">
              <CardHeader className="border-b border-[#ECE7DE] pb-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {productsMap.get(activeEvaluation.product_id)?.display_image_url && (
                      <img
                        src={productsMap.get(activeEvaluation.product_id)!.display_image_url!}
                        alt={productsMap.get(activeEvaluation.product_id)!.name}
                        className="h-16 w-12 rounded-lg border border-[#E5E0D8] object-cover"
                      />
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={verdictBadgeVariant(activeEvaluation.verdict)}>
                          VERDICT: {activeEvaluation.verdict}
                        </Badge>
                        <Badge variant="taupe" className="capitalize">
                          Priority: {activeEvaluation.purchase_priority}
                        </Badge>
                        <Badge variant="outline">{activeEvaluation.model_used}</Badge>
                      </div>
                      <CardTitle className="mt-1">
                        {productsMap.get(activeEvaluation.product_id)!.name}
                      </CardTitle>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/try-on?productId=${activeEvaluation.product_id}`}>
                        <Layers className="h-3.5 w-3.5" />
                        Try On
                      </Link>
                    </Button>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-6 pt-6">
                <div className="rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] p-4 text-xs leading-relaxed text-[#1C1C1B]">
                  <p className="font-medium uppercase tracking-wider text-[#8C7E6E]">
                    Verdict Explanation
                  </p>
                  <p className="mt-1.5 text-sm">{activeEvaluation.verdict_reasoning}</p>
                  {activeEvaluation.limitations && (
                    <p className="mt-2 text-[#68645C]">
                      <strong>Limitations:</strong> {activeEvaluation.limitations}
                    </p>
                  )}
                </div>

                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {[
                    ['Colour Compatibility', activeEvaluation.colour_compatibility],
                    ['Style Compatibility', activeEvaluation.style_compatibility],
                    ['Preference Suitability', activeEvaluation.preference_suitability],
                    ['Existing Wardrobe Compatibility', activeEvaluation.wardrobe_compatibility],
                    ['Budget Suitability', activeEvaluation.budget_suitability],
                    ['Versatility', activeEvaluation.versatility],
                  ].map(([label, text]) => (
                    <div
                      key={label}
                      className="space-y-1 rounded-xl border border-[#E5E0D8] bg-white p-3.5 text-xs"
                    >
                      <p className="font-medium uppercase tracking-wider text-[#8C7E6E]">
                        {label}
                      </p>
                      <p className="leading-relaxed text-[#383836]">{text}</p>
                    </div>
                  ))}
                </div>

                <div className="space-y-3 border-t border-[#ECE7DE] pt-5">
                  <p className="text-xs font-medium uppercase tracking-wider text-[#8C7E6E]">
                    Outfit Combinations Using Owned Clothes & Saved Items
                  </p>
                  <OutfitCombinationCards
                    outfits={activeEvaluation.outfit_combinations}
                    productsMap={productsMap}
                    ownedMap={ownedMap}
                  />
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* TAB 2: PRODUCT COMPARISON */}
        <TabsContent value="compare" className="mt-6 space-y-6">
          <Card className="border-[#E5E0D8] bg-white">
            <CardHeader>
              <div className="flex items-center gap-2 text-[#55614C]">
                <Scale className="h-4 w-4" />
                <span className="text-xs font-medium uppercase tracking-wider">
                  Side-by-Side Comparison
                </span>
              </div>
              <CardTitle>Compare Two or More Saved Products</CardTitle>
              <CardDescription>
                Select 2–4 products to compare across price, colour, style, versatility, wardrobe
                compatibility, and personal preferences.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {products.length >= 2 ? (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {products.map((p) => {
                    const selected = compareIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => toggleCompareId(p.id)}
                        className={`flex items-center gap-3 rounded-2xl border p-2.5 text-left transition ${
                          selected
                            ? 'border-[#55614C] bg-[#EEF1EA]/60 ring-1 ring-[#55614C]'
                            : 'border-[#E5E0D8] bg-white hover:bg-[#FAF8F4]'
                        }`}
                      >
                        <div className="h-14 w-11 shrink-0 overflow-hidden rounded-lg bg-[#EFEAE0]">
                          {p.display_image_url && (
                            <img
                              src={p.display_image_url}
                              alt={p.name}
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 text-xs">
                          <p className="truncate font-medium text-[#1C1C1B]">{p.name}</p>
                          <p className="truncate text-[#68645C]">
                            {p.price != null ? `${p.currency}${p.price}` : 'Price unrecorded'} ·{' '}
                            {p.colour || p.category}
                          </p>
                        </div>
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                            selected
                              ? 'border-[#55614C] bg-[#55614C] text-white'
                              : 'border-[#D6CEC2]'
                          }`}
                        >
                          {selected && <Check className="h-2.5 w-2.5" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-[#68645C]">
                  Save at least 2 products in Discover to run a side-by-side comparison.
                </p>
              )}

              {compareError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#C87D72] bg-[#FBECEB] px-3 py-2 text-xs text-[#7D2F27]"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{compareError}</span>
                </div>
              )}

              <div className="flex items-center justify-between">
                <span className="text-xs text-[#68645C]">{compareIds.length} selected (min 2, max 4)</span>
                <Button
                  type="button"
                  variant="dark"
                  disabled={comparing || compareIds.length < 2 || !geminiConfigured}
                  onClick={handleCompareProducts}
                >
                  <Scale className="h-4 w-4" />
                  {comparing ? 'Comparing...' : 'Compare Selected Products'}
                </Button>
              </div>
            </CardContent>
          </Card>

          {comparisons.map((comp) => {
            const winner = comp.recommended_product_id
              ? productsMap.get(comp.recommended_product_id)
              : null;
            return (
              <Card key={comp.id} className="border-[#E5E0D8] bg-white">
                <CardHeader className="flex flex-row items-start justify-between gap-3 border-b border-[#ECE7DE] pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="olive">
                        {winner ? `Recommended: ${winner.name}` : 'No Clear Winner'}
                      </Badge>
                      <Badge variant="outline">{comp.model_used}</Badge>
                      <span className="text-[11px] text-[#78746C]">
                        {formatDateTimeIST(comp.created_at)}
                      </span>
                    </div>
                    <CardTitle className="mt-2">{comp.recommendation_summary}</CardTitle>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteComparison(comp.id)}
                    className="rounded-lg p-1.5 text-[#9B3B2E] hover:bg-[#FBECEB]"
                    aria-label="Delete comparison"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </CardHeader>

                <CardContent className="space-y-5 pt-5">
                  <p className="text-xs leading-relaxed text-[#1C1C1B]">{comp.reasoning}</p>

                  {comp.item_notes.length > 0 && (
                    <div className="grid gap-3 md:grid-cols-2">
                      {comp.item_notes.map((note) => {
                        const prod = productsMap.get(note.product_id);
                        return (
                          <div
                            key={note.product_id}
                            className="space-y-2 rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] p-3.5 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-[#1C1C1B]">
                                {prod?.name ?? 'Product'}
                              </span>
                              <Badge variant={verdictBadgeVariant(note.verdict)}>
                                {note.verdict}
                              </Badge>
                            </div>
                            {note.strengths.length > 0 && (
                              <p className="text-[#55614C]">
                                <strong>Strengths:</strong> {note.strengths.join(' · ')}
                              </p>
                            )}
                            {note.drawbacks.length > 0 && (
                              <p className="text-[#7D2F27]">
                                <strong>Drawbacks:</strong> {note.drawbacks.join(' · ')}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="grid gap-3 md:grid-cols-3">
                    {[
                      ['Price', comp.price_comparison],
                      ['Colour', comp.colour_comparison],
                      ['Style', comp.style_comparison],
                      ['Versatility', comp.versatility_comparison],
                      ['Wardrobe Compatibility', comp.wardrobe_compatibility_comparison],
                      ['Personal Preferences', comp.preferences_comparison],
                    ].map(([title, body]) => (
                      <div
                        key={title}
                        className="rounded-xl border border-[#E5E0D8] bg-white p-3 text-xs"
                      >
                        <p className="font-medium uppercase tracking-wider text-[#8C7E6E]">
                          {title}
                        </p>
                        <p className="mt-1 leading-relaxed text-[#383836]">{body}</p>
                      </div>
                    ))}
                  </div>

                  {comp.limitations && (
                    <p className="text-[11px] text-[#78746C]">
                      <strong>Limitations:</strong> {comp.limitations}
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </TabsContent>

        {/* TAB 3: SHOPPING BUDGET DASHBOARD */}
        <TabsContent value="budget" className="mt-6 space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="border-[#E5E0D8] bg-white p-5">
              <p className="text-[11px] uppercase tracking-wider text-[#8C7E6E]">
                Monthly Shopping Budget
              </p>
              <p className="font-editorial mt-1 text-2xl text-[#1C1C1B]">
                {budgetSummary.monthly_budget != null
                  ? `${budgetSummary.primary_currency}${formatNumberIN(budgetSummary.monthly_budget)}`
                  : 'Not set'}
              </p>
              <p className="mt-1 text-xs text-[#68645C]">
                {budgetSummary.max_per_item != null
                  ? `Item cap: ${budgetSummary.primary_currency}${formatNumberIN(budgetSummary.max_per_item)}`
                  : 'No per-item cap set'}
              </p>
            </Card>

            <Card className="border-[#E5E0D8] bg-white p-5">
              <p className="text-[11px] uppercase tracking-wider text-[#8C7E6E]">
                Wishlist Total ({budgetSummary.primary_currency})
              </p>
              <p className="font-editorial mt-1 text-2xl text-[#1C1C1B]">
                {budgetSummary.primary_currency}
                {formatNumberIN(budgetSummary.wishlist_total_primary)}
              </p>
              <p className="mt-1 text-xs text-[#68645C]">
                {budgetSummary.priced_count} priced · {budgetSummary.unpriced_count} unpriced
              </p>
            </Card>

            <Card className="border-[#E5E0D8] bg-white p-5">
              <p className="text-[11px] uppercase tracking-wider text-[#8C7E6E]">
                Planned This Month
              </p>
              <p className="font-editorial mt-1 text-2xl text-[#1C1C1B]">
                {budgetSummary.primary_currency}
                {formatNumberIN(budgetSummary.planned_total_primary)}
              </p>
              <p className="mt-1 text-xs text-[#68645C]">
                High-priority total: {budgetSummary.primary_currency}
                {formatNumberIN(budgetSummary.high_priority_total_primary)}
              </p>
            </Card>

            <Card className="border-[#E5E0D8] bg-white p-5">
              <p className="text-[11px] uppercase tracking-wider text-[#8C7E6E]">
                Estimated Remaining
              </p>
              <p
                className={`font-editorial mt-1 text-2xl ${
                  budgetSummary.estimated_remaining_after_planned != null &&
                  budgetSummary.estimated_remaining_after_planned < 0
                    ? 'text-[#9B3B2E]'
                    : 'text-[#55614C]'
                }`}
              >
                {budgetSummary.estimated_remaining_after_planned != null
                  ? `${budgetSummary.primary_currency}${formatNumberIN(budgetSummary.estimated_remaining_after_planned)}`
                  : 'Set monthly budget'}
              </p>
              <p className="mt-1 text-xs text-[#68645C]">
                {budgetSummary.estimated_remaining_after_wishlist != null
                  ? `If buying all: ${budgetSummary.primary_currency}${formatNumberIN(budgetSummary.estimated_remaining_after_wishlist)}`
                  : 'Never estimates missing prices'}
              </p>
            </Card>
          </div>

          <Card className="border-[#E5E0D8] bg-white">
            <CardHeader>
              <div className="flex items-center gap-2 text-[#55614C]">
                <DollarSign className="h-4 w-4" />
                <span className="text-xs font-medium uppercase tracking-wider">
                  Verified Price & Purchase Priority Queue
                </span>
              </div>
              <CardTitle>Wishlist Budget Breakdown</CardTitle>
              <CardDescription>
                Uses only actual recorded product prices — unpriced items are marked explicitly and
                never guessed.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-3">
              {budgetSummary.items.length > 0 ? (
                budgetSummary.items.map((item) => (
                  <div
                    key={item.product_id}
                    className="flex flex-col gap-3 rounded-2xl border border-[#E5E0D8] bg-[#FAF8F4] p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-14 w-11 shrink-0 overflow-hidden rounded-lg bg-[#EFEAE0]">
                        {item.display_image_url && (
                          <img
                            src={item.display_image_url}
                            alt={item.name}
                            className="h-full w-full object-cover"
                          />
                        )}
                      </div>
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-sm text-[#1C1C1B]">{item.name}</span>
                          {item.verdict && (
                            <Badge variant={verdictBadgeVariant(item.verdict)}>
                              {item.verdict}
                            </Badge>
                          )}
                          {item.within_item_cap === false && (
                            <Badge variant="danger">Over Item Cap</Badge>
                          )}
                        </div>
                        <p className="text-xs text-[#68645C]">
                          {item.price != null
                            ? `${item.currency}${formatNumberIN(item.price)}${
                                item.percent_of_monthly_budget != null
                                  ? ` (${item.percent_of_monthly_budget}% of monthly budget)`
                                  : ''
                              }`
                            : 'Price not recorded'}{' '}
                          · {item.brand} · {item.category}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <div className="w-32">
                        <Select
                          value={item.purchase_priority}
                          disabled={updatingBudgetId === item.product_id}
                          onValueChange={(v) =>
                            handleBudgetItemPatch(item.product_id, {
                              purchase_priority: v as PurchasePriority,
                            })
                          }
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="high">High Priority</SelectItem>
                            <SelectItem value="medium">Medium Priority</SelectItem>
                            <SelectItem value="low">Low Priority</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <label className="flex items-center gap-2 text-xs font-medium text-[#1C1C1B]">
                        <Switch
                          checked={item.planned_for_month}
                          disabled={updatingBudgetId === item.product_id}
                          onCheckedChange={(v) =>
                            handleBudgetItemPatch(item.product_id, { planned_for_month: v })
                          }
                        />
                        Plan This Month
                      </label>
                    </div>
                  </div>
                ))
              ) : (
                <p className="py-6 text-center text-xs text-[#68645C]">
                  No Discover products saved yet.
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: FASHION DISCOVERY & INSPIRATION LINKING */}
        <TabsContent value="discovery" className="mt-6 space-y-6">
          <Card className="border-[#E5E0D8] bg-white">
            <CardHeader>
              <CardTitle>Save & Link Fashion Inspiration</CardTitle>
              <CardDescription>
                Upload inspiration photographs or link accessible references to specific aesthetics,
                saved products, and owned garments. Live store availability is never fabricated.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveInspiration} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="insp-title">
                      Inspiration Title <span className="text-[#9B3B2E]">*</span>
                    </Label>
                    <Input
                      id="insp-title"
                      required
                      value={inspTitle}
                      onChange={(e) => setInspTitle(e.target.value)}
                      placeholder="e.g. Ecru Overshirt + Charcoal Pleated Drape"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="insp-source">Source Article / Editorial URL (optional)</Label>
                    <Input
                      id="insp-source"
                      type="url"
                      value={inspSourceUrl}
                      onChange={(e) => setInspSourceUrl(e.target.value)}
                      placeholder="https://example.com/lookbook"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-[auto_1fr] sm:items-end">
                  <div>
                    <input
                      ref={inspFileRef}
                      type="file"
                      accept="image/*"
                      onChange={handleInspUpload}
                      className="hidden"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      disabled={uploadingInsp}
                      onClick={() => inspFileRef.current?.click()}
                    >
                      <ImagePlus className="h-4 w-4" />
                      {uploadingInsp ? 'Uploading...' : 'Upload Inspiration Photo'}
                    </Button>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="insp-ext-url">Or Direct Image URL</Label>
                    <Input
                      id="insp-ext-url"
                      type="url"
                      value={inspExternalUrl}
                      onChange={(e) => {
                        setInspExternalUrl(e.target.value);
                        if (!inspImagePath) setInspPreview(e.target.value || null);
                      }}
                      placeholder="https://images.example.com/outfit.jpg"
                    />
                  </div>
                </div>

                {inspPreview && (
                  <img
                    src={inspPreview}
                    alt="Inspiration preview"
                    className="h-36 w-28 rounded-xl border border-[#E5E0D8] object-cover"
                  />
                )}

                <div className="space-y-2">
                  <Label>Link to Fashion Aesthetics</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {FASHION_AESTHETICS.map((aes) => {
                      const active = inspStyles.includes(aes);
                      return (
                        <button
                          key={aes}
                          type="button"
                          onClick={() => toggleArr(setInspStyles, aes)}
                          className={`rounded-full border px-3 py-1 text-xs ${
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

                {products.length > 0 && (
                  <div className="space-y-2">
                    <Label>Link to Saved Discover Products</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {products.slice(0, 12).map((p) => {
                        const active = inspProductIds.includes(p.id);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => toggleArr(setInspProductIds, p.id)}
                            className={`rounded-full border px-3 py-1 text-xs ${
                              active
                                ? 'border-[#1C1C1B] bg-[#1C1C1B] text-[#F8F6F1]'
                                : 'border-[#E5E0D8] bg-white text-[#4D4942]'
                            }`}
                          >
                            {p.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {initialOwned.length > 0 && (
                  <div className="space-y-2">
                    <Label>Link to Owned Wardrobe Pieces</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {initialOwned.slice(0, 12).map((o) => {
                        const active = inspOwnedIds.includes(o.id);
                        return (
                          <button
                            key={o.id}
                            type="button"
                            onClick={() => toggleArr(setInspOwnedIds, o.id)}
                            className={`rounded-full border px-3 py-1 text-xs ${
                              active
                                ? 'border-[#55614C] bg-[#55614C] text-[#F8F6F1]'
                                : 'border-[#E5E0D8] bg-white text-[#4D4942]'
                            }`}
                          >
                            {o.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="insp-notes">Styling Notes</Label>
                  <Textarea
                    id="insp-notes"
                    rows={2}
                    value={inspNotes}
                    onChange={(e) => setInspNotes(e.target.value)}
                    placeholder="Notes on silhouette, cuff drape, or palette inspiration..."
                  />
                </div>

                <div className="flex justify-end">
                  <Button type="submit" variant="dark" disabled={savingInsp || uploadingInsp}>
                    <ShoppingBag className="h-4 w-4" />
                    {savingInsp ? 'Saving...' : 'Save Inspiration'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {(inspirations.length > 0 || inspirationProducts.length > 0) && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {inspirations.map((insp) => (
                <Card key={insp.id} className="overflow-hidden border-[#E5E0D8] bg-white">
                  <div className="aspect-[4/5] bg-[#EFEAE0]">
                    {insp.display_image_url && (
                      <img
                        src={insp.display_image_url}
                        alt={insp.title}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <CardContent className="space-y-2 p-4 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-medium text-sm text-[#1C1C1B]">{insp.title}</p>
                      <button
                        type="button"
                        onClick={() => setDeleteInspTarget(insp)}
                        className="rounded p-1 text-[#9B3B2E] hover:bg-[#FBECEB]"
                        aria-label={`Delete ${insp.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {insp.linked_styles.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {insp.linked_styles.map((s) => (
                          <Badge key={s} variant="olive">
                            {s}
                          </Badge>
                        ))}
                      </div>
                    )}
                    {insp.linked_product_ids.length > 0 && (
                      <p className="text-[#55614C]">
                        Linked products:{' '}
                        {insp.linked_product_ids
                          .map((id) => productsMap.get(id)?.name)
                          .filter(Boolean)
                          .join(', ')}
                      </p>
                    )}
                    {insp.notes && <p className="text-[#68645C]">{insp.notes}</p>}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* TAB 5: WEEKLY FASHION ASSISTANT */}
        <TabsContent value="weekly" className="mt-6 space-y-6">
          <Card className="border-[#E5E0D8] bg-white">
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2 text-[#55614C]">
                  <CalendarDays className="h-4 w-4" />
                  <span className="text-xs font-medium uppercase tracking-wider">
                    Weekly Briefing
                  </span>
                </div>
                <CardTitle>Weekly Fashion Assistant</CardTitle>
                <CardDescription>
                  Summarizes recommended outfits, new ideas, verified products worth considering,
                  existing wardrobe combos, and gaps using only your stored data.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="dark"
                disabled={generatingDigest || !geminiConfigured}
                onClick={handleGenerateWeeklyDigest}
              >
                <Sparkles className="h-4 w-4" />
                {generatingDigest ? 'Summarizing...' : 'Generate Weekly Summary'}
              </Button>
            </CardHeader>
            {digestError && (
              <CardContent>
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#C87D72] bg-[#FBECEB] px-3 py-2 text-xs text-[#7D2F27]"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{digestError}</span>
                </div>
              </CardContent>
            )}
          </Card>

          {digests.map((digest) => (
            <Card key={digest.id} className="border-[#E5E0D8] bg-white">
              <CardHeader className="flex flex-row items-start justify-between gap-3 border-b border-[#ECE7DE] pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="olive">{digest.week_label}</Badge>
                    <Badge variant="outline">{digest.model_used}</Badge>
                  </div>
                  <CardTitle className="mt-2">Weekly Style & Shopping Summary</CardTitle>
                  <CardDescription className="mt-1">{digest.summary}</CardDescription>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteDigest(digest.id)}
                  className="rounded-lg p-1.5 text-[#9B3B2E] hover:bg-[#FBECEB]"
                  aria-label={`Delete ${digest.week_label}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </CardHeader>

              <CardContent className="space-y-6 pt-6">
                <div className="space-y-3">
                  <p className="text-xs font-medium uppercase tracking-wider text-[#8C7E6E]">
                    1. Recommended Outfits
                  </p>
                  <OutfitCombinationCards
                    outfits={digest.recommended_outfits}
                    productsMap={productsMap}
                    ownedMap={ownedMap}
                  />
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2 rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] p-4">
                    <p className="text-xs font-medium uppercase tracking-wider text-[#8C7E6E]">
                      2. New Fashion Ideas
                    </p>
                    <ul className="space-y-1.5 text-xs text-[#1C1C1B]">
                      {digest.new_fashion_ideas.map((idea) => (
                        <li key={idea}>• {idea}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-2 rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] p-4">
                    <p className="text-xs font-medium uppercase tracking-wider text-[#8C7E6E]">
                      5. Potential Wardrobe Gaps
                    </p>
                    <ul className="space-y-1.5 text-xs text-[#1C1C1B]">
                      {digest.potential_wardrobe_gaps.map((gap) => (
                        <li key={gap}>• {gap}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="space-y-3">
                  <p className="text-xs font-medium uppercase tracking-wider text-[#8C7E6E]">
                    3. Saved Products Worth Considering
                  </p>
                  {digest.products_worth_considering.length > 0 ? (
                    <div className="grid gap-3 md:grid-cols-2">
                      {digest.products_worth_considering.map((item) => {
                        const prod = productsMap.get(item.product_id);
                        return (
                          <div
                            key={item.product_id}
                            className="flex items-start gap-3 rounded-xl border border-[#E5E0D8] bg-white p-3 text-xs"
                          >
                            {prod?.display_image_url && (
                              <img
                                src={prod.display_image_url}
                                alt={prod.name}
                                className="h-14 w-11 rounded object-cover"
                              />
                            )}
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-medium text-[#1C1C1B]">
                                  {prod?.name ?? 'Saved Product'}
                                </span>
                                <Badge variant={verdictBadgeVariant(item.verdict)}>
                                  {item.verdict}
                                </Badge>
                              </div>
                              {prod?.price != null && (
                                <p className="font-medium text-[#55614C]">
                                  {prod.currency}
                                  {formatNumberIN(prod.price)}
                                </p>
                              )}
                              <p className="text-[#4D4942]">{item.reason}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-[#68645C]">
                      No saved Discover products highlighted for this week.
                    </p>
                  )}
                </div>

                <div className="space-y-3">
                  <p className="text-xs font-medium uppercase tracking-wider text-[#8C7E6E]">
                    4. Existing Wardrobe Combinations
                  </p>
                  <OutfitCombinationCards
                    outfits={digest.existing_wardrobe_combinations}
                    productsMap={productsMap}
                    ownedMap={ownedMap}
                  />
                </div>

                {digest.limitations && (
                  <p className="rounded-xl border border-[#ECE7DE] bg-[#FAF8F4] px-3 py-2 text-[11px] text-[#68645C]">
                    <strong>Data Scope & Limitations:</strong> {digest.limitations}
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={deleteInspTarget !== null}
        onOpenChange={(o) => !o && setDeleteInspTarget(null)}
        title="Delete inspiration entry?"
        description="Removes this fashion inspiration card and deletes any uploaded private image."
        confirmLabel="Delete Inspiration"
        onConfirm={handleDeleteInspiration}
      />
    </div>
  );
}
