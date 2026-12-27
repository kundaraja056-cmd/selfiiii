import type {
  ClothingCategory,
  LaundryStatus,
  ProfilePhotoType,
  ProfileRecord,
  RecommendationFeedbackStatus,
} from './types';

export const PRODUCT_CATEGORIES: readonly ClothingCategory[] = [
  'T-shirts',
  'Shirts',
  'Jeans',
  'Trousers',
  'Shoes',
  'Jackets',
  'Hoodies',
  'Accessories',
  'Other',
] as const;

export const LAUNDRY_STATUSES: readonly LaundryStatus[] = [
  'Clean',
  'Dirty',
  'Washing',
] as const;

export const FASHION_AESTHETICS: readonly string[] = [
  'Old Money',
  'Smart Casual',
  'Minimalist',
  'Streetwear',
  'Casual',
  'Formal',
  'Athleisure',
  'Korean-inspired menswear',
  'Business Casual',
] as const;

export const FIT_PREFERENCE_OPTIONS: readonly string[] = [
  'Tailored / Structured',
  'Slim / Tapered',
  'Regular / Classic',
  'Relaxed / Straight',
  'Boxy / Cropped',
  'Oversized / Fluid Drape',
] as const;

export const OCCASION_OPTIONS: readonly string[] = [
  'College / Daily Campus',
  'Smart Casual',
  'Business Casual',
  'Office / Presentations',
  'Date / Evening Out',
  'Weekend Relaxed',
  'Formal / Ceremonial',
  'Travel / Layered Transit',
] as const;

export const FEEDBACK_STATUSES: readonly RecommendationFeedbackStatus[] = [
  'none',
  'liked',
  'disliked',
  'saved',
  'rejected',
] as const;

export const STYLIST_STARTER_PROMPTS: readonly string[] = [
  'What should I wear today?',
  'What should I wear to college?',
  'Which colours should I experiment with?',
  'How can I improve this outfit?',
  'Suggest outfits within my budget.',
  'Can I style this shirt differently?',
  'What should I buy next?',
] as const;

export const PROFILE_PHOTO_TYPES: Array<{
  value: ProfilePhotoType;
  label: string;
  hint: string;
}> = [
  { value: 'profile', label: 'Profile Photo', hint: 'Primary portrait headshot' },
  { value: 'full_body', label: 'Full-Body Photo', hint: 'Head-to-toe proportion view' },
  { value: 'front', label: 'Front View', hint: 'Neutral front posture' },
  { value: 'side', label: 'Side View', hint: 'Profile drape reference' },
  { value: 'other', label: 'Additional Photo', hint: 'Extra styling reference' },
];

export const SKIN_TONE_OPTIONS: readonly string[] = [
  'Fair — Cool Undertone',
  'Fair — Warm Undertone',
  'Light / Olive — Neutral Undertone',
  'Medium — Warm Undertone',
  'Medium — Neutral Undertone',
  'Tan / Golden — Warm Undertone',
  'Deep — Warm Undertone',
  'Deep — Cool / Neutral Undertone',
  'Prefer not to specify',
];

export const CURRENCIES: readonly string[] = ['₹', '$', '€', '£'];

export const MENSWEAR_COLOURS: Array<{ name: string; hex: string }> = [
  { name: 'Ivory', hex: '#F4F1EA' },
  { name: 'White', hex: '#FAF9F6' },
  { name: 'Charcoal', hex: '#383836' },
  { name: 'Black', hex: '#1C1C1B' },
  { name: 'Olive', hex: '#55614C' },
  { name: 'Sage', hex: '#8A9882' },
  { name: 'Taupe', hex: '#8C7E6E' },
  { name: 'Espresso', hex: '#4E3B31' },
  { name: 'Camel', hex: '#B8946D' },
  { name: 'Sand', hex: '#D8CDBB' },
  { name: 'Navy', hex: '#1E2C44' },
  { name: 'Slate Blue', hex: '#5E768D' },
  { name: 'Burgundy', hex: '#5E2730' },
  { name: 'Grey', hex: '#8E8B84' },
];

