import React from 'react';
import { AppShell } from '@/components/AppShell';
import { WardrobeClient } from '@/components/wardrobe/WardrobeClient';
import { getAuthenticatedPageContext } from '@/server/auth/getPageSession';
import { getProfileBundle, listOwnedClothing } from '@/server/db/supabaseRepo';

export const dynamic = 'force-dynamic';

export default async function WardrobePage() {
  const { supabase, user, email } = await getAuthenticatedPageContext();
  const [profileBundle, owned] = await Promise.all([
    getProfileBundle(supabase, user.id),
    listOwnedClothing(supabase, user.id),
  ]);

  return (
    <AppShell ownerName={profileBundle.profile?.name} ownerEmail={email}>
      <WardrobeClient userId={user.id} initialItems={owned} />
    </AppShell>
  );
}
