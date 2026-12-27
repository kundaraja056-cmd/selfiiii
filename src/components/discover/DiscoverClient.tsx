'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  BookmarkPlus,
  Edit3,
  ExternalLink,
  Heart,
  ImagePlus,
  Link2,
  Plus,
  Search,
  Sparkles,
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
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { sanitizeProductsForCache, writeWardrobeCache } from '@/lib/cache/indexedDb';
import { CURRENCIES, PRODUCT_CATEGORIES } from '@/lib/constants';
import { formatNumberIN } from '@/lib/utils';
import type {
  ClothingCategory,
  ProductEvaluationRecord,
  ProductRecord,
  ProductSourceType,
} from '@/lib/types';
import { uploadPrivateImageFile } from '@/lib/uploadHelper';
import type { CollectionWithItems } from '@/server/db/supabaseRepo';

interface DiscoverClientProps {
  userId: string;
  geminiConfigured?: boolean;
  initialProducts: ProductRecord[];
  initialCollections: CollectionWithItems[];
  initialEvaluations?: ProductEvaluationRecord[];
}

export function DiscoverClient({
  userId,
  geminiConfigured = false,
  initialProducts,
  initialCollections,
  initialEvaluations = [],
}: DiscoverClientProps) {
  const { notify } = useToast();

  const [products, setProducts] = useState<ProductRecord[]>(initialProducts);
  const [collections, setCollections] = useState<CollectionWithItems[]>(initialCollections);
  const [evaluations, setEvaluations] =
    useState<ProductEvaluationRecord[]>(initialEvaluations);
  const [evaluatingId, setEvaluatingId] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [onlyFavourites, setOnlyFavourites] = useState(false);

  // Add / Edit Product modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductRecord | null>(null);
  const [sourceType, setSourceType] = useState<ProductSourceType>('url');

  const [urlInput, setUrlInput] = useState('');
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [scrapeNotice, setScrapeNotice] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState<ClothingCategory>('Shirts');
  const [colour, setColour] = useState('');
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState('₹');
  const [size, setSize] = useState('');
  const [platform, setPlatform] = useState('Manual');
  const [description, setDescription] = useState('');
  const [imagePath, setImagePath] = useState<string | null>(null);
  const [externalImageUrl, setExternalImageUrl] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isFavourite, setIsFavourite] = useState(false);
  const [isInspiration, setIsInspiration] = useState(false);

  const [uploadingImg, setUploadingImg] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<ProductRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [collectionTarget, setCollectionTarget] = useState<ProductRecord | null>(null);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>('');
  const [addingToCollection, setAddingToCollection] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void writeWardrobeCache(userId, 'products_catalog', sanitizeProductsForCache(products));
  }, [products, userId]);

  const evaluationsByProduct = useMemo(() => {
    const map = new Map<string, ProductEvaluationRecord>();
    for (const ev of evaluations) {
      if (!map.has(ev.product_id)) map.set(ev.product_id, ev);
    }
    return map;
  }, [evaluations]);

  const runProductEvaluation = async (productId: string) => {
    if (!geminiConfigured) return;
    setEvaluatingId(productId);
    try {
      const res = await fetch('/api/shopping/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId }),
      });
      const json = (await res.json()) as {
        evaluation?: ProductEvaluationRecord;
        error?: string;
      };
      if (res.ok && json.evaluation) {
        setEvaluations((prev) => [
          json.evaluation!,
          ...prev.filter((e) => e.product_id !== json.evaluation!.product_id),
        ]);
        notify(`AI Buyer Verdict: ${json.evaluation.verdict}`, 'info');
      }
    } catch {
      // Non-blocking auto-evaluation failure must not break saving products.
    } finally {
      setEvaluatingId(null);
    }
  };

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((item) => {
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (onlyFavourites && !item.is_favourite) return false;
      if (q) {
        const hay = `${item.name} ${item.brand} ${item.platform} ${item.colour}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, categoryFilter, onlyFavourites, search]);

  const resetForm = (mode: ProductSourceType = 'url') => {
    setEditingProduct(null);
    setSourceType(mode);
    setUrlInput('');
    setScrapeNotice(null);
    setName('');
    setBrand('');
    setCategory('Shirts');
    setColour('');
    setPrice('');
    setCurrency('₹');
    setSize('');
    setPlatform(mode === 'url' ? 'Website' : mode === 'screenshot' ? 'Screenshot' : 'Manual');
    setDescription('');
    setImagePath(null);
    setExternalImageUrl('');
    setPreviewUrl(null);
    setIsFavourite(false);
    setIsInspiration(false);
    setFormError(null);
  };

  const openCreateModal = (mode: ProductSourceType) => {
    resetForm(mode);
    setModalOpen(true);
  };

  const openEditModal = (product: ProductRecord) => {
    setEditingProduct(product);
    setSourceType(product.source_type);
    setUrlInput(product.product_url);
    setScrapeNotice(null);
    setName(product.name);
    setBrand(product.brand);
    setCategory(product.category);
    setColour(product.colour);
    setPrice(product.price != null ? String(product.price) : '');
    setCurrency(product.currency || '₹');
    setSize(product.size);
    setPlatform(product.platform);
    setDescription(product.description);
    setImagePath(product.image_path);
    setExternalImageUrl(product.external_image_url);
    setPreviewUrl(product.display_image_url ?? product.external_image_url ?? null);
    setIsFavourite(product.is_favourite);
    setIsInspiration(product.is_inspiration);
    setFormError(null);
    setModalOpen(true);
  };

  const handleScrapeUrl = async () => {
    if (!urlInput.trim()) {
      setScrapeNotice('Enter a shopping product URL first.');
      return;
    }
    setFetchingUrl(true);
    setScrapeNotice(null);
    try {
      const res = await fetch('/api/products/scrape', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urlInput.trim() }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        blocked?: boolean;
        reason?: string;
        platform?: string;
        error?: string;
        product?: {
          name?: string;
          brand?: string;
          category?: ClothingCategory;
          colour?: string;
          price?: number | null;
          currency?: string;
          description?: string;
          platform?: string;
          external_image_url?: string | null;
        } | null;
      };

      if (!res.ok) {
        setScrapeNotice(json.error ?? 'Could not validate URL.');
        return;
      }

      if (json.platform) setPlatform(json.platform);

      if (json.blocked || !json.ok) {
        setScrapeNotice(
          json.reason ??
            'Website restricts automated reading. Keep the link and fill details manually or upload a screenshot.',
        );
        if (json.product?.external_image_url) {
          setExternalImageUrl(json.product.external_image_url);
          if (!previewUrl) setPreviewUrl(json.product.external_image_url);
        }
        return;
      }

      if (json.product) {
        if (json.product.name) setName(json.product.name);
        if (json.product.brand) setBrand(json.product.brand);
        if (json.product.category) setCategory(json.product.category);
        if (json.product.colour) setColour(json.product.colour);
        if (json.product.price != null) setPrice(String(json.product.price));
        if (json.product.currency) setCurrency(json.product.currency);
        if (json.product.description) setDescription(json.product.description);
        if (json.product.external_image_url) {
          setExternalImageUrl(json.product.external_image_url);
          setPreviewUrl(json.product.external_image_url);
        }
        setScrapeNotice('Metadata imported from link. Review before saving.');
      }
    } catch {
      setScrapeNotice(
        'Network issue reaching extraction service. You can still enter product details manually.',
      );
    } finally {
      setFetchingUrl(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    setFormError(null);
    try {
      const uploaded = await uploadPrivateImageFile(file, 'products');
      setImagePath(uploaded.storage_path);
      setPreviewUrl(uploaded.signed_url ?? URL.createObjectURL(file));
      notify('Product image uploaded.', 'success');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploadingImg(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!name.trim()) {
      setFormError('Product name is required.');
      return;
    }

    if (!imagePath && !externalImageUrl.trim()) {
      setFormError('Upload a garment image/screenshot or provide a product image URL.');
      return;
    }

    const numericPrice = price.trim() ? Number(price) : null;
    if (numericPrice !== null && (Number.isNaN(numericPrice) || numericPrice < 0)) {
      setFormError('Price must be a valid positive number.');
      return;
    }

    setSaving(true);
    try {
      if (editingProduct) {
        const res = await fetch(`/api/products/${editingProduct.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: name.trim(),
            image_path: imagePath,
            external_image_url: externalImageUrl.trim(),
            product_url: urlInput.trim(),
            brand: brand.trim(),
            category,
            colour: colour.trim(),
            price: numericPrice,
            currency,
            size: size.trim(),
            description: description.trim(),
            platform: platform.trim() || 'Manual',
            is_favourite: isFavourite,
            is_inspiration: isInspiration,
          }),
        });
        const json = (await res.json()) as { product?: ProductRecord; error?: string };
        if (!res.ok || !json.product) throw new Error(json.error ?? 'Failed to update product.');
        setProducts((prev) =>
          prev.map((p) => (p.id === editingProduct.id ? json.product! : p)),
        );
        notify('Product updated.', 'success');
      } else {
        const res = await fetch('/api/products', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: name.trim(),
            image_path: imagePath,
            external_image_url: externalImageUrl.trim(),
            product_url: urlInput.trim(),
            brand: brand.trim(),
            category,
            colour: colour.trim(),
            price: numericPrice,
            currency,
            size: size.trim(),
            description: description.trim(),
            platform: platform.trim() || 'Manual',
            source_type: sourceType,
            is_favourite: isFavourite,
            is_inspiration: isInspiration,
          }),
        });
        const json = (await res.json()) as { product?: ProductRecord; error?: string };
        if (!res.ok || !json.product) throw new Error(json.error ?? 'Failed to save product.');
        setProducts((prev) => [json.product!, ...prev]);
        notify(
          geminiConfigured
            ? 'Product saved. Running AI Shopping Agent evaluation...'
            : 'Product saved to Discover.',
          'success',
        );
        if (geminiConfigured) {
          void runProductEvaluation(json.product.id);
        }
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save product.');
    } finally {
      setSaving(false);
    }
  };

  const toggleFlag = async (
    product: ProductRecord,
    field: 'is_favourite' | 'is_inspiration',
  ) => {
    const nextValue = !product[field];
    setProducts((prev) =>
      prev.map((p) => (p.id === product.id ? { ...p, [field]: nextValue } : p)),
    );
    try {
      const res = await fetch(`/api/products/${product.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [field]: nextValue }),
      });
      if (!res.ok) throw new Error('Update failed.');
    } catch {
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, [field]: !nextValue } : p)),
      );
      notify('Could not update product status.', 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/products/${deleteTarget.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed.');
      setProducts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      setDeleteTarget(null);
      notify('Product removed from archive.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleAssignCollection = async () => {
    if (!collectionTarget || !selectedCollectionId) return;
    setAddingToCollection(true);
    try {
      const res = await fetch('/api/collections/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          collection_id: selectedCollectionId,
          product_id: collectionTarget.id,
          note: '',
        }),
      });
      const json = (await res.json()) as { item?: CollectionWithItems['items'][number]; error?: string };
      if (!res.ok || !json.item) {
        throw new Error(json.error ?? 'Could not add product to collection.');
      }
      setCollections((prev) =>
        prev.map((c) =>
          c.id === selectedCollectionId
            ? { ...c, items: [json.item!, ...c.items] }
            : c,
        ),
      );
      setCollectionTarget(null);
      notify('Added to style collection.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to assign collection.', 'error');
    } finally {
      setAddingToCollection(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-[#E5E0D8] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#8C7E6E]">
            Wishlist & Exploration
          </p>
          <h1 className="font-editorial mt-1 text-3xl text-[#1C1C1B] sm:text-4xl">
            Discover Clothes
          </h1>
          <p className="mt-2 max-w-xl text-sm text-[#68645C]">
            Save garments you are considering from links, photographs, screenshots, or manual notes.
            Kept strictly separate from clothes you already own.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="dark" size="sm" onClick={() => openCreateModal('url')}>
            <Link2 className="h-4 w-4" />
            Add from URL
          </Button>
          <Button variant="outline" size="sm" onClick={() => openCreateModal('photo')}>
            <ImagePlus className="h-4 w-4" />
            Upload Photo / Screenshot
          </Button>
          <Button variant="outline" size="sm" onClick={() => openCreateModal('manual')}>
            <Plus className="h-4 w-4" />
            Manual Entry
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative max-w-sm flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#78746C]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products, brands, colours..."
              className="pl-10"
            />
          </div>

          <button
            type="button"
            onClick={() => setOnlyFavourites((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition-colors ${
              onlyFavourites
                ? 'border-[#55614C] bg-[#55614C] text-[#F8F6F1]'
                : 'border-[#E5E0D8] bg-white text-[#1C1C1B] hover:bg-[#F3EFE8]'
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${onlyFavourites ? 'fill-current' : ''}`} />
            Favourites Only
          </button>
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

      {/* Product Grid */}
      {filteredProducts.length > 0 ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredProducts.map((product) => (
            <Card key={product.id} className="group flex flex-col overflow-hidden border-[#E5E0D8] bg-white">
              <div className="relative aspect-[4/5] bg-[#EFEAE0]">
                {product.display_image_url ? (
                  <img
                    src={product.display_image_url}
                    alt={product.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-[#78746C]">
                    No product image
                  </div>
                )}

                <div className="absolute left-3 top-3 flex gap-1.5">
                  <Badge variant="default" className="bg-white/95">
                    {product.category}
                  </Badge>
                  {product.platform && (
                    <Badge variant="taupe" className="bg-white/95">
                      {product.platform}
                    </Badge>
                  )}
                </div>

                <div className="absolute right-3 top-3 flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => toggleFlag(product, 'is_favourite')}
                    className="rounded-full bg-white/90 p-2 text-[#1C1C1B] shadow-sm transition hover:bg-white"
                    aria-label="Toggle favourite"
                  >
                    <Heart
                      className={`h-4 w-4 ${
                        product.is_favourite ? 'fill-[#55614C] text-[#55614C]' : 'text-[#68645C]'
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleFlag(product, 'is_inspiration')}
                    className="rounded-full bg-white/90 p-2 text-[#1C1C1B] shadow-sm transition hover:bg-white"
                    aria-label="Toggle fashion inspiration"
                  >
                    <Sparkles
                      className={`h-4 w-4 ${
                        product.is_inspiration ? 'text-[#8C7E6E]' : 'text-[#68645C]'
                      }`}
                    />
                  </button>
                </div>
              </div>

              <CardContent className="flex flex-1 flex-col justify-between space-y-3 p-4">
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="line-clamp-2 font-medium text-sm text-[#1C1C1B]">
                      {product.name}
                    </h3>
                    {product.price != null && (
                      <span className="shrink-0 text-sm font-medium text-[#1C1C1B]">
                        {product.currency}
                        {formatNumberIN(product.price)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#68645C]">
                    {[product.brand, product.colour, product.size && `Size ${product.size}`]
                      .filter(Boolean)
                      .join(' · ') || 'No brand or colour noted'}
                  </p>
                  {product.description && (
                    <p className="line-clamp-2 text-xs leading-relaxed text-[#78746C]">
                      {product.description}
                    </p>
                  )}
                  {(() => {
                    const ev = evaluationsByProduct.get(product.id);
                    if (evaluatingId === product.id) {
                      return (
                        <p className="pt-1 text-[11px] font-medium text-[#55614C]">
                          Evaluating BUY / CONSIDER / SKIP...
                        </p>
                      );
                    }
                    if (!ev) return null;
                    return (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <Badge
                          variant={
                            ev.verdict === 'BUY'
                              ? 'olive'
                              : ev.verdict === 'SKIP'
                                ? 'danger'
                                : 'taupe'
                          }
                        >
                          {ev.verdict}
                        </Badge>
                        <Link
                          href={`/shopping?tab=evaluate&productId=${product.id}`}
                          className="text-[11px] font-medium text-[#55614C] hover:underline"
                        >
                          View Verdict & Outfits
                        </Link>
                      </div>
                    );
                  })()}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#ECE7DE] pt-3">
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openEditModal(product)}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setCollectionTarget(product);
                        setSelectedCollectionId(collections[0]?.id ?? '');
                      }}
                    >
                      <BookmarkPlus className="h-3.5 w-3.5" />
                      Collect
                    </Button>
                    <Button asChild type="button" variant="outline" size="sm">
                      <Link href={`/stylist?productId=${product.id}`}>
                        <Sparkles className="h-3.5 w-3.5" />
                        Ask Stylist
                      </Link>
                    </Button>
                    <Button asChild type="button" variant="outline" size="sm">
                      <Link href={`/try-on?productId=${product.id}`}>Try On</Link>
                    </Button>
                    <Button asChild type="button" variant="outline" size="sm">
                      <Link href={`/shopping?tab=evaluate&productId=${product.id}`}>
                        Verdict
                      </Link>
                    </Button>
                  </div>

                  <div className="flex items-center gap-1">
                    {product.product_url && (
                      <a
                        href={product.product_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg p-1.5 text-[#55614C] hover:bg-[#F3EFE8]"
                        aria-label="Open product store link"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(product)}
                      className="rounded-lg p-1.5 text-[#9B3B2E] hover:bg-[#FBECEB]"
                      aria-label={`Delete ${product.name}`}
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
          <p className="font-editorial text-xl text-[#1C1C1B]">
            {products.length === 0
              ? 'Your discovery archive is empty'
              : 'No saved products match your current filter'}
          </p>
          <p className="mt-1.5 text-sm text-[#68645C]">
            Paste a product URL, upload a screenshot, or enter garment details manually.
          </p>
          <Button variant="dark" size="sm" className="mt-5" onClick={() => openCreateModal('url')}>
            <Plus className="h-4 w-4" />
            Save First Product
          </Button>
        </Card>
      )}

      {/* Add / Edit Product Dialog */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
          <DialogTitle className="font-editorial text-2xl text-[#1C1C1B]">
            {editingProduct ? 'Edit Saved Product' : 'Save Clothing Product'}
          </DialogTitle>
          <DialogDescription className="text-xs text-[#68645C]">
            Automated URL extraction fetches public metadata when permitted. Blocked shopping sites
            always allow manual entry and screenshot upload.
          </DialogDescription>

          <form onSubmit={handleSaveProduct} className="mt-4 space-y-5">
            {!editingProduct && (
              <div className="grid grid-cols-4 gap-2">
                {(['url', 'photo', 'screenshot', 'manual'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setSourceType(mode)}
                    className={`rounded-xl border py-2 text-xs font-medium capitalize transition ${
                      sourceType === mode
                        ? 'border-[#1C1C1B] bg-[#1C1C1B] text-[#F8F6F1]'
                        : 'border-[#E5E0D8] bg-[#FAF8F4] text-[#68645C]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            )}

            {/* URL Extractor Block */}
            <div className="space-y-2 rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] p-3.5">
              <Label htmlFor="prod-url">Product Link (optional)</Label>
              <div className="flex gap-2">
                <Input
                  id="prod-url"
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://store.example.com/product/linen-overshirt"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleScrapeUrl}
                  disabled={fetchingUrl}
                >
                  {fetchingUrl ? 'Checking...' : 'Fetch Details'}
                </Button>
              </div>
              {scrapeNotice && (
                <p className="text-xs leading-relaxed text-[#55614C]">{scrapeNotice}</p>
              )}
            </div>

            {/* Image Upload / Preview */}
            <div className="grid gap-4 sm:grid-cols-[150px_1fr]">
              <div className="aspect-[3/4] overflow-hidden rounded-xl border border-[#E5E0D8] bg-[#EFEAE0]">
                {previewUrl ? (
                  <img src={previewUrl} alt="Product preview" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center p-3 text-center text-[11px] text-[#78746C]">
                    Image Preview
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label>Upload Garment Photo or Screenshot</Label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={uploadingImg}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <ImagePlus className="h-4 w-4" />
                    {uploadingImg ? 'Uploading...' : 'Choose Image File'}
                  </Button>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ext-img-url">Or Direct Image URL</Label>
                  <Input
                    id="ext-img-url"
                    type="url"
                    value={externalImageUrl}
                    onChange={(e) => {
                      setExternalImageUrl(e.target.value);
                      if (!imagePath) setPreviewUrl(e.target.value || null);
                    }}
                    placeholder="https://images.example.com/garment.jpg"
                  />
                </div>
              </div>
            </div>

            {/* Structured Product Details */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="prod-name">
                  Product Name <span className="text-[#9B3B2E]">*</span>
                </Label>
                <Input
                  id="prod-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Heavyweight Linen Chore Shirt"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-category">Category</Label>
                <Select value={category} onValueChange={(v) => setCategory(v as ClothingCategory)}>
                  <SelectTrigger id="prod-category">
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
                <Label htmlFor="prod-brand">Brand</Label>
                <Input
                  id="prod-brand"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="e.g. Massimo Dutti"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-colour">Colour</Label>
                <Input
                  id="prod-colour"
                  value={colour}
                  onChange={(e) => setColour(e.target.value)}
                  placeholder="e.g. Olive / Ecru"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-size">Target Size</Label>
                <Input
                  id="prod-size"
                  value={size}
                  onChange={(e) => setSize(e.target.value)}
                  placeholder="e.g. M / 40"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-price">Price</Label>
                <div className="flex gap-2">
                  <Select value={currency} onValueChange={setCurrency}>
                    <SelectTrigger className="w-24">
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
                  <Input
                    id="prod-price"
                    type="number"
                    min="0"
                    step="any"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="4990"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-platform">Shopping Platform</Label>
                <Input
                  id="prod-platform"
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value)}
                  placeholder="e.g. Zara, Myntra, COS"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prod-desc">Fabric & Styling Notes</Label>
              <Textarea
                id="prod-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="100% European linen, relaxed boxy drape..."
              />
            </div>

            <div className="flex flex-wrap gap-6 rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] px-4 py-3">
              <label className="flex items-center gap-2.5 text-xs font-medium text-[#1C1C1B]">
                <Switch checked={isFavourite} onCheckedChange={setIsFavourite} />
                Mark as Favourite
              </label>
              <label className="flex items-center gap-2.5 text-xs font-medium text-[#1C1C1B]">
                <Switch checked={isInspiration} onCheckedChange={setIsInspiration} />
                Pin as Fashion Inspiration
              </label>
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
              <Button type="submit" variant="dark" disabled={saving || uploadingImg}>
                {saving ? 'Saving...' : editingProduct ? 'Update Product' : 'Save Product'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Assign to Collection Dialog */}
      <Dialog
        open={collectionTarget !== null}
        onOpenChange={(o) => !o && setCollectionTarget(null)}
      >
        <DialogContent className="max-w-md">
          <DialogTitle className="font-editorial text-xl text-[#1C1C1B]">
            Add to Style Collection
          </DialogTitle>
          <DialogDescription className="text-xs text-[#68645C]">
            Save <span className="font-medium text-[#1C1C1B]">{collectionTarget?.name}</span> into
            one of your Style Board collections.
          </DialogDescription>

          {collections.length > 0 ? (
            <div className="mt-4 space-y-4">
              <Select value={selectedCollectionId} onValueChange={setSelectedCollectionId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose collection" />
                </SelectTrigger>
                <SelectContent>
                  {collections.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} ({c.items.length})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setCollectionTarget(null)}>
                  Cancel
                </Button>
                <Button
                  variant="dark"
                  disabled={!selectedCollectionId || addingToCollection}
                  onClick={handleAssignCollection}
                >
                  {addingToCollection ? 'Adding...' : 'Add to Collection'}
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <p className="text-sm text-[#68645C]">
                Create a collection on the Style Board page first, then assign items here or directly
                from the board.
              </p>
              <Button variant="outline" onClick={() => setCollectionTarget(null)}>
                Close
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete saved product?"
        description={`Remove "${deleteTarget?.name ?? ''}" from your discovery archive?`}
        confirmLabel="Delete Product"
        loading={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