export function getColourSwatch(name?: string | null): string {
  if (!name) return '#D6D2C9';
  const norm = name.trim().toLowerCase();
  const match = MENSWEAR_COLOURS.find((c) => c.name.toLowerCase() === norm);
  if (match) return match.hex;
  if (norm.includes('olive') || norm.includes('sage')) return '#55614C';
  if (norm.includes('navy')) return '#1E2C44';
  if (norm.includes('black')) return '#1C1C1B';
  if (norm.includes('white') || norm.includes('ivory') || norm.includes('ecru')) return '#F4F1EA';
  if (norm.includes('brown') || norm.includes('espresso')) return '#4E3B31';
  if (norm.includes('taupe') || norm.includes('beige') || norm.includes('sand')) return '#C8BCAB';
  if (norm.includes('burgundy') || norm.includes('wine')) return '#5E2730';
  if (norm.includes('blue') || norm.includes('denim')) return '#4C6B8A';
  if (norm.includes('grey') || norm.includes('gray') || norm.includes('charcoal')) return '#8E8B84';
  return '#B8B2A6';
}

// =============================================================================
// BEGINNER-FRIENDLY STYLE DISCOVERY & JARGON TRANSLATOR
// =============================================================================

export interface BeginnerOccasionChoice {
  id: string;
  label: string;
  mappedOccasion: string;
  hint: string;
}

export const BEGINNER_OCCASION_CHOICES: readonly BeginnerOccasionChoice[] = [
  {
    id: 'college',
    label: 'College, classes & everyday walking',
    mappedOccasion: 'College / Daily Campus',
    hint: 'Comfortable clothes you can wear all day without overthinking.',
  },
  {
    id: 'hangouts',
    label: 'Casual hangouts, coffee & errands',
    mappedOccasion: 'Weekend Relaxed',
    hint: 'Easygoing tees, overshirts, jeans, and clean sneakers.',
  },
  {
    id: 'smart_daily',
    label: 'Looking neat without wearing a suit',
    mappedOccasion: 'Smart Casual',
    hint: 'Put-together everyday outfits that still feel relaxed.',
  },
  {
    id: 'dates_parties',
    label: 'Dinner dates, parties & evenings out',
    mappedOccasion: 'Date / Evening Out',
    hint: 'Sharper colours and layers for nights out with friends or someone special.',
  },
  {
    id: 'work_presentations',
    label: 'Internships, office & presentations',
    mappedOccasion: 'Business Casual',
    hint: 'Polished collared shirts and clean trousers with minimal effort.',
  },
  {
    id: 'formal_events',
    label: 'Weddings, ceremonies & formal events',
    mappedOccasion: 'Formal / Ceremonial',
    hint: 'Crisp tailoring, dress shoes, and structured outerwear.',
  },
  {
    id: 'travel',
    label: 'Travel & long commutes',
    mappedOccasion: 'Travel / Layered Transit',
    hint: 'Wrinkle-forgiving layers that feel cozy while moving.',
  },
];

export type FitSilhouetteVisual =
  | 'regular'
  | 'relaxed'
  | 'slim'
  | 'tailored'
  | 'boxy'
  | 'oversized';

export interface BeginnerFitChoice {
  id: FitSilhouetteVisual;
  everydayTitle: string;
  mappedFit: string;
  feelDescription: string;
  visualCue: string;
  bestFor: string;
}

export const BEGINNER_FIT_CHOICES: readonly BeginnerFitChoice[] = [
  {
    id: 'regular',
    everydayTitle: 'Natural & easy (not tight, not baggy)',
    mappedFit: 'Regular / Classic',
    feelDescription: 'Follows your shoulders and legs gently with comfortable breathing room.',
    visualCue: 'Straight down the sides — timeless and hardest to get wrong.',
    bestFor: 'Safest starting fit for almost any beginner.',
  },
  {
    id: 'relaxed',
    everydayTitle: 'Roomy & breathable',
    mappedFit: 'Relaxed / Straight',
    feelDescription: 'Extra fabric around the thighs and chest so nothing pinches when sitting.',
    visualCue: 'Straight leg opening and easy sleeve room.',
    bestFor: 'Hot weather, long days on campus, and laid-back style.',
  },
  {
    id: 'slim',
    everydayTitle: 'Closer & neatly tapered',
    mappedFit: 'Slim / Tapered',
    feelDescription: 'Hugs a bit closer and narrows gently toward the wrists and ankles.',
    visualCue: 'Clean narrow outline without skin-tight stretch.',
    bestFor: 'If you dislike baggy fabric around your ankles.',
  },
  {
    id: 'tailored',
    everydayTitle: 'Crisp & structured',
    mappedFit: 'Tailored / Structured',
    feelDescription: 'Cleaner shoulder seam and structured fabric that holds a neat line.',
    visualCue: 'Sharp collar, clean front crease, intentional shape.',
    bestFor: 'Dates, dinners, work rooms, and smart-casual looks.',
  },
  {
    id: 'boxy',
    everydayTitle: 'Shorter & slightly wider up top',
    mappedFit: 'Boxy / Cropped',
    feelDescription: 'Relaxed across the chest and shoulders, ending cleanly near the waist.',
    visualCue: 'Wider torso with no excess fabric bunching below your belt.',
    bestFor: 'Modern casual layering over tees.',
  },
  {
    id: 'oversized',
    everydayTitle: 'Loose, draped & cozy',
    mappedFit: 'Oversized / Fluid Drape',
    feelDescription: 'Dropped shoulder seam and generous room throughout for a soft, casual drape.',
    visualCue: 'Flowy silhouette with deliberate volume.',
    bestFor: 'Streetwear and relaxed weekend outfits.',
  },
];

