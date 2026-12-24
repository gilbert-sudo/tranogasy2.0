const MADA_OFFSET_MS = 3 * 3600 * 1000;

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

function getMadaParts(date: Date) {
  const shifted = new Date(date.getTime() + MADA_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    monthIdx: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    hour: String(shifted.getUTCHours()).padStart(2, '0'),
    minute: String(shifted.getUTCMinutes()).padStart(2, '0'),
  };
}

/**
 * Formats a property's publication date as a human-friendly relative age
 * (Aujourd'hui, Hier, Il y a 2 jours, Il y a 1 semaine, Il y a 1 mois, ...)
 * while always preserving the exact publication hour and minute in Madagascar time (UTC+3).
 */
export function formatPublicationDateTime(
  dateString?: string | null,
  options?: { compact?: boolean; fallback?: string },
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

  // Calendar day difference in Madagascar time (UTC+3)
  const todayUtcDay = Date.UTC(today.year, today.monthIdx, today.day);
  const targetUtcDay = Date.UTC(target.year, target.monthIdx, target.day);
  const diffDays = Math.round((todayUtcDay - targetUtcDay) / 86_400_000);

  if (diffDays <= 0) {
    return `${compact ? 'Auj.' : "Aujourd'hui"} à ${timePart}`;
  }

  if (diffDays === 1) {
    return `Hier à ${timePart}`;
  }

  if (diffDays < 7) {
    return compact
      ? `Il y a ${diffDays}j à ${timePart}`
      : `Il y a ${diffDays} jours à ${timePart}`;
  }

  if (diffDays < 28) {
    const weeks = Math.floor(diffDays / 7);
    if (compact) {
      return `Il y a ${weeks} sem. à ${timePart}`;
    }
    return `Il y a ${weeks} ${weeks > 1 ? 'semaines' : 'semaine'} à ${timePart}`;
  }

  if (diffDays < 365) {
    const months = Math.min(11, Math.max(1, Math.floor(diffDays / 30)));
    return `Il y a ${months} mois à ${timePart}`;
  }

  const years = Math.floor(diffDays / 365);
  return `Il y a ${years} ${years > 1 ? 'ans' : 'an'} à ${timePart}`;
}

/**
 * Full human-readable Madagascar publication date & hour for tooltips and audit titles.
 */
export function formatExactPublicationDateTime(dateString?: string | null): string {
  if (!dateString) return '';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '';
  const p = getMadaParts(date);
  return `${p.day} ${LONG_MONTHS_FR[p.monthIdx]} ${p.year} à ${p.hour}:${p.minute}`;
}
