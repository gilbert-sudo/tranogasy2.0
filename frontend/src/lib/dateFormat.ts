const MADA_OFFSET_MS = 3 * 3600 * 1000;

const SHORT_MONTHS_FR = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];

const LONG_MONTHS_FR = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

const WEEKDAYS_FR = [
  'dimanche',
  'lundi',
  'mardi',
  'mercredi',
  'jeudi',
  'vendredi',
  'samedi',
];

function getMadaParts(date: Date) {
  const shifted = new Date(date.getTime() + MADA_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    monthIdx: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    weekdayIdx: shifted.getUTCDay(),
    hour: String(shifted.getUTCHours()).padStart(2, '0'),
    minute: String(shifted.getUTCMinutes()).padStart(2, '0'),
  };
}

function applyCasing(text: string, lowercase?: boolean): string {
  if (!lowercase || !text) return text;
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/**
 * Formats a property's publication date as a human-friendly relative age
 * (Aujourd'hui, Hier, Il y a 2 jours, Il y a 1 semaine, Il y a 1 mois, ...)
 * while always preserving the exact publication hour and minute in Madagascar time (UTC+3).
 */
export function formatPublicationDateTime(
  dateString?: string | null,
  options?: { compact?: boolean; fallback?: string; lowercase?: boolean },
): string {
  const fallback = options?.fallback ?? 'Nouveau';
  if (!dateString) return fallback;

  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return fallback;

  const target = getMadaParts(date);
  const now = new Date();
  const today = getMadaParts(now);
  const timePart = `${target.hour}:${target.minute}`;
  const compact = Boolean(options?.compact);
  const lowercase = Boolean(options?.lowercase);

  // Calendar day difference in Madagascar time (UTC+3)
  const todayUtcDay = Date.UTC(today.year, today.monthIdx, today.day);
  const targetUtcDay = Date.UTC(target.year, target.monthIdx, target.day);
  const diffDays = Math.round((todayUtcDay - targetUtcDay) / 86_400_000);

  if (diffDays <= 0) {
    return applyCasing(`${compact ? 'Auj.' : "Aujourd'hui"} à ${timePart}`, lowercase);
  }

  if (diffDays === 1) {
    return applyCasing(`Hier à ${timePart}`, lowercase);
  }

  if (diffDays < 7) {
    return applyCasing(
      compact
        ? `Il y a ${diffDays}j à ${timePart}`
        : `Il y a ${diffDays} jours à ${timePart}`,
      lowercase,
    );
  }

  if (diffDays < 28) {
    const weeks = Math.floor(diffDays / 7);
    if (compact) {
      return applyCasing(`Il y a ${weeks} sem. à ${timePart}`, lowercase);
    }
    return applyCasing(
      `Il y a ${weeks} ${weeks > 1 ? 'semaines' : 'semaine'} à ${timePart}`,
      lowercase,
    );
  }

  if (diffDays < 365) {
    const months = Math.min(11, Math.max(1, Math.floor(diffDays / 30)));
    return applyCasing(`Il y a ${months} mois à ${timePart}`, lowercase);
  }

  const years = Math.floor(diffDays / 365);
  return applyCasing(
    `Il y a ${years} ${years > 1 ? 'ans' : 'an'} à ${timePart}`,
    lowercase,
  );
}

/**
 * Formats the Madagascar calendar date (without repeating the hour), e.g. "24 déc. 2026".
 */
export function formatExactPublicationDate(
  dateString?: string | null,
  options?: { shortMonth?: boolean; includeWeekday?: boolean },
): string {
  if (!dateString) return '';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '';
  const p = getMadaParts(date);
  const month = options?.shortMonth
    ? SHORT_MONTHS_FR[p.monthIdx]
    : LONG_MONTHS_FR[p.monthIdx];
  const prefix = options?.includeWeekday ? `${WEEKDAYS_FR[p.weekdayIdx]} ` : '';
  return `${prefix}${p.day} ${month} ${p.year}`;
}

/**
 * Full human-readable Madagascar publication date & hour for tooltips and audit titles.
 */
export function formatExactPublicationDateTime(
  dateString?: string | null,
  options?: { includeWeekday?: boolean },
): string {
  if (!dateString) return '';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '';
  const p = getMadaParts(date);
  const prefix = options?.includeWeekday ? `${WEEKDAYS_FR[p.weekdayIdx]} ` : '';
  return `${prefix}${p.day} ${LONG_MONTHS_FR[p.monthIdx]} ${p.year} à ${p.hour}:${p.minute}`;
}