export interface BeginnerImpressionChoice {
  id: string;
  label: string;
  plainDescription: string;
  examplePieces: string;
  suggestedAesthetics: string[];
}

export const BEGINNER_IMPRESSION_CHOICES: readonly BeginnerImpressionChoice[] = [
  {
    id: 'calm_clean',
    label: 'Calm, clean & effortless',
    plainDescription: 'Simple solid colours and clean shapes — looks put together without looking like you tried too hard.',
    examplePieces: 'White or ivory tee + straight chinos + plain white sneakers',
    suggestedAesthetics: ['Minimalist', 'Smart Casual'],
  },
  {
    id: 'polished_classic',
    label: 'Polished, classic & trustworthy',
    plainDescription: 'Neat collars, warm neutral colours, and timeless textures that always look respectful.',
    examplePieces: 'Knit polo or linen button-down + tailored trousers + loafers',
    suggestedAesthetics: ['Smart Casual', 'Old Money'],
  },
  {
    id: 'modern_relaxed',
    label: 'Modern, relaxed & approachable',
    plainDescription: 'Easygoing everyday proportions — soft layers, wide or straight trousers, and comfortable sneakers.',
    examplePieces: 'Open overshirt + crew tee + wide-straight pants + sneakers',
    suggestedAesthetics: ['Korean-inspired menswear', 'Casual'],
  },
  {
    id: 'cool_expressive',
    label: 'Cool, youthful & expressive',
    plainDescription: 'Relaxed jackets, heavier tees, and standout sneakers with urban energy.',
    examplePieces: 'Heavyweight tee + relaxed denim + bomber jacket + retro trainers',
    suggestedAesthetics: ['Streetwear', 'Casual'],
  },
  {
    id: 'sporty_easy',
    label: 'Active, comfortable & low-effort',
    plainDescription: 'Soft breathable basics with athletic comfort that still look clean off the gym floor.',
    examplePieces: 'Clean zip pullover or hoodie + tapered joggers + running sneakers',
    suggestedAesthetics: ['Athleisure', 'Casual'],
  },
  {
    id: 'sharp_professional',
    label: 'Sharp & ready for formal rooms',
    plainDescription: 'Structured shirts, dark trousers, and clean footwear suited to offices or dinners.',
    examplePieces: 'Crisp Oxford shirt + charcoal trousers + leather derbies or loafers',
    suggestedAesthetics: ['Business Casual', 'Formal'],
  },
];

export interface BeginnerBudgetTier {
  id: string;
  label: string;
  hint: string;
  maxPerItemByCurrency: Record<string, number>;
  monthlyByCurrency: Record<string, number>;
}

export const BEGINNER_BUDGET_TIERS: readonly BeginnerBudgetTier[] = [
  {
    id: 'starter',
    label: 'Value-first basics',
    hint: 'Keep single pieces affordable while testing what fits you.',
    maxPerItemByCurrency: { '₹': 1500, '$': 35, '€': 35, '£': 30 },
    monthlyByCurrency: { '₹': 4500, '$': 100, '€': 95, '£': 85 },
  },
  {
    id: 'balanced',
    label: 'Everyday balanced',
    hint: 'Good quality cotton/linen staples without overspending.',
    maxPerItemByCurrency: { '₹': 3500, '$': 75, '€': 70, '£': 65 },
    monthlyByCurrency: { '₹': 10000, '$': 200, '€': 185, '£': 160 },
  },
  {
    id: 'quality',
    label: 'Step-up investment',
    hint: 'Durable jackets, leather footwear, and heavier fabrics.',
    maxPerItemByCurrency: { '₹': 7000, '$': 150, '€': 140, '£': 125 },
    monthlyByCurrency: { '₹': 20000, '$': 400, '€': 370, '£': 320 },
  },
  {
    id: 'flexible',
    label: 'Not sure / decide later',
    hint: 'Skip exact budget limits for now — focus on affordable starter ideas.',
    maxPerItemByCurrency: {},
    monthlyByCurrency: {},
  },
];

