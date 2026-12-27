'use client';

import React, { useMemo, useState } from 'react';
import { BookOpen, HelpCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  FASHION_TERM_GLOSSARY,
  getColourSwatch,
  type FitSilhouetteVisual,
} from '@/lib/constants';

export function FitSilhouetteSvg({
  variant,
  className = 'h-16 w-14',
}: {
  variant: FitSilhouetteVisual;
  className?: string;
}) {
  // Simple editorial vector silhouette showing chest & leg drape proportionally
  const specs: Record<
    FitSilhouetteVisual,
    { shirtWidth: number; waistInset: number; legWidth: number; lengthY: number }
  > = {
    regular: { shirtWidth: 34, waistInset: 2, legWidth: 12, lengthY: 44 },
    relaxed: { shirtWidth: 38, waistInset: 0, legWidth: 14, lengthY: 45 },
    slim: { shirtWidth: 30, waistInset: 4, legWidth: 9.5, lengthY: 44 },
    tailored: { shirtWidth: 33, waistInset: 4.5, legWidth: 11, lengthY: 43 },
    boxy: { shirtWidth: 39, waistInset: 0, legWidth: 13.5, lengthY: 38 },
    oversized: { shirtWidth: 44, waistInset: -1, legWidth: 16, lengthY: 47 },
  };

  const s = specs[variant];
  const leftShoulder = 32 - s.shirtWidth / 2;
  const rightShoulder = 32 + s.shirtWidth / 2;

  return (
    <svg
      viewBox="0 0 64 78"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Top garment outline */}
      <path
        d={`M25 8 Q32 13 39 8 L${rightShoulder + 5} 14 L${rightShoulder + 7} 26 L${rightShoulder + 1} 27 L${rightShoulder} 19 L${rightShoulder - s.waistInset} ${s.lengthY} L${leftShoulder + s.waistInset} ${s.lengthY} L${leftShoulder} 19 L${leftShoulder - 1} 27 L${leftShoulder - 7} 26 L${leftShoulder - 5} 14 Z`}
        fill="#EFEAE0"
        stroke="#4D4942"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Trousers outline */}
      <path
        d={`M${32 - s.legWidth - 1} ${s.lengthY + 2} L${32 + s.legWidth + 1} ${s.lengthY + 2} L${32 + s.legWidth + 2} 73 L${32 + 3.5} 73 L32 54 L${32 - 3.5} 73 L${32 - s.legWidth - 2} 73 Z`}
        fill="#DCD5C9"
        stroke="#4D4942"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function StyleLookPreviewSvg({
  palette,
  silhouette = 'regular',
}: {
  palette: string[];
  silhouette?: FitSilhouetteVisual;
}) {
  const topHex = getColourSwatch(palette[0] ?? 'Ivory');
  const bottomHex = getColourSwatch(palette[1] ?? 'Navy');
  const shoeHex = getColourSwatch(palette[2] ?? palette[0] ?? 'White');

  return (
    <svg viewBox="0 0 80 76" fill="none" aria-hidden="true" className="h-16 w-16 shrink-0">
      <rect x="2" y="2" width="76" height="72" rx="12" fill="#FAF8F4" stroke="#E5E0D8" />
      {/* Shirt/top swatch */}
      <path
        d={
          silhouette === 'oversized'
            ? 'M29 12 Q40 16 51 12 L62 19 L60 28 L55 28 L55 40 L25 40 L25 28 L20 28 L18 19 Z'
            : 'M31 12 Q40 16 49 12 L59 18 L57 26 L52 26 L52 38 L28 38 L28 26 L23 26 L21 18 Z'
        }
        fill={topHex}
        stroke="#1C1C1B"
        strokeOpacity="0.3"
        strokeWidth="1.2"
      />
      {/* Trousers swatch */}
      <path
        d="M28 40 L52 40 L54 62 L43 62 L40 48 L37 62 L26 62 Z"
        fill={bottomHex}
        stroke="#1C1C1B"
        strokeOpacity="0.3"
        strokeWidth="1.2"
      />
      {/* Footwear accent pills */}
      <rect
        x="25"
        y="64"
        width="12"
        height="4.5"
        rx="2"
        fill={shoeHex}
        stroke="#1C1C1B"
        strokeOpacity="0.35"
        strokeWidth="1"
      />
      <rect
        x="43"
        y="64"
        width="12"
        height="4.5"
        rx="2"
        fill={shoeHex}
        stroke="#1C1C1B"
        strokeOpacity="0.35"
        strokeWidth="1"
      />
    </svg>
  );
}

export function FashionGlossaryDialog({
  triggerLabel = 'What do fashion terms mean?',
  initialFilter = 'All',
  variant = 'outline',
}: {
  triggerLabel?: string;
  initialFilter?: 'All' | 'Style Direction' | 'Garment & Fit Term' | 'Colour Concept';
  variant?: 'outline' | 'secondary' | 'ghost';
}) {
  const [category, setCategory] = useState<string>(initialFilter);

  const visibleEntries = useMemo(() => {
    if (category === 'All') return FASHION_TERM_GLOSSARY;
    return FASHION_TERM_GLOSSARY.filter((e) => e.category === category);
  }, [category]);

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant={variant} size="sm">
          <BookOpen className="h-3.5 w-3.5" />
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
        <DialogTitle className="font-editorial text-2xl text-[#1C1C1B]">
          Fashion Words Explained Simply
        </DialogTitle>
        <DialogDescription className="text-sm text-[#68645C]">
          Zero prior fashion knowledge required. Every term below shows what it looks like in real
          life with a simple outfit example.
        </DialogDescription>

        <div className="mt-2 flex flex-wrap gap-1.5">
          {['All', 'Style Direction', 'Garment & Fit Term', 'Colour Concept'].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                category === cat
                  ? 'border-[#1C1C1B] bg-[#1C1C1B] text-[#F8F6F1]'
                  : 'border-[#E5E0D8] bg-white text-[#4D4942] hover:bg-[#F3EFE8]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {visibleEntries.map((entry) => (
            <div
              key={entry.term}
              className="flex gap-3 rounded-2xl border border-[#E5E0D8] bg-white p-3.5"
            >
              <StyleLookPreviewSvg
                palette={entry.samplePalette}
                silhouette={entry.silhouetteHint}
              />
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h4 className="font-medium text-sm text-[#1C1C1B]">{entry.term}</h4>
                  <Badge variant="taupe" className="text-[10px]">
                    {entry.category}
                  </Badge>
                </div>
                <p className="text-xs leading-relaxed text-[#383836]">{entry.plainMeaning}</p>
                <p className="text-[11px] text-[#68645C]">
                  <strong className="text-[#1C1C1B]">Look cue:</strong> {entry.whatItLooksLike}
                </p>
                <p className="rounded-lg bg-[#FAF8F4] px-2.5 py-1.5 text-[11px] text-[#45513D]">
                  <strong>Example:</strong> {entry.exampleOutfit}
                </p>
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function TermHelpInline({ term }: { term: string }) {
  const entry = FASHION_TERM_GLOSSARY.find(
    (g) => g.term.toLowerCase() === term.toLowerCase(),
  );
  if (!entry) return null;

  return (
    <span
      title={`${entry.plainMeaning} Example: ${entry.exampleOutfit}`}
      className="inline-flex items-center gap-1 text-[11px] text-[#68645C]"
    >
      <HelpCircle className="h-3 w-3 shrink-0 text-[#8C7E6E]" />
      <span>{entry.plainMeaning}</span>
    </span>
  );
}
