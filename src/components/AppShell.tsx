'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bookmark,
  Compass,
  Eye,
  Home,
  Layers,
  LogOut,
  Settings,
  Shirt,
  ShoppingBag,
  Sparkles,
  User,
  Wand2,
} from 'lucide-react';
import { clearWardrobeCache } from '@/lib/cache/indexedDb';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { href: '/', label: 'Home', mobileLabel: 'Home', icon: Home },
  { href: '/discover-style', label: 'Discover Style', mobileLabel: 'Discover Style', icon: Wand2 },
  { href: '/profile', label: 'My Profile', mobileLabel: 'Profile', icon: User },
  { href: '/style-analysis', label: 'Style Analysis', mobileLabel: 'Analysis', icon: Eye },
  { href: '/stylist', label: 'AI Stylist', mobileLabel: 'Stylist', icon: Sparkles },
  { href: '/shopping', label: 'Shopping Agent', mobileLabel: 'Shop AI', icon: ShoppingBag },
  { href: '/try-on', label: 'Virtual Try-On', mobileLabel: 'Try-On', icon: Layers },
  { href: '/discover', label: 'Discover', mobileLabel: 'Products', icon: Compass },
  { href: '/style-board', label: 'Style Board', mobileLabel: 'Board', icon: Bookmark },
  { href: '/wardrobe', label: 'My Wardrobe', mobileLabel: 'Closet', icon: Shirt },
  { href: '/settings', label: 'Settings', mobileLabel: 'Settings', icon: Settings },
] as const;

const MOBILE_PRIMARY_NAV = [
  NAV_ITEMS[0], // Home
  NAV_ITEMS[1], // Discover Style
  NAV_ITEMS[4], // Stylist
  NAV_ITEMS[5], // Shop AI
  NAV_ITEMS[7], // Products
] as const;

export function AppShell({
  children,
  ownerName,
  ownerEmail,
}: {
  children: React.ReactNode;
  ownerName?: string;
  ownerEmail?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await clearWardrobeCache();
      await fetch('/api/auth/signout', { method: 'POST' });
    } finally {
      router.replace('/login');
      router.refresh();
    }
  };

  return (
    <div className="min-h-dvh bg-[#F8F6F1] text-[#1C1C1B]">
      {/* Desktop Editorial Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col justify-between border-r border-[#E5E0D8] bg-[#F8F6F1]/95 px-6 py-8 lg:flex">
        <div>
          <Link href="/" className="block space-y-1">
            <p className="text-[10px] font-medium uppercase tracking-[0.26em] text-[#8C7E6E]">
              Private Atelier
            </p>
            <span className="font-editorial block text-2xl font-normal tracking-tight text-[#1C1C1B]">
              My Digital Wardrobe
            </span>
          </Link>

          <nav aria-label="Primary navigation" className="mt-8 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === '/'
                  ? pathname === '/'
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-colors',
                    active
                      ? 'bg-[#1C1C1B] font-medium text-[#F8F6F1]'
                      : 'text-[#68645C] hover:bg-[#EFEAE0] hover:text-[#1C1C1B]',
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-4 border-t border-[#E5E0D8] pt-5">
          {(ownerName || ownerEmail) && (
            <div className="px-1">
              <p className="truncate text-xs font-medium text-[#1C1C1B]">
                {ownerName || 'Private Owner'}
              </p>
              {ownerEmail && (
                <p className="truncate text-[11px] text-[#78746C]">{ownerEmail}</p>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="flex w-full items-center gap-2.5 rounded-xl border border-[#E5E0D8] bg-white px-3.5 py-2 text-xs font-medium text-[#1C1C1B] transition-colors hover:bg-[#F3EFE8] disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5 text-[#78746C]" />
            <span>{signingOut ? 'Signing out...' : 'Lock & Sign Out'}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-[#E5E0D8] bg-[#F8F6F1]/90 px-4 py-3 backdrop-blur-md lg:hidden">
        <Link href="/" className="min-w-0 truncate">
          <span className="font-editorial text-lg text-[#1C1C1B]">
            My Digital Wardrobe
          </span>
        </Link>
        <div className="flex shrink-0 items-center gap-1.5">
          <Link
            href="/wardrobe"
            className={cn(
              'rounded-lg border px-2 py-1 text-[11px] font-medium',
              pathname.startsWith('/wardrobe')
                ? 'border-[#1C1C1B] bg-[#1C1C1B] text-[#F8F6F1]'
                : 'border-[#E5E0D8] bg-white text-[#1C1C1B]',
            )}
          >
            Closet
          </Link>
          <Link
            href="/profile"
            className={cn(
              'rounded-lg border px-2 py-1 text-[11px] font-medium',
              pathname.startsWith('/profile')
                ? 'border-[#1C1C1B] bg-[#1C1C1B] text-[#F8F6F1]'
                : 'border-[#E5E0D8] bg-white text-[#1C1C1B]',
            )}
          >
            Profile
          </Link>
          <Link
            href="/settings"
            className={cn(
              'rounded-lg border px-2 py-1 text-[11px] font-medium',
              pathname.startsWith('/settings')
                ? 'border-[#1C1C1B] bg-[#1C1C1B] text-[#F8F6F1]'
                : 'border-[#E5E0D8] bg-white text-[#55614C]',
            )}
          >
            Settings
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="pb-24 lg:pl-64 lg:pb-12">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 lg:px-12 lg:py-10">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E5E0D8] bg-[#F8F6F1]/95 px-1 pb-[max(env(safe-area-inset-bottom),0.35rem)] pt-1.5 backdrop-blur-md lg:hidden"
      >
        <div className="grid grid-cols-5 gap-0.5">
          {MOBILE_PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] transition-colors',
                  active
                    ? 'font-semibold text-[#55614C]'
                    : 'text-[#78746C] hover:text-[#1C1C1B]',
                )}
              >
                <Icon className="h-4 w-4" strokeWidth={active ? 2.1 : 1.7} />
                <span className="truncate">{item.mobileLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