export const BEGINNER_AVOID_CHOICES: readonly string[] = [
  'Very bright / neon colours',
  'Tight skinny jeans',
  'Ripped or distressed clothes',
  'Loud big logos & graphic prints',
  'Stiff formal suits & ties',
  'Heavy thick fabrics (too hot)',
];

export const COLOUR_ROLE_HINTS: Record<string, string> = {
  Ivory: 'Softer & warmer than stark white — easy under any jacket.',
  White: 'Fresh crisp basic for tees, shirts, and clean sneakers.',
  Charcoal: 'Softer alternative to black; works day or night.',
  Black: 'Clean evening anchor that sharpens casual pieces.',
  Olive: 'Easy earthy green that pairs naturally with denim, cream, and navy.',
  Sage: 'Gentle muted green — calm and flattering without standing out loudly.',
  Taupe: 'Warm grey-brown neutral that blends effortlessly.',
  Espresso: 'Rich coffee brown — warmer alternative to black shoes or knits.',
  Camel: 'Warm sand-tan accent great for overshirts and knitwear.',
  Sand: 'Light warm beige — looks effortless for summer & daytime.',
  Navy: 'The easiest dark starter colour; flatters almost every skin tone.',
  'Slate Blue': 'Calm dusty blue — softer than bright royal blue.',
  Burgundy: 'Muted wine tone when you want subtle colour depth.',
  Grey: 'Reliable neutral spacer between light tops and dark pants.',
};

export interface FashionGlossaryEntry {
  term: string;
  category: 'Style Direction' | 'Garment & Fit Term' | 'Colour Concept';
  plainMeaning: string;
  whatItLooksLike: string;
  exampleOutfit: string;
  samplePalette: string[];
  silhouetteHint?: FitSilhouetteVisual;
}

