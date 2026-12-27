'use client';

import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function PwaRegistrar() {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    if (process.env.NODE_ENV !== 'production') {
      navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => Promise.all(registrations.map((reg) => reg.unregister())))
        .catch(() => {});
      if ('caches' in window) {
        caches
          .keys()
          .then((keys) =>
            Promise.all(keys.filter((k) => k.startsWith('mdw-')).map((k) => caches.delete(k))),
          )
          .catch(() => {});
      }
      return;
    }

    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .catch(() => {
        // Registration may fail on insecure HTTP non-localhost origins.
      });

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, []);

  if (!installEvent || dismissed) return null;

  const handleInstall = async () => {
    await installEvent.prompt();
    const result = await installEvent.userChoice;
    if (result.outcome === 'accepted') {
      setInstallEvent(null);
    }
  };

  return (
    <div className="fixed bottom-20 left-4 z-40 flex items-center gap-3 rounded-2xl border border-[#E5E0D8] bg-white px-4 py-2.5 shadow-md sm:bottom-6 sm:left-auto sm:right-6">
      <div className="text-xs">
        <p className="font-medium text-[#1C1C1B]">Install Wardrobe App</p>
        <p className="text-[#78746C]">Add to home screen for fast editorial access</p>
      </div>
      <Button type="button" size="sm" variant="default" onClick={handleInstall}>
        <Download className="h-3.5 w-3.5" />
        Install
      </Button>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        className="rounded-md p-1 text-[#78746C] hover:bg-[#F3EFE8]"
        aria-label="Close install prompt"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
