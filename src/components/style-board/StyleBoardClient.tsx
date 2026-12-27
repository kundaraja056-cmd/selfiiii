'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Bookmark,
  FolderPlus,
  Heart,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useToast } from '@/components/ToastProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { writeWardrobeCache } from '@/lib/cache/indexedDb';
import type { OwnedClothingRecord, ProductRecord } from '@/lib/types';
import type { CollectionWithItems } from '@/server/db/supabaseRepo';

interface StyleBoardClientProps {
  userId: string;
  initialProducts: ProductRecord[];
  initialOwned: OwnedClothingRecord[];
  initialCollections: CollectionWithItems[];
}

export function StyleBoardClient({
  userId,
  initialProducts,
  initialOwned,
  initialCollections,
}: StyleBoardClientProps) {
  const { notify } = useToast();

  const [products, setProducts] = useState<ProductRecord[]>(initialProducts);
  const [collections, setCollections] = useState<CollectionWithItems[]>(initialCollections);
  const [owned] = useState<OwnedClothingRecord[]>(initialOwned);

  // Create collection dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [newColName, setNewColName] = useState('');
  const [newColDesc, setNewColDesc] = useState('');
  const [creatingCol, setCreatingCol] = useState(false);

  // Add item to specific collection
  const [addTargetCollection, setAddTargetCollection] = useState<CollectionWithItems | null>(null);
  const [pickKind, setPickKind] = useState<'product' | 'owned'>('product');
  const [pickedItemId, setPickedItemId] = useState('');
  const [addingItem, setAddingItem] = useState(false);

  const [deleteColTarget, setDeleteColTarget] = useState<CollectionWithItems | null>(null);
  const [deletingCol, setDeletingCol] = useState(false);

  useEffect(() => {
    void writeWardrobeCache(
      userId,
      'collections_list',
      collections.map(({ items: _items, ...c }) => c),
    );
  }, [collections, userId]);

  const productById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products],
  );
  const ownedById = useMemo(
    () => new Map(owned.map((o) => [o.id, o])),
    [owned],
  );

  const favouriteProducts = useMemo(
    () => products.filter((p) => p.is_favourite),
    [products],
  );
  const inspirationProducts = useMemo(
    () => products.filter((p) => p.is_inspiration),
    [products],
  );

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColName.trim()) {
      notify('Collection name is required.', 'error');
      return;
    }
    setCreatingCol(true);
    try {
      const res = await fetch('/api/collections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newColName.trim(),
          description: newColDesc.trim(),
        }),
      });
      const json = (await res.json()) as { collection?: CollectionWithItems; error?: string };
      if (!res.ok || !json.collection) {
        throw new Error(json.error ?? 'Failed to create collection.');
      }
      setCollections((prev) => [json.collection!, ...prev]);
      setNewColName('');
      setNewColDesc('');
      setCreateOpen(false);
      notify('Collection created.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to create collection.', 'error');
    } finally {
      setCreatingCol(false);
    }
  };

  const confirmDeleteCollection = async () => {
    if (!deleteColTarget) return;
    setDeletingCol(true);
    try {
      const res = await fetch(`/api/collections/${deleteColTarget.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Delete failed.');
      setCollections((prev) => prev.filter((c) => c.id !== deleteColTarget.id));
      setDeleteColTarget(null);
      notify('Collection removed.', 'success');
    } catch {
      notify('Could not delete collection.', 'error');
    } finally {
      setDeletingCol(false);
    }
  };

  const handleAddItem = async () => {
    if (!addTargetCollection || !pickedItemId) return;
    setAddingItem(true);
    try {
      const res = await fetch('/api/collections/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          collection_id: addTargetCollection.id,
          product_id: pickKind === 'product' ? pickedItemId : null,
          owned_clothing_id: pickKind === 'owned' ? pickedItemId : null,
          note: '',
        }),
      });
      const json = (await res.json()) as {
        item?: CollectionWithItems['items'][number];
        error?: string;
      };
      if (!res.ok || !json.item) {
        throw new Error(json.error ?? 'Item could not be added.');
      }
      setCollections((prev) =>
        prev.map((c) =>
          c.id === addTargetCollection.id
            ? { ...c, items: [json.item!, ...c.items] }
            : c,
        ),
      );
      setAddTargetCollection(null);
      setPickedItemId('');
      notify('Item added to collection.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to add item.', 'error');
    } finally {
      setAddingItem(false);
    }
  };

  const handleRemoveFromCollection = async (
    collectionId: string,
    productId: string | null,
    ownedId: string | null,
  ) => {
    try {
      const params = new URLSearchParams({ collection_id: collectionId });
      if (productId) params.set('product_id', productId);
      if (ownedId) params.set('owned_clothing_id', ownedId);

      const res = await fetch(`/api/collections/items?${params.toString()}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Remove failed.');
      setCollections((prev) =>
        prev.map((c) =>
          c.id === collectionId
            ? {
                ...c,
                items: c.items.filter(
                  (i) => i.product_id !== productId || i.owned_clothing_id !== ownedId,
                ),
              }
            : c,
        ),
      );
      notify('Removed item from collection.', 'success');
    } catch {
      notify('Unable to remove item from collection.', 'error');
    }
  };

  const toggleProductFlag = async (
    product: ProductRecord,
    field: 'is_favourite' | 'is_inspiration',
  ) => {
    const nextVal = !product[field];
    setProducts((prev) =>
      prev.map((p) => (p.id === product.id ? { ...p, [field]: nextVal } : p)),
    );
    try {
      const res = await fetch(`/api/products/${product.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [field]: nextVal }),
      });
      if (!res.ok) throw new Error('Update failed.');
    } catch {
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, [field]: !nextVal } : p)),
      );
      notify('Failed to update product flag.', 'error');
    }
  };

  const renderProductBoardGrid = (items: ProductRecord[], emptyTitle: string, emptyHint: string) => {
    if (items.length === 0) {
      return (
        <Card className="border-dashed border-[#D6CEC2] bg-white/70 p-10 text-center">
          <p className="font-editorial text-lg text-[#1C1C1B]">{emptyTitle}</p>
          <p className="mt-1 text-xs text-[#68645C]">{emptyHint}</p>
          <Button asChild size="sm" variant="outline" className="mt-4">
            <Link href="/discover">Explore Discover</Link>
          </Button>
        </Card>
      );
    }

    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((product) => (
          <Card key={product.id} className="overflow-hidden border-[#E5E0D8] bg-white">
            <div className="relative aspect-[4/5] bg-[#EFEAE0]">
              {product.display_image_url ? (
                <img
                  src={product.display_image_url}
                  alt={product.name}
                  className="h-full w-full object-cover"
                />
              ) : null}
              <div className="absolute right-2.5 top-2.5 flex gap-1.5">
                <button
                  type="button"
                  onClick={() => toggleProductFlag(product, 'is_favourite')}
                  className="rounded-full bg-white/90 p-1.5 shadow-sm"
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
                  onClick={() => toggleProductFlag(product, 'is_inspiration')}
                  className="rounded-full bg-white/90 p-1.5 shadow-sm"
                  aria-label="Toggle inspiration"
                >
                  <Sparkles
                    className={`h-4 w-4 ${
                      product.is_inspiration ? 'text-[#8C7E6E]' : 'text-[#68645C]'
                    }`}
                  />
                </button>
              </div>
            </div>
            <CardContent className="p-4">
              <p className="truncate font-medium text-sm text-[#1C1C1B]">{product.name}</p>
              <p className="mt-0.5 truncate text-xs text-[#68645C]">
                {[product.brand || product.platform, product.category, product.colour]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-[#E5E0D8] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#8C7E6E]">
            Curation & Mood
          </p>
          <h1 className="font-editorial mt-1 text-3xl text-[#1C1C1B] sm:text-4xl">
            My Style Board
          </h1>
          <p className="mt-2 max-w-xl text-sm text-[#68645C]">
            Organize saved clothing finds, fashion inspiration, favourite pieces, and curated capsule
            collections.
          </p>
        </div>

        <Button variant="dark" size="sm" onClick={() => setCreateOpen(true)}>
          <FolderPlus className="h-4 w-4" />
          New Collection
        </Button>
      </div>

      <Tabs defaultValue="collections">
        <TabsList className="flex-wrap">
          <TabsTrigger value="collections">Collections ({collections.length})</TabsTrigger>
          <TabsTrigger value="favourites">Favourite Items ({favouriteProducts.length})</TabsTrigger>
          <TabsTrigger value="inspiration">
            Fashion Inspiration ({inspirationProducts.length})
          </TabsTrigger>
          <TabsTrigger value="saved">Saved Products ({products.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="collections" className="mt-6 space-y-6">
          {collections.length > 0 ? (
            <div className="grid gap-6 md:grid-cols-2">
              {collections.map((col) => (
                <Card key={col.id} className="border-[#E5E0D8] bg-white">
                  <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
                    <div>
                      <CardTitle className="text-xl">{col.name}</CardTitle>
                      {col.description && (
                        <CardDescription className="mt-1">{col.description}</CardDescription>
                      )}
                    </div>
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setAddTargetCollection(col);
                          setPickKind('product');
                          setPickedItemId(products[0]?.id ?? '');
                        }}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Item
                      </Button>
                      <button
                        type="button"
                        onClick={() => setDeleteColTarget(col)}
                        className="rounded-xl p-2 text-[#9B3B2E] hover:bg-[#FBECEB]"
                        aria-label={`Delete ${col.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </CardHeader>

                  <CardContent>
                    {col.items.length > 0 ? (
                      <div className="grid grid-cols-3 gap-2.5">
                        {col.items.map((link) => {
                          const prod = link.product_id ? productById.get(link.product_id) : undefined;
                          const own = link.owned_clothing_id
                            ? ownedById.get(link.owned_clothing_id)
                            : undefined;
                          const title = prod?.name ?? own?.name ?? 'Removed piece';
                          const img = prod?.display_image_url ?? own?.display_image_url;

                          return (
                            <div
                              key={link.id}
                              className="group relative overflow-hidden rounded-xl border border-[#E5E0D8] bg-[#FAF8F4]"
                            >
                              <div className="aspect-[3/4] bg-[#EFEAE0]">
                                {img ? (
                                  <img
                                    src={img}
                                    alt={title}
                                    className="h-full w-full object-cover"
                                  />
                                ) : null}
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  handleRemoveFromCollection(
                                    col.id,
                                    link.product_id,
                                    link.owned_clothing_id,
                                  )
                                }
                                className="absolute right-1.5 top-1.5 rounded-full bg-white/90 p-1 text-[#1C1C1B] opacity-90 shadow-sm hover:bg-white"
                                aria-label={`Remove ${title}`}
                              >
                                <X className="h-3 w-3" />
                              </button>
                              <div className="p-2">
                                <p className="truncate text-[11px] font-medium text-[#1C1C1B]">
                                  {title}
                                </p>
                                <Badge variant={own ? 'olive' : 'taupe'} className="mt-1 px-1.5 py-0 text-[9px]">
                                  {own ? 'Owned' : 'Discover'}
                                </Badge>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-[#D6CEC2] py-8 text-center text-xs text-[#78746C]">
                        Empty collection. Click &ldquo;Add Item&rdquo; to combine Discover finds and Owned garments.
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <Card className="border-dashed border-[#D6CEC2] bg-white/70 p-12 text-center">
              <Bookmark className="mx-auto h-7 w-7 text-[#8C7E6E]" strokeWidth={1.5} />
              <p className="mt-3 font-editorial text-xl text-[#1C1C1B]">
                Create your first style collection
              </p>
              <p className="mt-1 text-sm text-[#68645C]">
                Group inspiration, shopping targets, and owned closet staples into capsules like
                &ldquo;Summer Linen&rdquo; or &ldquo;Smart Casual Office&rdquo;.
              </p>
              <Button variant="dark" size="sm" className="mt-5" onClick={() => setCreateOpen(true)}>
                <FolderPlus className="h-4 w-4" />
                New Collection
              </Button>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="favourites" className="mt-6">
          {renderProductBoardGrid(
            favouriteProducts,
            'No favourite items yet',
            'Tap the heart icon on any product in Discover to save favourites here.',
          )}
        </TabsContent>

        <TabsContent value="inspiration" className="mt-6">
          {renderProductBoardGrid(
            inspirationProducts,
            'No inspiration references pinned yet',
            'Tap the sparkle icon on saved items to collect fashion inspiration here.',
          )}
        </TabsContent>

        <TabsContent value="saved" className="mt-6">
          {renderProductBoardGrid(
            products,
            'No saved products yet',
            'Add links, screenshots, or garments via the Discover page.',
          )}
        </TabsContent>
      </Tabs>

      {/* New Collection Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogTitle className="font-editorial text-2xl text-[#1C1C1B]">
            New Style Collection
          </DialogTitle>
          <DialogDescription className="text-xs text-[#68645C]">
            Curate items for a specific season, aesthetic, or upcoming wardrobe build.
          </DialogDescription>
          <form onSubmit={handleCreateCollection} className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="col-name">
                Collection Name <span className="text-[#9B3B2E]">*</span>
              </Label>
              <Input
                id="col-name"
                required
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                placeholder="e.g. Old Money Autumn Capsule"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="col-desc">Notes</Label>
              <Textarea
                id="col-desc"
                rows={3}
                value={newColDesc}
                onChange={(e) => setNewColDesc(e.target.value)}
                placeholder="Earth tones, structured wool knitwear, loafers..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="dark" disabled={creatingCol}>
                {creatingCol ? 'Creating...' : 'Create Collection'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Item to Collection Dialog */}
      <Dialog
        open={addTargetCollection !== null}
        onOpenChange={(o) => !o && setAddTargetCollection(null)}
      >
        <DialogContent className="max-w-md">
          <DialogTitle className="font-editorial text-xl text-[#1C1C1B]">
            Add to {addTargetCollection?.name}
          </DialogTitle>
          <DialogDescription className="text-xs text-[#68645C]">
            Choose from saved Discover products or clothing you already own.
          </DialogDescription>

          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setPickKind('product');
                  setPickedItemId(products[0]?.id ?? '');
                }}
                className={`rounded-xl border py-2 text-xs font-medium ${
                  pickKind === 'product'
                    ? 'border-[#1C1C1B] bg-[#1C1C1B] text-[#F8F6F1]'
                    : 'border-[#E5E0D8] bg-white text-[#68645C]'
                }`}
              >
                Discover Products ({products.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setPickKind('owned');
                  setPickedItemId(owned[0]?.id ?? '');
                }}
                className={`rounded-xl border py-2 text-xs font-medium ${
                  pickKind === 'owned'
                    ? 'border-[#1C1C1B] bg-[#1C1C1B] text-[#F8F6F1]'
                    : 'border-[#E5E0D8] bg-white text-[#68645C]'
                }`}
              >
                Owned Wardrobe ({owned.length})
              </button>
            </div>

            {pickKind === 'product' ? (
              products.length > 0 ? (
                <Select value={pickedItemId} onValueChange={setPickedItemId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select product" />
                  </SelectTrigger>
                  <SelectContent>
                    {products.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name} ({p.category})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <p className="text-xs text-[#78746C]">No saved products in Discover yet.</p>
              )
            ) : owned.length > 0 ? (
              <Select value={pickedItemId} onValueChange={setPickedItemId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select owned garment" />
                </SelectTrigger>
                <SelectContent>
                  {owned.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.name} ({o.category})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <p className="text-xs text-[#78746C]">No owned clothing logged in My Wardrobe yet.</p>
            )}

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setAddTargetCollection(null)}>
                Cancel
              </Button>
              <Button
                variant="dark"
                disabled={!pickedItemId || addingItem}
                onClick={handleAddItem}
              >
                {addingItem ? 'Adding...' : 'Add to Collection'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteColTarget !== null}
        onOpenChange={(o) => !o && setDeleteColTarget(null)}
        title="Delete collection?"
        description={`Delete "${deleteColTarget?.name ?? ''}"? Your saved products and wardrobe clothes will remain intact.`}
        confirmLabel="Delete Collection"
        loading={deletingCol}
        onConfirm={confirmDeleteCollection}
      />
    </div>
  );
}