export const FASHION_TERM_GLOSSARY: readonly FashionGlossaryEntry[] = [
  {
    term: 'Minimalist',
    category: 'Style Direction',
    plainMeaning: 'Fewer loud details, zero big logos — relying on clean solid colours and good fit.',
    whatItLooksLike: 'Smooth fabrics, simple necklines, and 2–3 matching neutral colours per outfit.',
    exampleOutfit: 'Plain ivory tee + charcoal straight trousers + clean white leather sneakers.',
    samplePalette: ['Ivory', 'Charcoal', 'Black'],
    silhouetteHint: 'regular',
  },
  {
    term: 'Smart Casual',
    category: 'Style Direction',
    plainMeaning: 'Not sloppy like gym clothes, not stiff like a wedding suit — comfortable yet neat.',
    whatItLooksLike: 'Collared polos or linen shirts paired with chinos or dark clean jeans.',
    exampleOutfit: 'Navy polo shirt + sand chinos + brown suede loafers or clean sneakers.',
    samplePalette: ['Navy', 'Sand', 'Espresso'],
    silhouetteHint: 'tailored',
  },
  {
    term: 'Old Money',
    category: 'Style Direction',
    plainMeaning: 'Classic, understated, timeless menswear using warm neutrals and natural fabrics.',
    whatItLooksLike: 'Soft knit polos, tucked linen shirts, pleated trousers, subtle leather belts & loafers.',
    exampleOutfit: 'Ivory linen shirt + olive pleated trousers + dark brown leather loafers.',
    samplePalette: ['Ivory', 'Olive', 'Espresso'],
    silhouetteHint: 'tailored',
  },
  {
    term: 'Korean-inspired menswear',
    category: 'Style Direction',
    plainMeaning: 'Clean, modern relaxed outfits focusing on gentle drape and wide/straight pants.',
    whatItLooksLike: 'Slightly boxy overshirts worn open over tees, wide straight trousers, clean chunky or minimalist sneakers.',
    exampleOutfit: 'Sage open overshirt + white crew tee + relaxed charcoal trousers + white sneakers.',
    samplePalette: ['Sage', 'White', 'Charcoal'],
    silhouetteHint: 'relaxed',
  },
  {
    term: 'Streetwear',
    category: 'Style Direction',
    plainMeaning: 'Youthful, comfortable city wear built around hoodies, heavier tees, cargo/relaxed denim, and sneakers.',
    whatItLooksLike: 'Roomier tops, interesting outerwear (bombers/work jackets), and standout footwear.',
    exampleOutfit: 'Boxy washed grey tee + relaxed blue denim + olive bomber jacket + trainers.',
    samplePalette: ['Grey', 'Olive', 'Black'],
    silhouetteHint: 'oversized',
  },
  {
    term: 'Casual',
    category: 'Style Direction',
    plainMeaning: 'Simple everyday clothes you grab for errands, classes, and hanging out.',
    whatItLooksLike: 'Well-fitting T-shirts, flannels or denim jackets, straight jeans, and everyday sneakers.',
    exampleOutfit: 'Navy crew tee + mid-wash straight jeans + white sneakers.',
    samplePalette: ['Navy', 'White', 'Grey'],
    silhouetteHint: 'regular',
  },
  {
    term: 'Business Casual',
    category: 'Style Direction',
    plainMeaning: 'Polished enough for offices and meetings without needing a full suit & tie.',
    whatItLooksLike: 'Crisp Oxford button-up shirts, clean dark chinos or wool trousers, minimal leather shoes.',
    exampleOutfit: 'Slate blue button-down + navy tailored chinos + espresso derbies.',
    samplePalette: ['Slate Blue', 'Navy', 'Espresso'],
    silhouetteHint: 'tailored',
  },
  {
    term: 'Athleisure',
    category: 'Style Direction',
    plainMeaning: 'Clean, elevated sporty pieces designed for comfort and movement all day.',
    whatItLooksLike: 'Minimalist zip tops, matte technical joggers, clean hoodies, sleek running shoes.',
    exampleOutfit: 'Charcoal quarter-zip pullover + black tapered joggers + clean white trainers.',
    samplePalette: ['Charcoal', 'Black', 'White'],
    silhouetteHint: 'slim',
  },
  {
    term: 'Chinos',
    category: 'Garment & Fit Term',
    plainMeaning: 'Comfortable cotton pants that look cleaner than jeans and softer than suit trousers.',
    whatItLooksLike: 'Smooth twill cotton fabric without rivets — easy to dress up with a shirt or down with a tee.',
    exampleOutfit: 'Works with almost any casual T-shirt, polo, or Oxford shirt.',
    samplePalette: ['Sand', 'Olive', 'Navy'],
    silhouetteHint: 'regular',
  },
  {
    term: 'Overshirt',
    category: 'Garment & Fit Term',
    plainMeaning: 'A slightly thicker button-up shirt meant to wear open over a T-shirt like a light jacket.',
    whatItLooksLike: 'Sits between a shirt and a jacket — instantly makes a plain white tee look intentional.',
    exampleOutfit: 'Open olive cotton overshirt worn over a white crew-neck T-shirt.',
    samplePalette: ['Olive', 'White', 'Navy'],
    silhouetteHint: 'boxy',
  },
  {
    term: 'Tapered vs Straight',
    category: 'Garment & Fit Term',
    plainMeaning: 'Straight pants stay the same width from knee down; tapered pants narrow gently toward your shoes.',
    whatItLooksLike: 'Choose tapered if you like your shoes to show neatly; choose straight for relaxed balance.',
    exampleOutfit: 'Straight jeans balance wider shoes; tapered chinos pair nicely with loafers.',
    samplePalette: ['Navy', 'Charcoal'],
    silhouetteHint: 'slim',
  },
  {
    term: 'Earth Tones & Monochrome',
    category: 'Colour Concept',
    plainMeaning: 'Earth tones are nature shades (olive, sand, brown, ivory). Monochrome means wearing different shades of one colour.',
    whatItLooksLike: 'Almost impossible to clash — pairing sand with espresso or dark charcoal with light grey.',
    exampleOutfit: 'Light ivory tee + taupe overshirt + dark brown pants.',
    samplePalette: ['Ivory', 'Taupe', 'Espresso'],
    silhouetteHint: 'regular',
  },
];

// =============================================================================
// VISUAL DISCOVERY LOOKBOOK CARDS & CONVERSATIONAL DISCOVERY TOPICS
// =============================================================================

export interface VisualDiscoveryLookbookCard {
  id: string;
  title: string;
  styleTag: string;
  mappedAesthetic: string;
  imageUrl: string;
  plainDescription: string;
  whyItWorks: string;
  colours: string[];
  fitLabel: string;
  occasions: string[];
  outfitPieces: {
    top: string;
    bottom: string;
    footwear: string;
    extra: string;
  };
  similarIds: string[];
}

