'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import {
  Camera,
  CheckCircle2,
  Compass,
  MessageCircle,
  RotateCcw,
  Sparkles,
  User,
} from 'lucide-react';
import { AppearanceAnalysisMode } from '@/components/discover-style/AppearanceAnalysisMode';
import { ConversationalDiscoveryMode } from '@/components/discover-style/ConversationalDiscoveryMode';
import { VisualDiscoveryMode } from '@/components/discover-style/VisualDiscoveryMode';
import { FashionGlossaryDialog } from '@/components/profile/BeginnerGlossaryAndExamples';
import { StyleDirectionsPanel } from '@/components/profile/StyleDirectionsPanel';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useToast } from '@/components/ToastProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type {
  AppearanceAnalysisRecord,
  FashionInspirationRecord,
  ProductRecord,
  ProfileBundle,
  ProfilePhotoRecord,
  ProfileRecord,
  StyleDirectionRecord,
  StylePreferenceRecord,
  StylistMessageRecord,
  VisualDiscoveryReaction,
} from '@/lib/types';

interface DiscoverStyleStudioClientProps {
  geminiConfigured: boolean;
  geminiModel: string;
  initialProfile: ProfileRecord | null;
  initialPhotos: ProfilePhotoRecord[];
  initialPreferences: StylePreferenceRecord[];
  initialDirections: StyleDirectionRecord[];
  initialAnalyses: AppearanceAnalysisRecord[];
  initialVisualReactions: VisualDiscoveryReaction[];
  initialInspirations: FashionInspirationRecord[];
  initialProducts: ProductRecord[];
  initialDiscoveryMessages: StylistMessageRecord[];
  initialAnsweredTopics: string[];
  initialSkippedTopics: string[];
}

