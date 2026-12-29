import type { Lang } from './types';

function localeFor(lang: Lang): string {
  return lang === 'ta' ? 'ta-IN' : 'en-IN';
}

export function formatNumber(value: number | null | undefined, lang: Lang, maxDigits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat(localeFor(lang), {
    maximumFractionDigits: maxDigits,
  }).format(value);
}

export function formatDate(iso: string | null | undefined, lang: Lang): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(localeFor(lang), {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(d);
}

export function formatDateTime(iso: string | null | undefined, lang: Lang): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(localeFor(lang), {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function unitLabel(unit: 'mcm' | 'mcft' | 'mm' | 'm_bgl' | 'sqkm' | 'pct', lang: Lang): string {
  const map: Record<typeof unit, { en: string; ta: string }> = {
    mcm: { en: 'MCM', ta: 'மி.க.மீ' },
    mcft: { en: 'mcft', ta: 'மி.க.அடி' },
    mm: { en: 'mm', ta: 'மி.மீ' },
    m_bgl: { en: 'm bgl', ta: 'மீ (ஆழம்)' },
    sqkm: { en: 'km²', ta: 'ச.கி.மீ' },
    pct: { en: '%', ta: '%' },
  };
  return map[unit][lang];
}
