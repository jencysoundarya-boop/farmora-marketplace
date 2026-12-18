'use client';

import type { BadgeTone } from '@/lib/format';

const TONE_CLASSES: Record<BadgeTone, string> = {
  forest: 'bg-forest-green text-white border-forest-green',
  sage: 'bg-sage-green text-forest-green border-primary-green/25',
  gold: 'bg-accent-gold/25 text-dark-text border-accent-gold',
  danger: 'bg-red-100 text-red-900 border-red-300',
  neutral: 'bg-light-bg text-dark-text/80 border-dark-text/15',
};

export function Badge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: BadgeTone;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-wide ${TONE_CLASSES[tone]}`}
    >
      {label}
    </span>
  );
}