export const VISUAL_DISCOVERY_LOOKBOOK: readonly VisualDiscoveryLookbookCard[] = [
  {
    id: 'look-everyday-casual',
    title: 'Clean Tee & Straight Jeans',
    styleTag: 'Everyday Casual',
    mappedAesthetic: 'Casual',
    imageUrl: '/images/discovery/everyday-casual.jpg',
    plainDescription: 'A well-fitting plain dark T-shirt, straight blue jeans, and crisp white sneakers.',
    whyItWorks: 'Impossible to overthink — neat proportions and dark jeans make basic pieces look intentional.',
    colours: ['Charcoal', 'Navy', 'White'],
    fitLabel: 'Regular / Classic',
    occasions: ['College / Daily Campus', 'Weekend Relaxed'],
    outfitPieces: {
      top: 'Charcoal crew-neck cotton tee',
      bottom: 'Mid-wash straight blue jeans',
      footwear: 'Clean white leather sneakers',
      extra: 'Simple everyday wristwatch',
    },
    similarIds: ['look-everyday-casual-alt', 'look-minimalist', 'look-smart-casual'],
  },
  {
    id: 'look-smart-casual',
    title: 'Open Overshirt & Chinos',
    styleTag: 'Smart Casual',
    mappedAesthetic: 'Smart Casual',
    imageUrl: '/images/discovery/smart-casual.jpg',
    plainDescription: 'A breathable linen overshirt worn open over a tee with comfortable sand chinos.',
    whyItWorks: 'Adding one lightweight collared shirt layer immediately looks sharper without feeling formal.',
    colours: ['Sage', 'Ivory', 'Sand', 'White'],
    fitLabel: 'Regular / Classic',
    occasions: ['Smart Casual', 'College / Daily Campus', 'Date / Evening Out'],
    outfitPieces: {
      top: 'Sage linen overshirt over ivory crew tee',
      bottom: 'Sand cotton chinos',
      footwear: 'White minimalist sneakers',
      extra: 'Light breathable layer for AC rooms or evenings',
    },
    similarIds: ['look-smart-casual-alt', 'look-everyday-casual-alt', 'look-classic'],
  },
  {
    id: 'look-minimalist',
    title: 'Calm Tonal Neutrals',
    styleTag: 'Minimalist',
    mappedAesthetic: 'Minimalist',
    imageUrl: '/images/discovery/minimalist.jpg',
    plainDescription: 'Clean solid neutral colours with subtle texture and zero loud branding.',
    whyItWorks: 'Ivory and charcoal sit smoothly together so every outfit looks calm and put together.',
    colours: ['Ivory', 'Charcoal', 'Black'],
    fitLabel: 'Relaxed / Straight',
    occasions: ['Smart Casual', 'Date / Evening Out', 'Business Casual'],
    outfitPieces: {
      top: 'Ivory textured knit mock-neck top',
      bottom: 'Charcoal relaxed pleated trousers',
      footwear: 'Black leather loafers',
      extra: 'Zero-logo minimal silhouette',
    },
    similarIds: ['look-contemporary', 'look-smart-casual-alt', 'look-everyday-casual'],
  },
  {
    id: 'look-classic',
    title: 'Relaxed Blazer & Oxford Shirt',
    styleTag: 'Classic',
    mappedAesthetic: 'Old Money',
    imageUrl: '/images/discovery/classic.jpg',
    plainDescription: 'Soft unstructured navy jacket over an open crisp shirt — respected in almost any room.',
    whyItWorks: 'Classic colours (navy, off-white, taupe) stay timeless year after year.',
    colours: ['Navy', 'Ivory', 'Taupe', 'Espresso'],
    fitLabel: 'Tailored / Structured',
    occasions: ['Business Casual', 'Date / Evening Out', 'Formal / Ceremonial'],
    outfitPieces: {
      top: 'Navy knit blazer over open ivory Oxford shirt',
      bottom: 'Taupe tailored trousers',
      footwear: 'Espresso brown suede loafers',
      extra: 'No tie needed — keeps the mood relaxed',
    },
    similarIds: ['look-smart-casual-alt', 'look-formal', 'look-smart-casual'],
  },
  {
    id: 'look-streetwear',
    title: 'Bomber Layer & Wide Denim',
    styleTag: 'Streetwear',
    mappedAesthetic: 'Streetwear',
    imageUrl: '/images/discovery/streetwear.jpg',
    plainDescription: 'Boxy hoodie layered under an olive jacket with roomy denim and retro sneakers.',
    whyItWorks: 'Comfortable volume up top and wide jeans create relaxed urban energy.',
    colours: ['Olive', 'Grey', 'Navy'],
    fitLabel: 'Oversized / Fluid Drape',
    occasions: ['Weekend Relaxed', 'College / Daily Campus'],
    outfitPieces: {
      top: 'Olive cropped bomber over slate boxy hoodie',
      bottom: 'Wide relaxed indigo denim',
      footwear: 'Clean retro court sneakers',
      extra: 'Easy weekend comfort layer',
    },
    similarIds: ['look-everyday-casual-alt', 'look-contemporary', 'look-athleisure'],
  },
  {
    id: 'look-formal',
    title: 'Modern Open-Collar Tailoring',
    styleTag: 'Formal',
    mappedAesthetic: 'Formal',
    imageUrl: '/images/discovery/formal.jpg',
    plainDescription: 'Clean charcoal two-piece tailoring worn with a crisp open white shirt — sharp without stiffness.',
    whyItWorks: 'Clean shoulders and dark tones give instant polish for ceremonies, interviews, and dinners.',
    colours: ['Charcoal', 'White', 'Black'],
    fitLabel: 'Tailored / Structured',
    occasions: ['Formal / Ceremonial', 'Business Casual'],
    outfitPieces: {
      top: 'Charcoal single-breasted jacket over crisp white shirt',
      bottom: 'Matching charcoal pleated trousers',
      footwear: 'Polished black leather derbies',
      extra: 'Can be worn with or without a tie',
    },
    similarIds: ['look-classic', 'look-minimalist', 'look-smart-casual-alt'],
  },
  {
    id: 'look-athleisure',
    title: 'Clean Sporty Minimal',
    styleTag: 'Athleisure',
    mappedAesthetic: 'Athleisure',
    imageUrl: '/images/discovery/athleisure.jpg',
    plainDescription: 'Soft slate half-zip pullover with clean tapered knit trousers and neutral trainers.',
    whyItWorks: 'Feels as easy as gym wear while staying clean and matte for errands, travel, or campus.',
    colours: ['Charcoal', 'Grey', 'Ivory'],
    fitLabel: 'Slim / Tapered',
    occasions: ['Travel / Layered Transit', 'College / Daily Campus', 'Weekend Relaxed'],
    outfitPieces: {
      top: 'Matte slate half-zip pullover',
      bottom: 'Tapered slate performance trousers',
      footwear: 'Clean off-white trainers',
      extra: 'Zero loud logos keep it versatile',
    },
    similarIds: ['look-everyday-casual', 'look-streetwear', 'look-minimalist'],
  },
  {
    id: 'look-contemporary',
    title: 'Cropped Jacket & Wide Trousers',
    styleTag: 'Contemporary Menswear',
    mappedAesthetic: 'Korean-inspired menswear',
    imageUrl: '/images/discovery/contemporary-menswear.jpg',
    plainDescription: 'A shorter boxy cream jacket paired with wide brown trousers for easy modern balance.',
    whyItWorks: 'Shorter top + wider trouser line gives a modern relaxed silhouette without bright colours.',
    colours: ['Ivory', 'White', 'Espresso'],
    fitLabel: 'Boxy / Cropped',
    occasions: ['Weekend Relaxed', 'Date / Evening Out', 'College / Daily Campus'],
    outfitPieces: {
      top: 'Cream boxy zip jacket over white tee',
      bottom: 'Wide pleated espresso brown trousers',
      footwear: 'Minimal white sneakers',
      extra: 'Neutral canvas tote bag',
    },
    similarIds: ['look-minimalist', 'look-smart-casual', 'look-streetwear'],
  },
  {
    id: 'look-smart-casual-alt',
    title: 'Knit Polo & Light Chinos',
    styleTag: 'Smart Casual',
    mappedAesthetic: 'Smart Casual',
    imageUrl: '/images/discovery/smart-casual-alt.jpg',
    plainDescription: 'Deep navy breathable knit polo tucked or untucked with off-white straight chinos.',
    whyItWorks: 'A textured polo bridges T-shirt comfort and collared polish seamlessly.',
    colours: ['Navy', 'Ivory', 'Espresso'],
    fitLabel: 'Regular / Classic',
    occasions: ['Date / Evening Out', 'Smart Casual', 'Business Casual'],
    outfitPieces: {
      top: 'Deep navy fine-knit polo',
      bottom: 'Off-white relaxed straight chinos',
      footwear: 'Espresso leather loafers',
      extra: 'Woven or plain dark leather belt',
    },
    similarIds: ['look-smart-casual', 'look-classic', 'look-minimalist'],
  },
  {
    id: 'look-everyday-casual-alt',
    title: 'Olive Shirt Jacket & Relaxed Denim',
    styleTag: 'Everyday Casual',
    mappedAesthetic: 'Casual',
    imageUrl: '/images/discovery/everyday-casual-alt.jpg',
    plainDescription: 'Easygoing olive utility overshirt over a crisp white tee with relaxed stone-grey jeans.',
    whyItWorks: 'Earth greens soften casual outfits and pair effortlessly with white tees and grey denim.',
    colours: ['Olive', 'White', 'Grey'],
    fitLabel: 'Relaxed / Straight',
    occasions: ['College / Daily Campus', 'Weekend Relaxed', 'Travel / Layered Transit'],
    outfitPieces: {
      top: 'Olive cotton shirt jacket over white tee',
      bottom: 'Relaxed stone-grey denim',
      footwear: 'Clean off-white sneakers',
      extra: 'Easy rolled cuffs for warm weather',
    },
    similarIds: ['look-everyday-casual', 'look-smart-casual', 'look-streetwear'],
  },
];

