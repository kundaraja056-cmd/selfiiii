'use client';

import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Lock, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function LoginClient({
  configured,
  initialError,
  initialReason,
}: {
  configured: boolean;
  initialError?: string;
  initialReason?: string;
}) {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(() => {
    if (initialError === 'owner_only') {
      return 'Access restricted: only the single configured owner email may enter this private wardrobe.';
    }
    if (initialError === 'callback_failed') {
      return 'The magic link expired or has already been used. Request a fresh link below.';
    }
    if (initialReason === 'owner_email_missing') {
      return 'OWNER_EMAIL must be configured in your server environment variables before sign-in.';
    }
    return null;
  });
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSentMessage(null);

    if (!configured) {
      setErrorMessage('Configure Supabase environment variables before signing in.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/magic-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const json = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok) {
        setErrorMessage(json.error ?? 'Unable to send magic link.');
      } else {
        setSentMessage(
          json.message ?? 'Check your inbox for your private single-owner sign-in link.',
        );
      }
    } catch {
      setErrorMessage('Network error while requesting magic link.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="border-[#E5E0D8] bg-white">
      <CardHeader className="space-y-2 pb-4">
        <div className="flex items-center gap-2 text-[#55614C]">
          <Lock className="h-4 w-4" />
          <span className="text-[11px] font-medium uppercase tracking-[0.22em]">
            Single-Owner Access
          </span>
        </div>
        <CardTitle className="font-editorial text-2xl text-[#1C1C1B]">
          Enter Your Wardrobe
        </CardTitle>
        <CardDescription>
          Private magic-link sign-in powered by Supabase Auth. Public registration is disabled.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="owner-email">Owner Email</Label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#78746C]" />
              <Input
                id="owner-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="pl-10"
                disabled={!configured || submitting}
              />
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-[#C87D72]/50 bg-[#FBECEB] px-3.5 py-2.5 text-xs leading-relaxed text-[#7D2F27]"
            >
              {errorMessage}
            </div>
          )}

          {sentMessage && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#55614C]/30 bg-[#EEF1EA] px-3.5 py-3 text-xs leading-relaxed text-[#2F3729]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#55614C]" />
              <span>{sentMessage}</span>
            </div>
          )}

          <Button
            type="submit"
            variant="dark"
            className="w-full"
            disabled={!configured || submitting || !email.trim()}
          >
            <span>{submitting ? 'Sending Magic Link...' : 'Send Private Magic Link'}</span>
            <ArrowRight className="h-4 w-4" />
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
