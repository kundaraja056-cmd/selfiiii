'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Camera,
  Download,
  Lock,
  LogOut,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useToast } from '@/components/ToastProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { clearWardrobeCache } from '@/lib/cache/indexedDb';
import type { ProfilePhotoRecord, ProfileRecord, StylePreferenceRecord } from '@/lib/types';

interface SettingsClientProps {
  ownerEmail: string;
  geminiConfigured: boolean;
  geminiModel: string;
  tryonConfigured?: boolean;
  tryonProviderName?: string | null;
  initialProfile: ProfileRecord | null;
  initialPhotos: ProfilePhotoRecord[];
  initialPreferences: StylePreferenceRecord[];
  counts: {
    products: number;
    owned: number;
    collections: number;
    analyses?: number;
    recommendations?: number;
    tryon_jobs?: number;
    shopping_records?: number;
  };
}

type DeleteScope =
  | 'all'
  | 'photos'
  | 'products'
  | 'wardrobe'
  | 'collections'
  | 'ai_history'
  | 'tryon_history'
  | 'shopping_history';

export function SettingsClient({
  ownerEmail,
  geminiConfigured,
  geminiModel,
  tryonConfigured = false,
  tryonProviderName = null,
  initialProfile,
  initialPhotos,
  initialPreferences,
  counts,
}: SettingsClientProps) {
  const { notify } = useToast();
  const router = useRouter();

  const [sharePhotosWithAi, setSharePhotosWithAi] = useState(
    initialProfile?.privacy_settings?.share_photos_with_ai ?? false,
  );
  const [shareWardrobeWithAi, setShareWardrobeWithAi] = useState(
    initialProfile?.privacy_settings?.share_wardrobe_with_ai ?? false,
  );
  const [shareProductsWithAi, setShareProductsWithAi] = useState(
    initialProfile?.privacy_settings?.share_products_with_ai ?? true,
  );
  const [sharePhotosWithTryOn, setSharePhotosWithTryOn] = useState(
    initialProfile?.privacy_settings?.share_photos_with_tryon === true,
  );
  const [savingPrivacy, setSavingPrivacy] = useState(false);

  const [photoCount, setPhotoCount] = useState(initialPhotos.length);
  const [itemCounts, setItemCounts] = useState({
    products: counts.products,
    owned: counts.owned,
    collections: counts.collections,
    analyses: counts.analyses ?? 0,
    recommendations: counts.recommendations ?? 0,
    tryon_jobs: counts.tryon_jobs ?? 0,
    shopping_records: counts.shopping_records ?? 0,
  });

  const [deleteScope, setDeleteScope] = useState<DeleteScope | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);

  const handleSavePrivacy = async (
    nextPhotos: boolean,
    nextWardrobe: boolean,
    nextProducts: boolean,
    nextTryOn: boolean,
  ) => {
    const prev = {
      photos: sharePhotosWithAi,
      wardrobe: shareWardrobeWithAi,
      products: shareProductsWithAi,
      tryon: sharePhotosWithTryOn,
    };
    setSharePhotosWithAi(nextPhotos);
    setShareWardrobeWithAi(nextWardrobe);
    setShareProductsWithAi(nextProducts);
    setSharePhotosWithTryOn(nextTryOn);

    setSavingPrivacy(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          privacy_settings: {
            share_photos_with_ai: nextPhotos,
            share_wardrobe_with_ai: nextWardrobe,
            share_products_with_ai: nextProducts,
            share_photos_with_tryon: nextTryOn,
          },
        }),
      });
      if (!res.ok) throw new Error('Update failed.');
      notify('Privacy preferences saved.', 'success');
    } catch {
      setSharePhotosWithAi(prev.photos);
      setShareWardrobeWithAi(prev.wardrobe);
      setShareProductsWithAi(prev.products);
      setSharePhotosWithTryOn(prev.tryon);
      notify('Could not save privacy preferences.', 'error');
    } finally {
      setSavingPrivacy(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await fetch('/api/settings/export');
      if (!res.ok) throw new Error('Export failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `my-digital-wardrobe-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      notify('Exported complete JSON wardrobe archive.', 'success');
    } catch {
      notify('Failed to export personal data.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteScope) return;
    setDeleting(true);
    try {
      const res = await fetch('/api/settings/data', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scope: deleteScope,
          confirmation: 'DELETE',
        }),
      });
      if (!res.ok) {
        const json = (await res.json()) as { error?: string };
        throw new Error(json.error ?? 'Deletion failed.');
      }

      await clearWardrobeCache();

      if (deleteScope === 'photos' || deleteScope === 'all') setPhotoCount(0);
      if (deleteScope === 'products') setItemCounts((c) => ({ ...c, products: 0 }));
      if (deleteScope === 'wardrobe') setItemCounts((c) => ({ ...c, owned: 0 }));
      if (deleteScope === 'collections') setItemCounts((c) => ({ ...c, collections: 0 }));
      if (deleteScope === 'ai_history') {
        setItemCounts((c) => ({ ...c, analyses: 0, recommendations: 0 }));
      }
      if (deleteScope === 'tryon_history') {
        setItemCounts((c) => ({ ...c, tryon_jobs: 0 }));
      }
      if (deleteScope === 'shopping_history') {
        setItemCounts((c) => ({ ...c, shopping_records: 0 }));
      }
      if (deleteScope === 'all') {
        setItemCounts({
          products: 0,
          owned: 0,
          collections: 0,
          analyses: 0,
          recommendations: 0,
          tryon_jobs: 0,
          shopping_records: 0,
        });
      }

      setDeleteScope(null);
      notify('Selected records and private storage files removed.', 'success');
      router.refresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to delete records.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleSignOut = async () => {
    await clearWardrobeCache();
    await fetch('/api/auth/signout', { method: 'POST' });
    router.replace('/login');
    router.refresh();
  };

  const scopeMeta: Record<DeleteScope, { title: string; desc: string; phrase?: string }> = {
    photos: {
      title: 'Delete all profile photographs?',
      desc: `Permanently delete ${photoCount} private profile photograph(s) from database and Supabase Storage.`,
    },
    products: {
      title: 'Clear all saved Discover products?',
      desc: `Remove all ${itemCounts.products} saved wishlist product(s) and their uploaded screenshots.`,
    },
    wardrobe: {
      title: 'Clear owned wardrobe inventory?',
      desc: `Remove all ${itemCounts.owned} owned garment(s) and their uploaded photos.`,
    },
    collections: {
      title: 'Delete all collections?',
      desc: `Delete all ${itemCounts.collections} Style Board collection(s). Underlying items stay intact.`,
    },
    ai_history: {
      title: 'Clear AI styling & feedback history?',
      desc: `Remove ${itemCounts.analyses} style analysis run(s), ${itemCounts.recommendations} recommendation(s)/feedback, and Stylist chat messages.`,
    },
    tryon_history: {
      title: 'Clear Virtual Try-On history?',
      desc: `Remove all ${itemCounts.tryon_jobs} try-on job(s) and delete their generated visualization images from private storage.`,
    },
    shopping_history: {
      title: 'Clear Shopping Agent history?',
      desc: `Remove ${itemCounts.shopping_records} product verdict(s), comparisons, linked inspirations, and weekly summaries.`,
    },
    all: {
      title: 'Delete ALL personal wardrobe data?',
      desc: 'This permanently erases all profile fields, private photographs, Discover products, owned garments, collections, AI analyses/chat, and local IndexedDB cache.',
      phrase: 'DELETE',
    },
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-[#E5E0D8] pb-6">
        <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#8C7E6E]">
          Account & Governance
        </p>
        <h1 className="font-editorial mt-1 text-3xl text-[#1C1C1B] sm:text-4xl">
          Settings
        </h1>
        <p className="mt-2 max-w-xl text-sm text-[#68645C]">
          Manage single-owner access, private photograph storage, Gemini AI provider status,
          privacy consent controls, JSON exports, and data deletion.
        </p>
      </div>

      {/* AI Provider Status */}
      <Card className="border-[#E5E0D8] bg-[#FAF8F4]">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2 text-[#55614C]">
            <Sparkles className="h-4 w-4" />
            <span className="text-xs font-medium uppercase tracking-wider">AI Provider Status</span>
          </div>
          <CardTitle>Google Gemini Integration</CardTitle>
          <CardDescription>
            Server-side SDK only — your API key is never exposed to the browser, and Gemini chat
            never transmits personal photographs automatically.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={geminiConfigured ? 'olive' : 'danger'}>
              {geminiConfigured ? 'Connected' : 'GEMINI_API_KEY Unset'}
            </Badge>
            <Badge variant="outline">Model: {geminiModel}</Badge>
            <Badge variant={tryonConfigured ? 'olive' : 'taupe'}>
              {tryonConfigured
                ? `Try-On: ${tryonProviderName ?? 'Configured'}`
                : 'Try-On Provider Unconfigured'}
            </Badge>
          </div>
          <div className="flex gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/stylist">Open AI Stylist</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/try-on">Try-On Studio</Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Profile Management */}
        <Card className="border-[#E5E0D8] bg-white">
          <CardHeader>
            <div className="flex items-center gap-2 text-[#55614C]">
              <User className="h-4 w-4" />
              <span className="text-xs font-medium uppercase tracking-wider">Identity</span>
            </div>
            <CardTitle>Profile Management</CardTitle>
            <CardDescription>
              Edit display name, body measurements, sizes, colours, and aesthetic preferences.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <div className="text-xs text-[#68645C]">
              <p className="font-medium text-[#1C1C1B]">
                {initialProfile?.name || 'Name not configured'}
              </p>
              <p>{initialPreferences.length} aesthetic(s) selected</p>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href="/profile">Open My Profile</Link>
            </Button>
          </CardContent>
        </Card>

        {/* Photograph Management */}
        <Card className="border-[#E5E0D8] bg-white">
          <CardHeader>
            <div className="flex items-center gap-2 text-[#8C7E6E]">
              <Camera className="h-4 w-4" />
              <span className="text-xs font-medium uppercase tracking-wider">Private Media</span>
            </div>
            <CardTitle>Photograph Management</CardTitle>
            <CardDescription>
              Stored in private Supabase bucket{' '}
              <code className="rounded bg-[#F3EFE8] px-1">wardrobe-private</code>; excluded from
              public service-worker caches.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-medium text-[#1C1C1B]">
              {photoCount} profile photo(s) stored
            </span>
            <div className="flex gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href="/profile">Manage</Link>
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={photoCount === 0}
                onClick={() => setDeleteScope('photos')}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Photos
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Privacy Settings */}
      <Card className="border-[#E5E0D8] bg-white">
        <CardHeader>
          <div className="flex items-center gap-2 text-[#55614C]">
            <ShieldCheck className="h-4 w-4" />
            <span className="text-xs font-medium uppercase tracking-wider">Consent Controls</span>
          </div>
          <CardTitle>Privacy Settings</CardTitle>
          <CardDescription>
            Control strictly which parts of your digital wardrobe are shared with server-side Gemini
            requests.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-4 rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] p-4">
            <div>
              <p className="text-sm font-medium text-[#1C1C1B]">
                Allow Gemini Style Analysis to process selected profile photographs
              </p>
              <p className="text-xs text-[#68645C]">
                Off by default. Stylist Chat and the Recommendation Engine never send raw photographs.
              </p>
            </div>
            <Switch
              checked={sharePhotosWithAi}
              disabled={savingPrivacy}
              onCheckedChange={(v) =>
                handleSavePrivacy(v, shareWardrobeWithAi, shareProductsWithAi, sharePhotosWithTryOn)
              }
            />
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] p-4">
            <div>
              <p className="text-sm font-medium text-[#1C1C1B]">
                Allow Virtual Try-On to transmit selected photos to approved external VTON provider
              </p>
              <p className="text-xs text-[#68645C]">
                Off by default. Images only leave the app when you explicitly confirm generation.
              </p>
            </div>
            <Switch
              checked={sharePhotosWithTryOn}
              disabled={savingPrivacy}
              onCheckedChange={(v) =>
                handleSavePrivacy(sharePhotosWithAi, shareWardrobeWithAi, shareProductsWithAi, v)
              }
            />
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] p-4">
            <div>
              <p className="text-sm font-medium text-[#1C1C1B]">
                Include owned wardrobe items in AI Stylist & Recommendations context
              </p>
              <p className="text-xs text-[#68645C]">
                Helps match saved Discover items against garments you already own without suggesting duplicates.
              </p>
            </div>
            <Switch
              checked={shareWardrobeWithAi}
              disabled={savingPrivacy}
              onCheckedChange={(v) =>
                handleSavePrivacy(sharePhotosWithAi, v, shareProductsWithAi, sharePhotosWithTryOn)
              }
            />
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] p-4">
            <div>
              <p className="text-sm font-medium text-[#1C1C1B]">
                Include saved Discover products in AI Stylist & Recommendations context
              </p>
              <p className="text-xs text-[#68645C]">
                Allows product evaluations (&ldquo;Is this shirt worth considering?&rdquo;) grounded in actual pricing.
              </p>
            </div>
            <Switch
              checked={shareProductsWithAi}
              disabled={savingPrivacy}
              onCheckedChange={(v) =>
                handleSavePrivacy(sharePhotosWithAi, shareWardrobeWithAi, v, sharePhotosWithTryOn)
              }
            />
          </div>
        </CardContent>
      </Card>

      {/* Data Export & Account Access */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card className="border-[#E5E0D8] bg-white">
          <CardHeader>
            <CardTitle>Data Export</CardTitle>
            <CardDescription>
              Download your profile, aesthetics, saved products, owned wardrobe catalog,
              collections, style analyses, recommendations, and chat history as JSON.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button type="button" variant="dark" onClick={handleExport} disabled={exporting}>
              <Download className="h-4 w-4" />
              {exporting ? 'Preparing Export...' : 'Export Wardrobe Archive (.json)'}
            </Button>
          </CardContent>
        </Card>

        <Card className="border-[#E5E0D8] bg-white">
          <CardHeader>
            <div className="flex items-center gap-2 text-[#55614C]">
              <Lock className="h-4 w-4" />
              <span className="text-xs font-medium uppercase tracking-wider">Private Session</span>
            </div>
            <CardTitle>Account Access</CardTitle>
            <CardDescription>
              Authenticated via private single-owner magic link with Postgres RLS enforcement.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-medium text-[#1C1C1B]">{ownerEmail}</p>
              <Badge variant="olive">Public Signup Disabled</Badge>
            </div>
            <Button type="button" variant="outline" onClick={handleSignOut}>
              <LogOut className="h-4 w-4" />
              Sign Out & Clear Local Cache
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Danger / Data Deletion */}
      <Card className="border-[#C87D72]/50 bg-[#FDF8F7]">
        <CardHeader>
          <CardTitle className="text-[#7D2F27]">Data Deletion</CardTitle>
          <CardDescription>
            Permanently remove specific sections or wipe all personal wardrobe records and private
            Supabase Storage objects.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2.5">
          <Button
            type="button"
            variant="outline"
            disabled={itemCounts.products === 0}
            onClick={() => setDeleteScope('products')}
          >
            Clear Discover ({itemCounts.products})
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={itemCounts.owned === 0}
            onClick={() => setDeleteScope('wardrobe')}
          >
            Clear Owned Wardrobe ({itemCounts.owned})
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={itemCounts.collections === 0}
            onClick={() => setDeleteScope('collections')}
          >
            Clear Collections ({itemCounts.collections})
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setDeleteScope('ai_history')}
          >
            Clear AI History ({itemCounts.analyses + itemCounts.recommendations})
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={itemCounts.tryon_jobs === 0}
            onClick={() => setDeleteScope('tryon_history')}
          >
            Clear Try-On History ({itemCounts.tryon_jobs})
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={itemCounts.shopping_records === 0}
            onClick={() => setDeleteScope('shopping_history')}
          >
            Clear Shopping History ({itemCounts.shopping_records})
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => setDeleteScope('all')}
          >
            <Trash2 className="h-4 w-4" />
            Delete All Personal Data
          </Button>
        </CardContent>
      </Card>

      {deleteScope && (
        <ConfirmDialog
          open={true}
          onOpenChange={(o) => !o && setDeleteScope(null)}
          title={scopeMeta[deleteScope].title}
          description={scopeMeta[deleteScope].desc}
          requirePhrase={scopeMeta[deleteScope].phrase}
          confirmLabel="Confirm Deletion"
          loading={deleting}
          onConfirm={handleConfirmDelete}
        />
      )}
    </div>
  );
}
