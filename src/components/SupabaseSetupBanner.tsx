import React from 'react';
import { ShieldAlert, Terminal } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export function SupabaseSetupBanner({
  missingVars,
}: {
  missingVars: string[];
}) {
  if (missingVars.length === 0) return null;

  return (
    <Card className="border-[#8C7E6E]/40 bg-[#FAF7F0]">
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2 text-[#8C7E6E]">
          <ShieldAlert className="h-4 w-4" />
          <span className="text-xs font-medium uppercase tracking-[0.2em]">
            Configuration Required
          </span>
        </div>
        <CardTitle className="mt-1 text-xl">
          Connect your private Supabase backend
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm text-[#4D4942]">
        <p className="leading-relaxed">
          Private authentication, Row Level Security, and signed photograph storage cannot operate
          until the environment variables below are set in{' '}
          <code className="rounded bg-[#ECE7DE] px-1.5 py-0.5 text-xs">.env.local</code> (or Vercel
          Project Settings):
        </p>

        <ul className="grid gap-1.5 rounded-xl border border-[#E5E0D8] bg-white p-3.5 text-xs font-mono">
          {missingVars.map((name) => (
            <li key={name} className="flex flex-wrap items-center justify-between gap-2 text-[#1C1C1B]">
              <span className="break-all">{name}</span>
              <span className="shrink-0 rounded-full bg-[#FBECEB] px-2 py-0.5 font-sans text-[11px] font-medium text-[#9B3B2E]">
                Missing
              </span>
            </li>
          ))}
        </ul>

        <div className="rounded-xl border border-[#E5E0D8] bg-white p-3.5 text-xs leading-relaxed text-[#68645C]">
          <div className="mb-1.5 flex items-center gap-1.5 font-medium text-[#1C1C1B]">
            <Terminal className="h-3.5 w-3.5 shrink-0 text-[#55614C]" />
            <span>Quick Setup</span>
          </div>
          <ol className="list-decimal space-y-1 pl-4">
            <li>Copy <code className="bg-[#F3EFE8] px-1">.env.example</code> to <code className="bg-[#F3EFE8] px-1">.env.local</code> and add your Supabase project URL, anon key, and <code className="bg-[#F3EFE8] px-1">OWNER_EMAIL</code>.</li>
            <li>Run <code className="break-all bg-[#F3EFE8] px-1">supabase/migrations/0001_phase1_foundation.sql</code> in the Supabase SQL Editor.</li>
            <li>Disable public signups in Supabase Auth Settings and invite/add only your owner email.</li>
          </ol>
        </div>
      </CardContent>
    </Card>
  );
}
