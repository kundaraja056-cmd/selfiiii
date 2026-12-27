'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarCheck,
  Edit3,
  ImagePlus,
  Plus,
  Search,
  Shirt,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useToast } from '@/components/ToastProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { sanitizeOwnedForCache, writeWardrobeCache } from '@/lib/cache/indexedDb';
import { LAUNDRY_STATUSES, PRODUCT_CATEGORIES } from '@/lib/constants';
import type {
  ClothingCategory,
  LaundryStatus,
  OwnedClothingRecord,
} from '@/lib/types';
import { uploadPrivateImageFile } from '@/lib/uploadHelper';
import { formatDateIST } from '@/lib/utils';

interface WardrobeClientProps {
  userId: string;
  initialItems: OwnedClothingRecord[];
}

export function WardrobeClient({ userId, initialItems }: WardrobeClientProps) {
  const { notify } = useToast();

  const [items, setItems] = useState<OwnedClothingRecord[]>(initialItems);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [laundryFilter, setLaundryFilter] = useState<string>('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<OwnedClothingRecord | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<ClothingCategory>('Shirts');
  const [colour, setColour] = useState('');
  const [brand, setBrand] = useState('');
  const [size, setSize] = useState('');
  const [laundryStatus, setLaundryStatus] = useState<LaundryStatus>('Clean');
  const [notes, setNotes] = useState('');
  const [imagePath, setImagePath] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<OwnedClothingRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void writeWardrobeCache(userId, 'owned_wardrobe', sanitizeOwnedForCache(items));
  }, [items, userId]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (laundryFilter !== 'All' && item.laundry_status !== laundryFilter) return false;
      if (q) {
        const hay = `${item.name} ${item.brand} ${item.colour}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, categoryFilter, laundryFilter, search]);

  const counts = useMemo(() => {
    return {
      total: items.length,
      Clean: items.filter((i) => i.laundry_status === 'Clean').length,
      Dirty: items.filter((i) => i.laundry_status === 'Dirty').length,
      Washing: items.filter((i) => i.laundry_status === 'Washing').length,
    };
  }, [items]);

  const openCreateModal = () => {
    setEditingItem(null);
    setName('');
    setCategory('Shirts');
    setColour('');
    setBrand('');
    setSize('');
    setLaundryStatus('Clean');
    setNotes('');
    setImagePath(null);
    setPreviewUrl(null);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (item: OwnedClothingRecord) => {
    setEditingItem(item);
    setName(item.name);
    setCategory(item.category);
    setColour(item.colour);
    setBrand(item.brand);
    setSize(item.size);
    setLaundryStatus(item.laundry_status);
    setNotes(item.notes);
    setImagePath(item.image_path);
    setPreviewUrl(item.display_image_url ?? null);
    setFormError(null);
    setModalOpen(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setFormError(null);
    try {
      const uploaded = await uploadPrivateImageFile(file, 'wardrobe');
      setImagePath(uploaded.storage_path);
      setPreviewUrl(uploaded.signed_url ?? URL.createObjectURL(file));
      notify('Clothing photograph uploaded to private storage.', 'success');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!name.trim()) {
      setFormError('Garment name is required.');
      return;
    }
    if (!imagePath) {
      setFormError('Clothing photograph is required for owned wardrobe items.');
      return;
    }

    setSaving(true);
    try {
      if (editingItem) {
        const res = await fetch(`/api/wardrobe/${editingItem.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: name.trim(),
            image_path: imagePath,
            category,
            colour: colour.trim(),
            brand: brand.trim(),
            size: size.trim(),
            laundry_status: laundryStatus,
            notes: notes.trim(),
          }),
        });
        const json = (await res.json()) as { item?: OwnedClothingRecord; error?: string };
        if (!res.ok || !json.item) throw new Error(json.error ?? 'Failed to update item.');
        setItems((prev) => prev.map((i) => (i.id === editingItem.id ? json.item! : i)));
        notify('Wardrobe item updated.', 'success');
      } else {
        const res = await fetch('/api/wardrobe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: name.trim(),
            image_path: imagePath,
            category,
            colour: colour.trim(),
            brand: brand.trim(),
            size: size.trim(),
            laundry_status: laundryStatus,
            notes: notes.trim(),
          }),
        });
        const json = (await res.json()) as { item?: OwnedClothingRecord; error?: string };
        if (!res.ok || !json.item) throw new Error(json.error ?? 'Failed to add garment.');
        setItems((prev) => [json.item!, ...prev]);
        notify('Added to My Wardrobe.', 'success');
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save garment.');
    } finally {
      setSaving(false);
    }
  };

  const handleLaundryChange = async (item: OwnedClothingRecord, nextStatus: LaundryStatus) => {
    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, laundry_status: nextStatus } : i)),
    );
    try {
      const res = await fetch(`/api/wardrobe/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ laundry_status: nextStatus }),
      });
      if (!res.ok) throw new Error('Failed to update laundry status.');
      notify(`${item.name} marked ${nextStatus}.`, 'success');
    } catch {
      setItems((prev) => prev.map((i) => (i.id === item.id ? item : i)));
      notify('Could not update laundry status.', 'error');
    }
  };

  const handleMarkWornToday = async (item: OwnedClothingRecord) => {
    try {
      const res = await fetch(`/api/wardrobe/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mark_worn_today: true }),
      });
      const json = (await res.json()) as { item?: OwnedClothingRecord; error?: string };
      if (!res.ok || !json.item) throw new Error(json.error ?? 'Failed to log wear.');
      setItems((prev) => prev.map((i) => (i.id === item.id ? json.item! : i)));
      notify(`Logged "${item.name}" as worn today.`, 'success');
    } catch {
      notify('Could not record wear date.', 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/wardrobe/${deleteTarget.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed.');
      setItems((prev) => prev.filter((i) => i.id !== deleteTarget.id));
      setDeleteTarget(null);
      notify('Garment removed from My Wardrobe.', 'success');
    } catch {
      notify('Unable to delete garment.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-[#E5E0D8] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#8C7E6E]">
            Owned Closet Only
          </p>
          <h1 className="font-editorial mt-1 text-3xl text-[#1C1C1B] sm:text-4xl">
            My Wardrobe
          </h1>
          <p className="mt-2 max-w-xl text-sm text-[#68645C]">
            Garments you physically own, kept separate from shopping wishlist products in Discover.
            Track laundry status and when each piece was last worn.
          </p>
        </div>

        <Button variant="dark" size="sm" onClick={openCreateModal}>
          <Plus className="h-4 w-4" />
          Add Owned Garment
        </Button>
      </div>

      {/* Real Closet Counters */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(['All', 'Clean', 'Dirty', 'Washing'] as const).map((status) => {
          const val = status === 'All' ? counts.total : counts[status];
          const active = laundryFilter === status;
          return (
            <button
              key={status}
              type="button"
              onClick={() => setLaundryFilter(status)}
              className={`rounded-2xl border p-4 text-left transition ${
                active
                  ? 'border-[#1C1C1B] bg-[#1C1C1B] text-[#F8F6F1]'
                  : 'border-[#E5E0D8] bg-white text-[#1C1C1B] hover:border-[#8C7E6E]'
              }`}
            >
              <p
                className={`text-[11px] uppercase tracking-wider ${
                  active ? 'text-[#D6CEC2]' : 'text-[#78746C]'
                }`}
              >
                {status === 'All' ? 'Total Owned' : status}
              </p>
              <p className="font-editorial mt-1 text-2xl">{val}</p>
            </button>
          );
        })}
      </div>

      {/* Search & Category Pills */}
      <div className="space-y-4">
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#78746C]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search owned garments, brands, colours..."
            className="pl-10"
          />
        </div>

        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {['All', ...PRODUCT_CATEGORIES].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                categoryFilter === cat
                  ? 'border-[#1C1C1B] bg-[#1C1C1B] text-[#F8F6F1]'
                  : 'border-[#E5E0D8] bg-white text-[#68645C] hover:bg-[#EFEAE0]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Wardrobe Grid */}
      {filteredItems.length > 0 ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => (
            <Card key={item.id} className="flex flex-col overflow-hidden border-[#E5E0D8] bg-white">
              <div className="relative aspect-[4/5] bg-[#EFEAE0]">
                {item.display_image_url ? (
                  <img
                    src={item.display_image_url}
                    alt={item.name}
                    className="h-full w-full object-cover"
                  />
                ) : null}
                <div className="absolute left-3 top-3 flex gap-1.5">
                  <Badge variant="default" className="bg-white/95">
                    {item.category}
                  </Badge>
                </div>
                <div className="absolute right-3 top-3">
                  <Badge
                    variant={
                      item.laundry_status === 'Clean'
                        ? 'olive'
                        : item.laundry_status === 'Dirty'
                          ? 'danger'
                          : 'taupe'
                    }
                  >
                    {item.laundry_status}
                  </Badge>
                </div>
              </div>

              <CardContent className="flex flex-1 flex-col justify-between space-y-4 p-4">
                <div className="space-y-1">
                  <h3 className="font-medium text-sm text-[#1C1C1B]">{item.name}</h3>
                  <p className="text-xs text-[#68645C]">
                    {[item.brand, item.colour, item.size && `Size ${item.size}`]
                      .filter(Boolean)
                      .join(' · ') || 'No brand or size noted'}
                  </p>
                  <p className="text-[11px] text-[#78746C]">
                    {item.last_worn
                      ? `Last worn: ${formatDateIST(item.last_worn)} · ${item.wear_count} wear(s)`
                      : 'Not worn recorded yet'}
                  </p>
                </div>

                <div className="space-y-2.5 border-t border-[#ECE7DE] pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex rounded-lg border border-[#E5E0D8] p-0.5">
                      {LAUNDRY_STATUSES.map((status) => (
                        <button
                          key={status}
                          type="button"
                          onClick={() => handleLaundryChange(item, status)}
                          className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                            item.laundry_status === status
                              ? 'bg-[#1C1C1B] text-[#F8F6F1]'
                              : 'text-[#68645C] hover:text-[#1C1C1B]'
                          }`}
                        >
                          {status}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleMarkWornToday(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E5E0D8] bg-[#FAF8F4] px-2.5 py-1.5 text-[11px] font-medium text-[#55614C] hover:bg-[#EFEAE0]"
                    >
                      <CalendarCheck className="h-3.5 w-3.5" />
                      Worn
                    </button>
                  </div>

                  <div className="flex items-center justify-between">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => openEditModal(item)}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      className="rounded-lg p-1.5 text-[#9B3B2E] hover:bg-[#FBECEB]"
                      aria-label={`Delete ${item.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="border-dashed border-[#D6CEC2] bg-white/70 p-12 text-center">
          <Shirt className="mx-auto h-7 w-7 text-[#8C7E6E]" strokeWidth={1.5} />
          <p className="mt-3 font-editorial text-xl text-[#1C1C1B]">
            {items.length === 0 ? 'Your closet inventory is empty' : 'No garments match this filter'}
          </p>
          <p className="mt-1 text-sm text-[#68645C]">
            Photograph clothes you already own to track laundry state and wear history.
          </p>
          <Button variant="dark" size="sm" className="mt-5" onClick={openCreateModal}>
            <Plus className="h-4 w-4" />
            Add Owned Garment
          </Button>
        </Card>
      )}

      {/* Add / Edit Garment Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
          <DialogTitle className="font-editorial text-2xl text-[#1C1C1B]">
            {editingItem ? 'Edit Owned Garment' : 'Add Owned Garment'}
          </DialogTitle>
          <DialogDescription className="text-xs text-[#68645C]">
            Private garments owned in your physical wardrobe.
          </DialogDescription>

          <form onSubmit={handleSave} className="mt-4 space-y-5">
            <div className="grid gap-4 sm:grid-cols-[140px_1fr]">
              <div className="aspect-[3/4] overflow-hidden rounded-xl border border-[#E5E0D8] bg-[#EFEAE0]">
                {previewUrl ? (
                  <img src={previewUrl} alt="Garment preview" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center p-2 text-center text-[11px] text-[#78746C]">
                    Photo Required
                  </div>
                )}
              </div>
              <div className="flex flex-col justify-center space-y-2">
                <Label>
                  Clothing Photograph <span className="text-[#9B3B2E]">*</span>
                </Label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-fit"
                >
                  <ImagePlus className="h-4 w-4" />
                  {uploading ? 'Uploading...' : previewUrl ? 'Replace Photo' : 'Upload Photo'}
                </Button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="own-name">
                  Garment Name <span className="text-[#9B3B2E]">*</span>
                </Label>
                <Input
                  id="own-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Ecru Oxford Button-Down"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="own-cat">Category</Label>
                <Select value={category} onValueChange={(v) => setCategory(v as ClothingCategory)}>
                  <SelectTrigger id="own-cat">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRODUCT_CATEGORIES.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="own-laundry">Laundry Status</Label>
                <Select
                  value={laundryStatus}
                  onValueChange={(v) => setLaundryStatus(v as LaundryStatus)}
                >
                  <SelectTrigger id="own-laundry">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LAUNDRY_STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="own-brand">Brand</Label>
                <Input
                  id="own-brand"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="e.g. UNIQLO"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="own-colour">Colour</Label>
                <Input
                  id="own-colour"
                  value={colour}
                  onChange={(e) => setColour(e.target.value)}
                  placeholder="e.g. Navy"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="own-size">Size</Label>
                <Input
                  id="own-size"
                  value={size}
                  onChange={(e) => setSize(e.target.value)}
                  placeholder="e.g. M / 32"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="own-notes">Notes</Label>
              <Textarea
                id="own-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Care instructions, tailoring fit, or pairing notes..."
              />
            </div>

            {formError && (
              <div
                role="alert"
                className="rounded-xl border border-[#C87D72] bg-[#FBECEB] px-3.5 py-2.5 text-xs text-[#7D2F27]"
              >
                {formError}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="dark" disabled={saving || uploading}>
                {saving ? 'Saving...' : editingItem ? 'Update Garment' : 'Add Garment'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete owned garment?"
        description={`Remove "${deleteTarget?.name ?? ''}" and its private photograph from your closet inventory?`}
        confirmLabel="Delete Garment"
        loading={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
