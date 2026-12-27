import React from 'react';
import { AppShell } from '@/components/AppShell';
import { StyleBoardClient } from '@/components/style-board/StyleBoardClient';
import { getAuthenticatedPageContext } from '@/server/auth/getPageSession';
import {
  getProfileBundle,
  listCollectionsWithItems,
  listOwnedClothing,
  listProducts,
} from '@/server/db/supabaseRepo';

export const dynamic = 'force-dynamic';

export default async function StyleBoardPage() {
  const { supabase, user, email } = await getAuthenticatedPageContext();
  const [profileBundle, products, owned, collections] = await Promise.all([
    getProfileBundle(supabase, user.id),
    listProducts(supabase, user.id),
    listOwnedClothing(supabase, user.id),
    listCollectionsWithItems(supabase, user.id),
  ]);

  return (
    <AppShell ownerName={profileBundle.profile?.name} ownerEmail={email}>
      <StyleBoardClient
        userId={user.id}
        initialProducts={products}
        initialOwned={owned}
        initialCollections={collections}
      />
    </AppShell>
  );
}