export function DiscoverStyleStudioClient({
  geminiConfigured,
  geminiModel,
  initialProfile,
  initialPhotos,
  initialPreferences,
  initialDirections,
  initialAnalyses,
  initialVisualReactions,
  initialInspirations,
  initialProducts,
  initialDiscoveryMessages,
  initialAnsweredTopics,
  initialSkippedTopics,
}: DiscoverStyleStudioClientProps) {
  const { notify } = useToast();
  const [activeMode, setActiveMode] = useState<'visual' | 'chat' | 'appearance'>('visual');

  const [profile, setProfile] = useState<ProfileRecord | null>(initialProfile);
  const [photos, setPhotos] = useState<ProfilePhotoRecord[]>(initialPhotos);
  const [preferences, setPreferences] =
    useState<StylePreferenceRecord[]>(initialPreferences);
  const [directions, setDirections] = useState<StyleDirectionRecord[]>(initialDirections);
  const [analyses, setAnalyses] = useState<AppearanceAnalysisRecord[]>(initialAnalyses);
  const [visualReactions, setVisualReactions] =
    useState<VisualDiscoveryReaction[]>(initialVisualReactions);

  const [discoverySessionId] = useState<string | null>(
    initialProfile?.onboarding_answers?.discovery_session_id ??
      initialDiscoveryMessages[0]?.session_id ??
      null,
  );
  const [discoveryMessagesCount, setDiscoveryMessagesCount] = useState(
    initialDiscoveryMessages.length,
  );

  const [generatingDirections, setGeneratingDirections] = useState(false);
  const [requestingAlternatives, setRequestingAlternatives] = useState(false);
  const [welcomeNote, setWelcomeNote] = useState('');
  const [nextStepTip, setNextStepTip] = useState('');
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const directionsAnchorRef = useRef<HTMLDivElement>(null);

  const applyBundle = (bundle: ProfileBundle) => {
    setProfile(bundle.profile);
    setPhotos(bundle.photos);
    setPreferences(bundle.style_preferences);
  };

  const generateDirections = async (requestAlternatives: boolean) => {
    if (!geminiConfigured) {
      notify('Configure GEMINI_API_KEY in .env.local to generate style directions.', 'error');
      return;
    }

    if (requestAlternatives) setRequestingAlternatives(true);
    else setGeneratingDirections(true);

    try {
      const usePhotos =
        profile?.privacy_settings?.share_photos_with_ai === true && photos.length > 0;
      const baseAnswers = profile?.onboarding_answers ?? {
        occasions: profile?.preferred_occasions ?? [],
        fit_feels: profile?.fit_preferences ?? [],
        liked_colours: profile?.preferred_colours ?? [],
        disliked_colours_or_styles: profile?.disliked_styles ?? [],
        impression_goals: [],
        budget_tier: '',
        daily_lifestyle_note: profile?.style_notes ?? '',
        skipped_questions: [],
      };

      const res = await fetch('/api/profile/discover-style', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          onboardingAnswers: {
            ...baseAnswers,
            visual_reactions: visualReactions,
          },
          budgetCurrency: profile?.shopping_budget_currency ?? '₹',
          budgetMaxItem: profile?.shopping_budget_max_item ?? null,
          budgetMonthly: profile?.shopping_budget_monthly ?? null,
          usePhotos,
          photoIds: usePhotos ? photos.slice(0, 2).map((p) => p.id) : [],
          skipToAi:
            visualReactions.length === 0 &&
            discoveryMessagesCount === 0 &&
            baseAnswers.occasions.length === 0,
          requestAlternatives,
          saveAnswersToProfile: true,
        }),
      });
      const json = (await res.json()) as {
        discovery?: { welcome_note: string; next_step_tip: string };
        directions?: StyleDirectionRecord[];
        savedAnalysis?: AppearanceAnalysisRecord | null;
        bundle?: ProfileBundle;
        error?: string;
      };
      if (!res.ok || !json.directions || !json.bundle) {
        throw new Error(json.error ?? 'Could not generate style directions.');
      }

      if (requestAlternatives) {
        setDirections((prev) => [...json.directions!, ...prev]);
      } else {
        setDirections(json.directions);
      }
      if (json.savedAnalysis) {
        setAnalyses((prev) => [json.savedAnalysis!, ...prev]);
      }
      setWelcomeNote(json.discovery?.welcome_note ?? '');
      setNextStepTip(json.discovery?.next_step_tip ?? '');
      applyBundle(json.bundle);

      notify(
        requestAlternatives
          ? `Generated ${json.directions.length} fresh alternative style directions.`
          : `Created ${json.directions.length} personalised style directions from your signals.`,
        'success',
      );
      setTimeout(() => directionsAnchorRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to discover styles.', 'error');
    } finally {
      setGeneratingDirections(false);
      setRequestingAlternatives(false);
    }
  };

  const handleResetLearned = async () => {
    setResetting(true);
    try {
      const res = await fetch('/api/profile/reset-learning', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope: 'discovery_reactions_and_chat' }),
      });
      const json = (await res.json()) as { bundle?: ProfileBundle; error?: string };
      if (!res.ok || !json.bundle) throw new Error(json.error ?? 'Reset failed');
      applyBundle(json.bundle);
      setVisualReactions([]);
      setDirections([]);
      setResetOpen(false);
      notify('Reset visual reactions, discovery chat, and AI style directions cleanly.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to reset discovery progress.', 'error');
    } finally {
      setResetting(false);
    }
  };

  const confirmedCount = preferences.filter((p) => p.notes !== 'ai_suggested').length;
  const aiSuggestedCount = preferences.filter((p) => p.notes === 'ai_suggested').length;

  return (
    <div className="space-y-8">
      {/* Studio Editorial Header */}
      <div className="flex flex-col gap-5 border-b border-[#E5E0D8] pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-[#8C7E6E]">
            Beginner Style Discovery Studio
          </p>
          <h1 className="font-editorial text-3xl text-[#1C1C1B] sm:text-4xl">
            Discover My Style
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-[#68645C]">
            Start from zero fashion knowledge. React to real outfit photographs, chat through one
            simple question at a time, or share an optional photo — and let AI uncover 2–3 style
            directions made for you.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <FashionGlossaryDialog triggerLabel="Explain Fashion Terms" variant="outline" />
          <Button asChild variant="outline" size="sm">
            <Link href="/profile">
              <User className="h-3.5 w-3.5" />
              View Evolved Profile
            </Link>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setResetOpen(true)}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Discovery
          </Button>
        </div>
      </div>

      {/* Connected Discovery Readiness & Synthesis Bar */}
      <Card className="border-[#55614C]/35 bg-gradient-to-br from-[#FAF8F4] to-white">
        <CardContent className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={geminiConfigured ? 'olive' : 'danger'}>
                {geminiConfigured ? `Gemini Ready (${geminiModel})` : 'GEMINI_API_KEY Unset'}
              </Badge>
              <Badge variant="outline">
                Visual Signals: {visualReactions.length}
              </Badge>
              <Badge variant="outline">
                Photo Analyses: {analyses.length}
              </Badge>
              <Badge variant="olive">
                Confirmed Styles: {confirmedCount}
              </Badge>
              {aiSuggestedCount > 0 && (
                <Badge variant="taupe">AI Suggestions Pending: {aiSuggestedCount}</Badge>
              )}
            </div>
            <p className="text-xs text-[#68645C]">
              Explore any of the 3 modes below in any order — then synthesize everything into 2–3
              personal style directions whenever you&apos;re ready.
            </p>
          </div>

          <Button
            type="button"
            variant="dark"
            size="lg"
            disabled={generatingDirections || !geminiConfigured}
            onClick={() => generateDirections(false)}
            className="shrink-0"
          >
            <Sparkles className="h-4 w-4" />
            {generatingDirections
              ? 'Generating Your Style Directions...'
              : 'Generate 2–3 Style Directions'}
          </Button>
        </CardContent>
      </Card>

      {/* Three Interconnected Discovery Modes */}
      <Tabs
        value={activeMode}
        onValueChange={(v) => setActiveMode(v as 'visual' | 'chat' | 'appearance')}
      >
        <TabsList className="grid h-auto w-full grid-cols-1 gap-1.5 bg-[#EFEAE0] p-1.5 sm:grid-cols-3">
          <TabsTrigger value="visual" className="gap-2 py-2.5 text-xs">
            <Compass className="h-3.5 w-3.5" />
            A. Visual Outfit Discovery
          </TabsTrigger>
          <TabsTrigger value="chat" className="gap-2 py-2.5 text-xs">
            <MessageCircle className="h-3.5 w-3.5" />
            B. Conversational Discovery
          </TabsTrigger>
          <TabsTrigger value="appearance" className="gap-2 py-2.5 text-xs">
            <Camera className="h-3.5 w-3.5" />
            C. Appearance Analysis (Photos)
          </TabsTrigger>
        </TabsList>

        <TabsContent value="visual" className="mt-6">
          <VisualDiscoveryMode
            initialReactions={visualReactions}
            userInspirations={initialInspirations}
            userProducts={initialProducts}
            onReactionsUpdated={setVisualReactions}
          />
        </TabsContent>

        <TabsContent value="chat" className="mt-6">
          <ConversationalDiscoveryMode
            geminiConfigured={geminiConfigured}
            geminiModel={geminiModel}
            initialSessionId={discoverySessionId}
            initialMessages={initialDiscoveryMessages}
            initialAnsweredTopics={initialAnsweredTopics}
            initialSkippedTopics={initialSkippedTopics}
            onBundleUpdated={applyBundle}
            onMessagesAppended={(added) => setDiscoveryMessagesCount((c) => c + added)}
            onReadyForDirections={() => generateDirections(false)}
          />
        </TabsContent>

        <TabsContent value="appearance" className="mt-6">
          <AppearanceAnalysisMode
            geminiConfigured={geminiConfigured}
            geminiModel={geminiModel}
            initialProfile={profile}
            photos={photos}
            analyses={analyses}
            onPhotoUploaded={(ph) => setPhotos((prev) => [ph, ...prev])}
            onConsentChanged={(consent) =>
              setProfile((prev) =>
                prev
                  ? {
                      ...prev,
                      privacy_settings: {
                        ...prev.privacy_settings,
                        share_photos_with_ai: consent,
                      },
                    }
                  : prev,
              )
            }
            onAnalysisCreated={(a) => setAnalyses((prev) => [a, ...prev])}
            onAnalysisConfirmed={(a) =>
              setAnalyses((prev) => prev.map((x) => (x.id === a.id ? a : x)))
            }
          />
        </TabsContent>
      </Tabs>

      {/* AI Style Discovery Directions Workspace */}
      <div ref={directionsAnchorRef}>
        <StyleDirectionsPanel
          directions={directions}
          latestAnalysis={analyses[0] ?? null}
          welcomeNote={welcomeNote}
          nextStepTip={nextStepTip}
          geminiConfigured={geminiConfigured}
          requestingAlternatives={requestingAlternatives}
          onRequestAlternatives={() => generateDirections(true)}
          onDirectionUpdated={(updatedDir, updatedBundle, wasCombined) => {
            if (wasCombined) {
              setDirections((prev) => [updatedDir, ...prev]);
            } else {
              setDirections((prev) =>
                prev.map((d) => (d.id === updatedDir.id ? updatedDir : d)),
              );
            }
            applyBundle(updatedBundle);
          }}
          onAnalysisConfirmed={(updatedA) =>
            setAnalyses((prev) => prev.map((a) => (a.id === updatedA.id ? updatedA : a)))
          }
        />
      </div>

      {/* Continuous Next Step Strip */}
      {preferences.some((p) => p.notes !== 'ai_suggested') && (
        <Card className="border-[#55614C]/30 bg-[#EEF1EB]/55">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
            <div className="flex items-center gap-2.5 text-sm text-[#1C1C1B]">
              <CheckCircle2 className="h-5 w-5 text-[#55614C]" />
              <span>
                Your profile has evolved with <strong>{confirmedCount}</strong> confirmed style
                direction(s). Ready for personalized outfits?
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href="/profile">Review My Profile</Link>
              </Button>
              <Button asChild variant="dark" size="sm">
                <Link href="/stylist">Chat With Continuous Stylist</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Reset discovery reactions & chat?"
        description="Clears your visual outfit reactions, conversational discovery progress, and suggested directions so you can start a fresh style discovery without losing confirmed closet or product items."
        confirmLabel="Reset Discovery"
        loading={resetting}
        onConfirm={handleResetLearned}
      />
    </div>
  );
}
