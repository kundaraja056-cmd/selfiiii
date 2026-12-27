'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  requirePhrase?: string;
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirm',
  destructive = true,
  requirePhrase,
  loading = false,
  onConfirm,
}: ConfirmDialogProps) {
  const [typed, setTyped] = useState('');

  const canConfirm = !requirePhrase || typed.trim() === requirePhrase;

  const handleConfirm = async () => {
    if (!canConfirm || loading) return;
    await onConfirm();
    setTyped('');
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setTyped('');
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-md">
        <DialogTitle className="font-editorial text-xl text-[#1C1C1B]">
          {title}
        </DialogTitle>
        <DialogDescription className="mt-2 text-sm leading-relaxed text-[#68645C]">
          {description}
        </DialogDescription>

        {requirePhrase && (
          <div className="mt-4 space-y-2">
            <p className="text-xs font-medium uppercase tracking-wider text-[#78746C]">
              Type <span className="font-semibold text-[#1C1C1B]">{requirePhrase}</span> to confirm
            </p>
            <Input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={requirePhrase}
              autoComplete="off"
            />
          </div>
        )}

        <div className="mt-6 flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant={destructive ? 'destructive' : 'dark'}
            disabled={!canConfirm || loading}
            onClick={handleConfirm}
          >
            {loading ? 'Processing...' : confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
