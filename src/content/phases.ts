// Friendly phase descriptions for the "what to expect" card (FR-5).
// Edit freely — this is static content, not logic.

import type { Phase } from '@shared/prediction.ts';

export interface PhaseInfo {
  title: string;
  text: string;
  tips: string[];
}

export const PHASE_INFO: Record<Phase, PhaseInfo> = {
  menstrual: {
    title: 'Period days',
    text: 'Your period is here. Cramps, low energy and feeling a bit flat are all normal — be extra kind to yourself these days.',
    tips: [
      'A warm pack on your belly can ease cramps.',
      'Rest is productive too — nap if you need it.',
      'Water and a little iron-rich food help you feel less drained.',
    ],
  },
  follicular: {
    title: 'Fresh start',
    text: 'Energy usually climbs after your period. Many people feel lighter, sharper and more social in these days.',
    tips: [
      'Great time for plans, exercise or tricky tasks.',
      'Enjoy the energy — no need to overdo it.',
    ],
  },
  fertile: {
    title: 'Fertile window',
    text: 'These are the blue days — the most fertile part of the cycle. You might notice more energy or a higher mood. Ovulation is around the middle of this window.',
    tips: [
      'If avoiding pregnancy, be extra careful now.',
      'Hydrate and get good sleep — hormones are busy.',
    ],
  },
  luteal: {
    title: 'Winding down',
    text: 'The luteal phase runs up to your next period. Appetite can rise and energy slowly dips; bloating or mood swings may appear later on.',
    tips: [
      'Cozy food, gentle movement, early nights.',
      'Snack cravings are normal — a little goes a long way.',
      'Wind-down time helps if sleep gets restless.',
    ],
  },
};
