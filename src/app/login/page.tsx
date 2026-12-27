import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { SupabaseSetupBanner } from '@/components/SupabaseSetupBanner';
import { getMissingEnvReport, isSupabaseConfigured } from '@/lib/supabase/config';
import { LoginClient } from './LoginClient';

export const dynamic = 'force-dynamic';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; reason?: string }>;
}) {
  const params = await searchParams;
  const missingVars = getMissingEnvReport();
  const configured = isSupabaseConfigured() && missingVars.length === 0;

  return (
    <div className="flex min-h-dvh flex-col justify-between bg-[#F8F6F1] px-4 py-10 sm:px-8">
      <header className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-3 border-b border-[#E5E0D8] pb-5">
        <div>
          <p className="text-[10px] font-medium uppercase tracking-[0.26em] text-[#8C7E6E]">
            Personal Fashion Identity
          </p>
          <h1 className="font-editorial text-2xl text-[#1C1C1B]">
            My Digital Wardrobe
          </h1>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#E5E0D8] bg-white px-3 py-1 text-xs font-medium text-[#55614C]">
          <ShieldCheck className="h-3.5 w-3.5" />
          Phase 1 Foundation
        </span>
      </header>

      <main className="mx-auto my-10 grid w-full max-w-4xl gap-8 md:grid-cols-[1.1fr_1fr] md:items-start">
        <div className="min-w-0 space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-medium uppercase tracking-[0.22em] text-[#55614C]">
              Private Menswear Archive
            </p>
            <h2 className="font-editorial text-3xl leading-tight text-[#1C1C1B] sm:text-4xl">
              Your curated wardrobe, style identity, and discovery dossier in one private space.
            </h2>
            <p className="text-sm leading-relaxed text-[#68645C]">
              Protected by single-owner magic-link authentication, PostgreSQL Row Level Security,
              and private signed storage URLs. Designed for your personal style profile today and
              ready for Phase 2 styling intelligence.
            </p>
          </div>

          <SupabaseSetupBanner missingVars={missingVars} />
        </div>

        <LoginClient
          configured={configured}
          initialError={params.error}
          initialReason={params.reason}
        />
      </main>

      <footer className="mx-auto w-full max-w-4xl border-t border-[#E5E0D8] pt-5 text-xs text-[#78746C]">
        All personal photographs reside in private Supabase Storage accessed exclusively via
        short-lived signed URLs.
      </footer>
    </div>
  );
}
