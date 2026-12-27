import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const IST_TIMEZONE = 'Asia/Kolkata';
const IN_LOCALE = 'en-IN';

const istDatePartsFormatter = new Intl.DateTimeFormat(IN_LOCALE, {
  timeZone: IST_TIMEZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const istDateTimePartsFormatter = new Intl.DateTimeFormat(IN_LOCALE, {
  timeZone: IST_TIMEZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

const numberFormatterIN = new Intl.NumberFormat(IN_LOCALE);

function getPartMap(parts: Intl.DateTimeFormatPart[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }
  return map;
}

/**
 * Formats a date value deterministically using en-IN and Asia/Kolkata timezone (DD/MM/YYYY)
 * so SSR and browser hydration produce identical text regardless of host OS locale/timezone.
 */
export function formatDateIST(value: string | number | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = getPartMap(istDatePartsFormatter.formatToParts(date));
  return `${parts.day}/${parts.month}/${parts.year}`;
}

/**
 * Formats a date & time value deterministically using en-IN and Asia/Kolkata timezone
 * (DD/MM/YYYY, hh:mm AM/PM) so SSR and client hydration always match.
 */
export function formatDateTimeIST(value: string | number | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = getPartMap(istDateTimePartsFormatter.formatToParts(date));
  const period = (parts.dayPeriod ?? '').toUpperCase();
  return `${parts.day}/${parts.month}/${parts.year}, ${parts.hour}:${parts.minute}${period ? ` ${period}` : ''}`;
}

/**
 * Formats numeric values deterministically across server and browser using en-IN digit grouping.
 */
export function formatNumberIN(value: number): string {
  return numberFormatterIN.format(value);
}