export interface ConversationalDiscoveryTopic {
  id: string;
  label: string;
  starterPrompt: string;
}

export const CONVERSATIONAL_DISCOVERY_TOPICS: readonly ConversationalDiscoveryTopic[] = [
  {
    id: 'daily_lifestyle',
    label: 'Daily Lifestyle',
    starterPrompt: 'Walk me through a typical weekday and weekend — what are you usually doing?',
  },
  {
    id: 'college_work',
    label: 'College / Work Setting',
    starterPrompt: 'Do you mostly dress for college classes, an office/internship, or remote days?',
  },
  {
    id: 'social_occasions',
    label: 'Social Occasions',
    starterPrompt: 'How often do you dress up for casual hangouts, parties, dates, or formal events?',
  },
  {
    id: 'comfort_preferences',
    label: 'Comfort Preferences',
    starterPrompt: 'When you wear clothes all day, what fabrics or features matter most (staying cool, soft cotton, zero stiffness)?',
  },
  {
    id: 'clothing_fit',
    label: 'Clothing Fit',
    starterPrompt: 'Do you feel better when shirts and jeans feel roomy and relaxed, neat and close, or balanced in between?',
  },
  {
    id: 'colours',
    label: 'Colours Liked & Disliked',
    starterPrompt: 'What colours are already easiest for you to reach for — and are there any shades you dislike wearing?',
  },
  {
    id: 'shopping_budget',
    label: 'Shopping Budget',
    starterPrompt: 'Roughly how much feels comfortable to spend on one everyday shirt, pair of trousers, or shoes?',
  },
  {
    id: 'current_habits',
    label: 'Current Habits',
    starterPrompt: 'What do you throw on right now when you have 5 minutes to leave the house?',
  },
  {
    id: 'desired_appearance',
    label: 'Desired Confidence',
    starterPrompt: 'Without using fashion labels, how do you want your outfits to make you feel when you walk into a room?',
  },
  {
    id: 'inspirations',
    label: 'Inspirations (Optional)',
    starterPrompt: 'Are there any actors, everyday people, or outfits you have saved that looked clean to you? (Totally fine if none!)',
  },
];

