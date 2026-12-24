'use client';

import React from 'react';
import { Clock } from 'lucide-react';
import {
  formatExactPublicationDate,
  formatExactPublicationDateTime,
  formatPublicationDateTime,
} from '@/lib/dateFormat';

interface PropertyPublishedDateProps {
  createdAt?: string | null;
  refreshedAt?: string | null;
  isExpired?: boolean;
  className?: string;
}

/**
 * Pure, borderless editorial metadata line displaying when a listing was published.
 * Aligns directly beneath the property location so users see both relative age
 * and exact calendar date immediately above the fold on mobile and desktop.
 */
export default function PropertyPublishedDate({
  createdAt,
  refreshedAt,
  isExpired = false,
  className = '',
}: PropertyPublishedDateProps) {
  if (!createdAt) return null;

  const parsedCreated = new Date(createdAt);
  if (Number.isNaN(parsedCreated.getTime())) return null;

  const relativeLabel = formatPublicationDateTime(createdAt, {
    lowercase: true,
    fallback: '',
  });
  const shortCalendarDate = formatExactPublicationDate(createdAt, {
    shortMonth: true,
  });
  const fullDateTime = formatExactPublicationDateTime(createdAt, {
    includeWeekday: true,
  });

  if (!relativeLabel || !fullDateTime) return null;

  let refreshedLabel = '';
  if (refreshedAt) {
    const parsedRefreshed = new Date(refreshedAt);
    if (
      !Number.isNaN(parsedRefreshed.getTime()) &&
      parsedRefreshed.getTime() > parsedCreated.getTime() + 60_000
    ) {
      refreshedLabel = formatExactPublicationDate(refreshedAt, {
        shortMonth: true,
      });
    }
  }

  return (
    <div
      title={`Publiée le ${fullDateTime} (heure de Madagascar)`}
      className={`flex items-start gap-2 ${className}`}
    >
      <span
        aria-hidden="true"
        className="flex h-5 w-4.5 shrink-0 items-center justify-center"
      >
        <Clock
          className={`h-4 w-4 ${
            isExpired
              ? 'text-amber-600 dark:text-amber-400'
              : 'text-brand-green'
          }`}
        />
      </span>
      <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-[13px] sm:text-sm leading-snug">
        <time
          dateTime={parsedCreated.toISOString()}
          className={
            isExpired
              ? 'font-semibold text-amber-800 dark:text-amber-300'
              : 'font-semibold text-zinc-700 dark:text-zinc-200'
          }
          suppressHydrationWarning
        >
          Publiée {relativeLabel}
        </time>
        {shortCalendarDate && (
          <>
            <span
              aria-hidden="true"
              className="text-zinc-400 dark:text-zinc-500"
            >
              •
            </span>
            <span className="font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
              {shortCalendarDate}
            </span>
          </>
        )}
        {refreshedLabel && (
          <>
            <span
              aria-hidden="true"
              className="text-zinc-400 dark:text-zinc-500"
            >
              •
            </span>
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Actualisée le {refreshedLabel}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
