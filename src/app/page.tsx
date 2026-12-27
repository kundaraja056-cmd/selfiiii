import React from 'react';
import { AppShell } from '@/components/AppShell';
import { HomeClient } from '@/components/home/HomeClient';
import { getAuthenticatedPageContext } from '@/server/auth/getPageSession';
import { getDashboardBundle } from '@/server/db/supabaseRepo';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const { supabase, user, email } = await getAuthenticatedPageContext();
  const initialData = await getDashboardBundle(supabase, user.id);

  return (
    <AppShell ownerName={initialData.profile?.name} ownerEmail={email}>
      <HomeClient userId={user.id} initialData={initialData} />
    </AppShell>
  );
}
