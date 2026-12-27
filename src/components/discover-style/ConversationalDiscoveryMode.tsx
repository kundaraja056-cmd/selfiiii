'use client';

import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Send,
  SkipForward,
  Sparkles,
  User,
} from 'lucide-react';
import { useToast } from '@/components/ToastProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { CONVERSATIONAL_DISCOVERY_TOPICS } from '@/lib/constants';
import type { ProfileBundle, StylistMessageRecord } from '@/lib/types';

interface ConversationalDiscoveryModeProps {
  geminiConfigured: boolean;
  geminiModel: string;
  initialSessionId: string | null;
  initialMessages: StylistMessageRecord[];
  initialAnsweredTopics: string[];
  initialSkippedTopics: string[];
  onBundleUpdated: (bundle: ProfileBundle) => void;
  onMessagesAppended?: (addedCount: number) => void;
  onReadyForDirections: () => void;
}

export function ConversationalDiscoveryMode({
  geminiConfigured,
  geminiModel,
  initialSessionId,
  initialMessages,
  initialAnsweredTopics,
  initialSkippedTopics,
  onBundleUpdated,
  onMessagesAppended,
  onReadyForDirections,
}: ConversationalDiscoveryModeProps) {
  const { notify } = useToast();
  const [sessionId, setSessionId] = useState<string | null>(initialSessionId);
  const [messages, setMessages] = useState<StylistMessageRecord[]>(initialMessages);
  const [answeredTopics, setAnsweredTopics] = useState<string[]>(initialAnsweredTopics);
  const [skippedTopics, setSkippedTopics] = useState<string[]>(initialSkippedTopics);

  const [currentTopicId, setCurrentTopicId] = useState<string>(() => {
    const covered = new Set([...initialAnsweredTopics, ...initialSkippedTopics]);
    return (
      CONVERSATIONAL_DISCOVERY_TOPICS.find((t) => !covered.has(t.id))?.id ??
      'daily_lifestyle'
    );
  });
  const [quickReplies, setQuickReplies] = useState<string[]>([]);
  const [plainExplanation, setPlainExplanation] = useState('');
  const [readyForDirections, setReadyForDirections] = useState(false);

  const [replyInput, setReplyInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const runTurn = async (payload: {
    action: 'start' | 'reply' | 'skip';
    message?: string;
    skipTopicId?: string;
  }) => {
    setError(null);
    if (!geminiConfigured) {
      setError('GEMINI_API_KEY is not configured on the server yet.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/profile/discovery-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: payload.action,
          message: payload.message ?? '',
          sessionId: sessionId ?? undefined,
          skipTopicId: payload.skipTopicId,
        }),
      });
      const json = (await res.json()) as {
        sessionId?: string;
        messages?: StylistMessageRecord[];
        turn?: {
          next_topic_id?: string;
          quick_reply_options?: string[];
          plain_explanation_note?: string;
          ready_for_directions?: boolean;
        };
        answeredTopics?: string[];
        skippedTopics?: string[];
        bundle?: ProfileBundle;
        error?: string;
      };

      if (!res.ok || !json.messages) {
        throw new Error(json.error ?? 'Could not run conversational discovery.');
      }

      if (json.sessionId) setSessionId(json.sessionId);
      setMessages((prev) => [...prev, ...json.messages!]);
      onMessagesAppended?.(json.messages.length);
      if (json.answeredTopics) setAnsweredTopics(json.answeredTopics);
      if (json.skippedTopics) setSkippedTopics(json.skippedTopics);
      if (json.turn?.next_topic_id) setCurrentTopicId(json.turn.next_topic_id);
      setQuickReplies(json.turn?.quick_reply_options ?? []);
      setPlainExplanation(json.turn?.plain_explanation_note ?? '');
      if (json.turn?.ready_for_directions) setReadyForDirections(true);
      if (json.bundle) onBundleUpdated(json.bundle);

      setReplyInput('');
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to send discovery reply.';
      setError(msg);
      notify(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const coveredCount = Array.from(new Set([...answeredTopics, ...skippedTopics])).length;

  return (
    <div className="space-y-6">
      {/* Topic Coverage Strip (Avoids repeating already-covered info) */}
      <Card className="border-[#E5E0D8] bg-[#FAF8F4]">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[#55614C]">
              <Sparkles className="h-4 w-4" />
              <span className="text-[11px] font-medium uppercase tracking-[0.2em]">
                One Simple Question At A Time ({coveredCount}/
                {CONVERSATIONAL_DISCOVERY_TOPICS.length} Topics Covered)
              </span>
            </div>
            <Badge variant={geminiConfigured ? 'olive' : 'danger'}>
              {geminiConfigured ? `Gemini (${geminiModel})` : 'GEMINI_API_KEY Unset'}
            </Badge>
          </div>
          <CardDescription className="text-xs text-[#68645C]">
            Your stylist skips anything already stored in your profile and saves learned
            suggestions softly for you to confirm.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-1.5 pt-0">
          {CONVERSATIONAL_DISCOVERY_TOPICS.map((topic) => {
            const isAnswered = answeredTopics.includes(topic.id);
            const isSkipped = skippedTopics.includes(topic.id);
            const isCurrent = currentTopicId === topic.id;
            return (
              <Badge
                key={topic.id}
                variant={
                  isAnswered
                    ? 'olive'
                    : isSkipped
                      ? 'taupe'
                      : isCurrent
                        ? 'default'
                        : 'outline'
                }
                className="gap-1"
              >
                {isAnswered && <CheckCircle2 className="h-3 w-3" />}
                <span>{topic.label}</span>
              </Badge>
            );
          })}
        </CardContent>
      </Card>

      {/* Interactive Conversation Window */}
      <Card className="border-[#E5E0D8] bg-white">
        <CardContent className="space-y-4 p-5 sm:p-6">
          {messages.length === 0 && !loading ? (
            <div className="py-8 text-center">
              <Bot className="mx-auto h-7 w-7 text-[#55614C]" />
              <h3 className="font-editorial mt-2 text-2xl text-[#1C1C1B]">
                Start Your Stylist Chat
              </h3>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#68645C]">
                Think of this as sitting with a friendly personal stylist who asks simple everyday
                questions — no fashion terms required.
              </p>
              <Button
                type="button"
                variant="dark"
                size="lg"
                disabled={loading || !geminiConfigured}
                onClick={() => runTurn({ action: 'start' })}
                className="mt-5"
              >
                <Sparkles className="h-4 w-4" />
                Begin With Question 1
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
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
                    </div>
                    {isUser && (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E5E0D8] bg-white text-[#1C1C1B]">
                        <User className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                );
              })}

              {loading && (
                <div className="flex gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1C1C1B] text-[#F8F6F1]">
                    <Bot className="h-4 w-4" />
                  </div>
                  <div className="w-full max-w-md space-y-2 rounded-2xl border border-[#E5E0D8] bg-[#FAF8F4] p-4">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-4 w-full" />
                  </div>
                </div>
              )}

              <div ref={endRef} />
            </div>
          )}

          {plainExplanation && (
            <div className="rounded-xl border border-[#E4DACD] bg-[#FAF7F0] px-3.5 py-2.5 text-xs text-[#6B502D]">
              <strong>Simple explanation:</strong> {plainExplanation}
            </div>
          )}

          {/* Quick-tap Replies */}
          {quickReplies.length > 0 && !loading && (
            <div className="space-y-1.5 pt-2">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#8C7E6E]">
                Quick everyday replies (or type your own):
              </p>
              <div className="flex flex-wrap gap-2">
                {quickReplies.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    disabled={loading}
                    onClick={() => runTurn({ action: 'reply', message: opt })}
                    className="rounded-full border border-[#E5E0D8] bg-[#FAF8F4] px-3.5 py-1.5 text-xs text-[#1C1C1B] transition hover:border-[#55614C] hover:bg-[#EEF1EB]"
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {readyForDirections && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#55614C]/40 bg-[#EEF1EB]/60 p-4">
              <p className="text-xs text-[#1C1C1B]">
                <strong>Great — we have enough to work with!</strong> Generate your 2–3 custom style
                directions now or keep chatting.
              </p>
              <Button type="button" variant="dark" size="sm" onClick={onReadyForDirections}>
                <Sparkles className="h-3.5 w-3.5" />
                Generate Style Directions
              </Button>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#C87D72] bg-[#FBECEB] px-3 py-2 text-xs text-[#7D2F27]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Reply Input + Skip Button */}
          {messages.length > 0 && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!replyInput.trim()) return;
                void runTurn({ action: 'reply', message: replyInput.trim() });
              }}
              className="flex flex-col gap-2 border-t border-[#ECE7DE] pt-4 sm:flex-row"
            >
              <Input
                value={replyInput}
                onChange={(e) => setReplyInput(e.target.value)}
                disabled={loading || !geminiConfigured}
                placeholder="Reply in your own words (e.g. 'Mostly college, hot weather, I like relaxed tees')..."
              />
              <div className="flex shrink-0 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={loading || !geminiConfigured}
                  onClick={() => runTurn({ action: 'skip', skipTopicId: currentTopicId })}
                >
                  <SkipForward className="h-4 w-4" />
                  Skip Question
                </Button>
                <Button
                  type="submit"
                  variant="dark"
                  disabled={loading || !replyInput.trim() || !geminiConfigured}
                >
                  <Send className="h-4 w-4" />
                  Reply
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