/**
 * Derive already answered and skipped conversational discovery topic IDs from
 * both explicit onboarding metadata and persisted profile/message history so
 * pre-0005 databases still avoid repeating questions across reloads.
 */
export function computeCoveredDiscoveryTopics(
  profile: ProfileRecord | null,
  discoveryMessages: Array<{ role: string; content: string }> = [],
): { answered: string[]; skipped: string[] } {
  const ans = profile?.onboarding_answers;
  const answered = new Set<string>(ans?.answered_topics ?? []);
  const skipped = new Set<string>(ans?.skipped_topics ?? []);

  for (const msg of discoveryMessages) {
    if (msg.role !== 'user') continue;
    const skipMatch = msg.content.trim().match(/^Skipped question \(([^)]+)\)$/);
    if (skipMatch?.[1] && skipMatch[1] !== 'current') {
      skipped.add(skipMatch[1]);
    }
  }

  if ((profile?.preferred_occasions?.length ?? 0) > 0) {
    answered.add('social_occasions');
    answered.add('college_work');
  }
  if ((profile?.fit_preferences?.length ?? 0) > 0) {
    answered.add('clothing_fit');
  }
  if ((profile?.preferred_colours?.length ?? 0) > 0) {
    answered.add('colours');
  }
  if (profile?.shopping_budget_max_item != null || profile?.shopping_budget_monthly != null) {
    answered.add('shopping_budget');
  }
  if ((profile?.style_notes ?? '').trim().length > 0) {
    answered.add('daily_lifestyle');
  }

  return {
    answered: Array.from(answered),
    skipped: Array.from(skipped),
  };
}


