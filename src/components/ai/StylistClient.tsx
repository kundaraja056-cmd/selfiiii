'use client';

import React, { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Bot,
  Eraser,
  Send,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { RecommendationCard } from '@/components/ai/RecommendationCard';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  OCCASION_OPTIONS,
  PRODUCT_CATEGORIES,
  STYLIST_STARTER_PROMPTS,
} from '@/lib/constants';
import type {
  OwnedClothingRecord,
  ProductRecord,
  ProfileRecord,
  StyleRecommendationRecord,
  StylistMessageRecord,
} from '@/lib/types';

interface StylistClientProps {
  geminiConfigured: boolean;
  geminiModel: string;
  initialProfile: ProfileRecord | null;
  initialProducts: ProductRecord[];
  initialOwned: OwnedClothingRecord[];
  initialMessages: StylistMessageRecord[];
  initialRecommendations: StyleRecommendationRecord[];
  missingSignals: string[];
  initialFocusProductId?: string;
  defaultTab?: 'chat' | 'engine';
}

export function StylistClient({
  geminiConfigured,
  geminiModel,
  initialProfile,
  initialProducts,
  initialOwned,
  initialMessages,
  initialRecommendations,
  missingSignals,
  initialFocusProductId = 'none',
  defaultTab = 'chat',
}: StylistClientProps) {
  const { notify } = useToast();

  const [messages, setMessages] = useState<StylistMessageRecord[]>(initialMessages);
  const [recommendations, setRecommendations] =
    useState<StyleRecommendationRecord[]>(initialRecommendations);
  const [sessionId, setSessionId] = useState<string | undefined>(
    initialMessages[0]?.session_id,
  );

  // Chat state
  const [question, setQuestion] = useState('');
  const [focusProductId, setFocusProductId] = useState<string>(initialFocusProductId);
  const [focusOwnedId, setFocusOwnedId] = useState<string>('none');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [clearChatOpen, setClearChatOpen] = useState(false);

  // Recommendation Engine state
  const [occasionFilter, setOccasionFilter] = useState<string>('any');
  const [categoryFilter, setCategoryFilter] = useState<string>('any');
  const [engineNotes, setEngineNotes] = useState('');
  const [generatingRecs, setGeneratingRecs] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [feedbackFilter, setFeedbackFilter] = useState<string>('all');
  const [historyCategoryFilter, setHistoryCategoryFilter] = useState<string>('All');

  const bottomRef = useRef<HTMLDivElement>(null);

  const productsMap = useMemo(
    () => new Map(initialProducts.map((p) => [p.id, p])),
    [initialProducts],
  );
  const ownedMap = useMemo(
    () => new Map(initialOwned.map((o) => [o.id, o])),
    [initialOwned],
  );
  const recsMap = useMemo(
    () => new Map(recommendations.map((r) => [r.id, r])),
    [recommendations],
  );

  const ratedCount = useMemo(
    () => recommendations.filter((r) => r.feedback_status !== 'none').length,
    [recommendations],
  );

  const filteredRecommendations = useMemo(() => {
    return recommendations.filter((r) => {
      if (feedbackFilter !== 'all' && r.feedback_status !== feedbackFilter) return false;
      if (historyCategoryFilter !== 'All' && r.category !== historyCategoryFilter) return false;
      return true;
    });
  }, [recommendations, feedbackFilter, historyCategoryFilter]);

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed) return;
    if (!geminiConfigured) {
      setChatError('GEMINI_API_KEY is missing on the server. Add GEMINI_API_KEY in .env.local.');
      return;
    }

    setChatError(null);
    setSending(true);
    try {
      const res = await fetch('/api/ai/stylist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          sessionId,
          focusProductId:
            !productsShared || focusProductId === 'none' ? null : focusProductId,
          focusOwnedId:
            !wardrobeShared || focusOwnedId === 'none' ? null : focusOwnedId,
        }),
      });
      const json = (await res.json()) as {
        sessionId?: string;
        messages?: StylistMessageRecord[];
        newRecommendations?: StyleRecommendationRecord[];
        error?: string;
      };
      if (!res.ok || !json.messages) {
        throw new Error(json.error ?? 'Stylist request failed.');
      }
      if (json.sessionId) setSessionId(json.sessionId);
      setMessages((prev) => [...prev, ...json.messages!]);
      if (json.newRecommendations?.length) {
        setRecommendations((prev) => [...json.newRecommendations!, ...prev]);
      }
      setQuestion('');
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to get stylist reply.';
      setChatError(msg);
      notify(msg, 'error');
    } finally {
      setSending(false);
    }
  };

  const handleGenerateRecommendations = async (e: React.FormEvent) => {
    e.preventDefault();
    setEngineError(null);
    if (!geminiConfigured) {
      setEngineError('GEMINI_API_KEY is not configured on the server.');
      return;
    }
    setGeneratingRecs(true);
    try {
      const res = await fetch('/api/ai/recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          occasion: occasionFilter === 'any' ? '' : occasionFilter,
          category: categoryFilter === 'any' ? '' : categoryFilter,
          focusNotes: engineNotes.trim(),
          count: 4,
        }),
      });
      const json = (await res.json()) as {
        recommendations?: StyleRecommendationRecord[];
        error?: string;
      };
      if (!res.ok || !json.recommendations) {
        throw new Error(json.error ?? 'Could not generate recommendations.');
      }
      setRecommendations((prev) => [...json.recommendations!, ...prev]);
      setFeedbackFilter('all');
      notify(`Generated ${json.recommendations.length} contextual recommendations.`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Recommendation engine failed.';
      setEngineError(msg);
      notify(msg, 'error');
    } finally {
      setGeneratingRecs(false);
    }
  };

  const handleClearChat = async () => {
    try {
      const res = await fetch('/api/ai/stylist', { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed.');
      setMessages([]);
      setSessionId(undefined);
      setClearChatOpen(false);
      notify('Conversation cleared.', 'success');
    } catch {
      notify('Could not clear stylist conversation.', 'error');
    }
  };

  const updateRecommendationItem = (updated: StyleRecommendationRecord) => {
    setRecommendations((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
  };

  const removeRecommendationItem = (id: string) => {
    setRecommendations((prev) => prev.filter((r) => r.id !== id));
  };

  const wardrobeShared = initialProfile?.privacy_settings?.share_wardrobe_with_ai === true;
  const productsShared = initialProfile?.privacy_settings?.share_products_with_ai !== false;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-[#E5E0D8] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#8C7E6E]">
            Conversational Fashion Consultant
          </p>
          <h1 className="font-editorial mt-1 text-3xl text-[#1C1C1B] sm:text-4xl">
            AI Personal Stylist
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#68645C]">
            Grounded styling conversations and contextual recommendations powered by Gemini, your
            structured profile, saved products, and rated feedback history.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/discover-style">Discover My Style Studio</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/profile">My Fashion Profile</Link>
          </Button>
        </div>
      </div>

      {/* Transparency & Privacy Status Strip */}
      <Card className="border-[#E5E0D8] bg-[#FAF8F4]">
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={geminiConfigured ? 'olive' : 'danger'}>
                {geminiConfigured ? `Gemini Ready (${geminiModel})` : 'GEMINI_API_KEY Unset'}
              </Badge>
              <Badge variant="outline">Photos Never Sent in Chat</Badge>
              <Badge variant={wardrobeShared ? 'olive' : 'taupe'}>
                Owned Wardrobe: {wardrobeShared ? `${initialOwned.length} shared` : 'Hidden'}
              </Badge>
              <Badge variant={productsShared ? 'olive' : 'taupe'}>
                Saved Discover: {productsShared ? `${initialProducts.length} shared` : 'Hidden'}
              </Badge>
              <Badge variant="outline">{ratedCount} Feedback Signal(s)</Badge>
            </div>
            <Link href="/settings" className="text-xs font-medium text-[#55614C] hover:underline">
              Privacy Settings
            </Link>
          </div>

          {missingSignals.length > 0 && (
            <p className="flex items-start gap-2 text-xs text-[#68645C]">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8C7E6E]" />
              <span>
                <strong>Context note:</strong> Missing or private ({missingSignals.join(', ')}).
                Recommendations will openly note limitations rather than fabricating missing fields.
              </span>
            </p>
          )}
        </CardContent>
      </Card>

      <Tabs defaultValue={defaultTab}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="chat">Stylist Chat ({messages.length})</TabsTrigger>
          <TabsTrigger value="engine">
            Recommendations & Feedback ({recommendations.length})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: CONVERSATIONAL STYLIST CHAT */}
        <TabsContent value="chat" className="mt-6 space-y-6">
          {/* Starter Prompts & Product Focus */}
          <Card className="border-[#E5E0D8] bg-white p-4 sm:p-5">
            <div className="space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="max-w-md flex-1 space-y-1.5">
                  <Label htmlFor="focus-product">Evaluate a Saved Product (optional)</Label>
                  <Select
                    value={productsShared ? focusProductId : 'none'}
                    onValueChange={setFocusProductId}
                    disabled={!productsShared}
                  >
                    <SelectTrigger id="focus-product">
                      <SelectValue
                        placeholder={
                          productsShared
                            ? 'General styling conversation'
                            : 'Product sharing disabled in Privacy Settings'
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">General styling conversation</SelectItem>
                      {initialProducts.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name} ({p.brand || p.platform})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex-1 space-y-1.5">
                  <Label htmlFor="focus-owned">Style a Piece You Own (optional)</Label>
                  <Select
                    value={wardrobeShared ? focusOwnedId : 'none'}
                    onValueChange={setFocusOwnedId}
                    disabled={!wardrobeShared}
                  >
                    <SelectTrigger id="focus-owned">
                      <SelectValue
                        placeholder={
                          wardrobeShared
                            ? 'General styling conversation'
                            : 'Enable wardrobe sharing in Settings to pick a closet item'
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No specific closet item</SelectItem>
                      {initialOwned.map((o) => (
                        <SelectItem key={o.id} value={o.id}>
                          {o.name} ({o.category} · {o.colour || 'Neutral'})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {productsShared && focusProductId !== 'none' && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={sending || !geminiConfigured}
                    onClick={() =>
                      sendPrompt('Is this product worth considering for my wardrobe and budget?')
                    }
                  >
                    Ask: Worth Considering?
                  </Button>
                )}
                {wardrobeShared && focusOwnedId !== 'none' && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={sending || !geminiConfigured}
                    onClick={() =>
                      sendPrompt('Can I style this piece differently for casual or smart-casual outings?')
                    }
                  >
                    Ask: Style This Differently
                  </Button>
                )}
              </div>

              <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                {STYLIST_STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={sending}
                    onClick={() => sendPrompt(prompt)}
                    className="shrink-0 rounded-full border border-[#E5E0D8] bg-[#FAF8F4] px-3 py-1.5 text-xs text-[#1C1C1B] transition hover:border-[#55614C] hover:bg-[#EFEAE0]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          </Card>

          {/* Chat Thread */}
          <Card className="border-[#E5E0D8] bg-white">
            <CardHeader className="flex flex-row items-center justify-between border-b border-[#ECE7DE] py-3.5">
              <div className="flex items-center gap-2 text-xs font-medium text-[#68645C]">
                <Bot className="h-4 w-4 text-[#55614C]" />
                <span>Private Styling Session</span>
              </div>
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setClearChatOpen(true)}
                  className="inline-flex items-center gap-1 text-xs text-[#78746C] hover:text-[#9B3B2E]"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  Clear Thread
                </button>
              )}
            </CardHeader>

            <CardContent className="space-y-5 p-4 sm:p-6">
              {messages.length === 0 && !sending && (
                <div className="py-8 text-center">
                  <Sparkles className="mx-auto h-6 w-6 text-[#8C7E6E]" />
                  <p className="mt-2 font-editorial text-xl text-[#1C1C1B]">
                    Ask anything about your wardrobe or next piece
                  </p>
                  <p className="mt-1 text-xs text-[#68645C]">
                    Pick a starter prompt above or ask a specific question below.
                  </p>
                </div>
              )}

              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                const linkedRecs = msg.recommendation_ids
                  .map((id) => recsMap.get(id))
                  .filter((r): r is StyleRecommendationRecord => Boolean(r));
                const linkedProducts = msg.referenced_product_ids
                  .map((id) => productsMap.get(id))
                  .filter((p): p is ProductRecord => Boolean(p));

                return (
                  <div key={msg.id} className="space-y-3">
                    <div
                      className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                    >
                      {!isUser && (
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1C1C1B] text-[#F8F6F1]">
                          <Bot className="h-4 w-4" />
                        </div>
                      )}
                      <div
                        className={`max-w-2xl rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                          isUser
                            ? 'bg-[#1C1C1B] text-[#F8F6F1]'
                            : 'border border-[#E5E0D8] bg-[#FAF8F4] text-[#1C1C1B]'
                        }`}
                      >
                        <p className="whitespace-pre-line">{msg.content}</p>
                        {!isUser && linkedProducts.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-2 border-t border-[#E5E0D8] pt-2.5">
                            {linkedProducts.map((p) => (
                              <div
                                key={p.id}
                                className="flex items-center gap-2 rounded-lg border border-[#E5E0D8] bg-white p-1.5 pr-2.5 text-xs"
                              >
                                {p.display_image_url && (
                                  <img
                                    src={p.display_image_url}
                                    alt={p.name}
                                    className="h-8 w-6 rounded object-cover"
                                  />
                                )}
                                <span className="font-medium">{p.name}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                      {isUser && (
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E5E0D8] bg-white text-[#1C1C1B]">
                          <User className="h-4 w-4" />
                        </div>
                      )}
                    </div>

                    {linkedRecs.length > 0 && (
                      <div className="grid gap-3 pl-0 sm:pl-11">
                        {linkedRecs.map((rec) => (
                          <RecommendationCard
                            key={rec.id}
                            recommendation={rec}
                            productsMap={productsMap}
                            ownedMap={ownedMap}
                            onUpdated={updateRecommendationItem}
                            onDeleted={removeRecommendationItem}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {sending && (
                <div className="flex gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1C1C1B] text-[#F8F6F1]">
                    <Bot className="h-4 w-4" />
                  </div>
                  <div className="w-full max-w-lg space-y-2 rounded-2xl border border-[#E5E0D8] bg-[#FAF8F4] p-4">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-3/4" />
                  </div>
                </div>
              )}

              <div ref={bottomRef} />
            </CardContent>

            <div className="border-t border-[#ECE7DE] p-4">
              {chatError && (
                <div
                  role="alert"
                  className="mb-3 flex items-start gap-2 rounded-xl border border-[#C87D72] bg-[#FBECEB] px-3 py-2 text-xs text-[#7D2F27]"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{chatError}</span>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendPrompt(question);
                }}
                className="flex gap-2"
              >
                <Input
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder={
                    geminiConfigured
                      ? 'Ask about college outfits, colours, shirts, jeans, or shoes...'
                      : 'Configure server GEMINI_API_KEY to enable stylist chat'
                  }
                  disabled={sending}
                />
                <Button
                  type="submit"
                  variant="dark"
                  disabled={sending || !question.trim() || !geminiConfigured}
                >
                  <Send className="h-4 w-4" />
                  Ask
                </Button>
              </form>
            </div>
          </Card>
        </TabsContent>

        {/* TAB 2: DEDICATED RECOMMENDATION ENGINE & FEEDBACK */}
        <TabsContent value="engine" className="mt-6 space-y-6">
          <Card className="border-[#E5E0D8] bg-white">
            <CardHeader>
              <CardTitle>Generate Tailored Style Recommendations</CardTitle>
              <CardDescription>
                Uses your saved aesthetics, fit preferences, budget, saved products, owned
                wardrobe (if shared), and liked/disliked/rejected history as context.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleGenerateRecommendations} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="rec-occasion">Occasion Focus</Label>
                    <Select value={occasionFilter} onValueChange={setOccasionFilter}>
                      <SelectTrigger id="rec-occasion">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="any">Any Preferred Occasion</SelectItem>
                        {OCCASION_OPTIONS.map((o) => (
                          <SelectItem key={o} value={o}>
                            {o}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="rec-category">Category Focus</Label>
                    <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                      <SelectTrigger id="rec-category">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="any">All Categories & Outfits</SelectItem>
                        {PRODUCT_CATEGORIES.map((c) => (
                          <SelectItem key={c} value={c}>
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="rec-notes">Specific Request (optional)</Label>
                    <Input
                      id="rec-notes"
                      value={engineNotes}
                      onChange={(e) => setEngineNotes(e.target.value)}
                      placeholder="e.g. Under budget linen shirts for humid days"
                    />
                  </div>
                </div>

                {engineError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-[#C87D72] bg-[#FBECEB] px-3 py-2 text-xs text-[#7D2F27]"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{engineError}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[11px] text-[#68645C]">
                    Feedback is stored as contextual preference history for future prompts (the model
                    does not train itself).
                  </p>
                  <div className="flex gap-2">
                    <Button asChild type="button" variant="outline" size="sm">
                      <Link href="/style-analysis?tab=style-profile">Update Preferences</Link>
                    </Button>
                    <Button
                      type="submit"
                      variant="dark"
                      disabled={generatingRecs || !geminiConfigured}
                    >
                      <Sparkles className="h-4 w-4" />
                      {generatingRecs ? 'Generating...' : 'Generate Recommendations'}
                    </Button>
                  </div>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Filter by feedback status & category */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
              {(['all', 'saved', 'liked', 'disliked', 'rejected', 'none'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setFeedbackFilter(status)}
                  className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium capitalize transition ${
                    feedbackFilter === status
                      ? 'border-[#1C1C1B] bg-[#1C1C1B] text-[#F8F6F1]'
                      : 'border-[#E5E0D8] bg-white text-[#68645C]'
                  }`}
                >
                  {status === 'none' ? 'Unrated' : status}
                </button>
              ))}
            </div>

            <div className="w-44 shrink-0">
              <Select value={historyCategoryFilter} onValueChange={setHistoryCategoryFilter}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="All Categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All Categories</SelectItem>
                  {PRODUCT_CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {generatingRecs && (
            <div className="grid gap-4 md:grid-cols-2">
              <Skeleton className="h-64 w-full rounded-2xl" />
              <Skeleton className="h-64 w-full rounded-2xl" />
            </div>
          )}

          {filteredRecommendations.length > 0 ? (
            <div className="grid gap-5 md:grid-cols-2">
              {filteredRecommendations.map((rec) => (
                <RecommendationCard
                  key={rec.id}
                  recommendation={rec}
                  productsMap={productsMap}
                  ownedMap={ownedMap}
                  onUpdated={updateRecommendationItem}
                  onDeleted={removeRecommendationItem}
                />
              ))}
            </div>
          ) : (
            <Card className="border-dashed border-[#D6CEC2] bg-white/70 p-10 text-center">
              <p className="font-editorial text-xl text-[#1C1C1B]">
                No recommendations match this view yet
              </p>
              <p className="mt-1 text-xs text-[#68645C]">
                Generate tailored recommendations above or ask a question in Stylist Chat.
              </p>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={clearChatOpen}
        onOpenChange={setClearChatOpen}
        title="Clear stylist chat history?"
        description="Removes past messages in this conversation. Your saved style recommendations and liked/rejected feedback remain preserved."
        confirmLabel="Clear Chat"
        onConfirm={handleClearChat}
      />
    </div>
  );
}
