// Flo-style day-logging categories. Static content — edit freely.
// A "none"-type tag (exclusive: true) is mutually exclusive with the rest of
// its category. `single: true` categories behave like radio buttons.

export interface TagDef {
  id: string;
  label: string;
  icon: string;
  /** Selecting clears every other tag in the category (and vice versa). */
  exclusive?: boolean;
}

export interface CategoryDef {
  id: string;
  title: string;
  /** Single-select category (radio behaviour). */
  single?: boolean;
  tags: TagDef[];
}

export const CATEGORIES: CategoryDef[] = [
  {
    id: 'sex',
    title: 'Sex and sex drive',
    tags: [
      { id: 'none', label: "Didn't have sex", icon: '🚫', exclusive: true },
      { id: 'protected', label: 'Protected sex', icon: '🛡️' },
      { id: 'unprotected', label: 'Unprotected sex', icon: '⚠️' },
      { id: 'oral', label: 'Oral sex', icon: '💋' },
      { id: 'anal', label: 'Anal sex', icon: '🍑' },
      { id: 'masturbation', label: 'Masturbation', icon: '✋' },
      { id: 'sensual_touch', label: 'Sensual touch', icon: '🤗' },
      { id: 'sex_toys', label: 'Sex toys', icon: '🧸' },
      { id: 'orgasm', label: 'Orgasm', icon: '✨' },
      { id: 'no_orgasm', label: "Couldn't orgasm", icon: '🌧️' },
      { id: 'high_drive', label: 'High sex drive', icon: '🔥' },
      { id: 'neutral_drive', label: 'Neutral sex drive', icon: '😐' },
      { id: 'low_drive', label: 'Low sex drive', icon: '🧊' },
    ],
  },
  {
    id: 'mood',
    title: 'Mood',
    tags: [
      { id: 'calm', label: 'Calm', icon: '😌' },
      { id: 'happy', label: 'Happy', icon: '😊' },
      { id: 'energetic', label: 'Energetic', icon: '⚡' },
      { id: 'frisky', label: 'Frisky', icon: '😏' },
      { id: 'mood_swings', label: 'Mood swings', icon: '🎭' },
      { id: 'irritated', label: 'Irritated', icon: '😤' },
      { id: 'sad', label: 'Sad', icon: '😢' },
      { id: 'anxious', label: 'Anxious', icon: '😰' },
      { id: 'depressed', label: 'Depressed', icon: '🌧️' },
      { id: 'guilty', label: 'Guilty', icon: '😔' },
      { id: 'obsessive_thoughts', label: 'Obsessive thoughts', icon: '🌀' },
      { id: 'low_energy', label: 'Very low energy', icon: '🪫' },
      { id: 'apathetic', label: 'Apathetic', icon: '😶' },
      { id: 'confused', label: 'Confused', icon: '😕' },
      { id: 'self_critical', label: 'Self-critical', icon: '🪞' },
    ],
  },
  {
    id: 'symptoms',
    title: 'Symptoms',
    tags: [
      { id: 'fine', label: 'Everything is fine', icon: '🌈', exclusive: true },
      { id: 'cramps', label: 'Cramps', icon: '💢' },
      { id: 'tender_breasts', label: 'Tender breasts', icon: '🤲' },
      { id: 'headache', label: 'Headache', icon: '🤕' },
      { id: 'acne', label: 'Acne', icon: '😖' },
      { id: 'backache', label: 'Backache', icon: '🦴' },
      { id: 'fatigue', label: 'Fatigue', icon: '😴' },
      { id: 'cravings', label: 'Cravings', icon: '🍫' },
      { id: 'insomnia', label: 'Insomnia', icon: '🌙' },
      { id: 'abdominal_pain', label: 'Abdominal pain', icon: '😣' },
      { id: 'vaginal_itching', label: 'Vaginal itching', icon: '🩺' },
      { id: 'vaginal_dryness', label: 'Vaginal dryness', icon: '🩺' },
      { id: 'hot_flashes', label: 'Hot flashes', icon: '🔥' },
      { id: 'night_sweats', label: 'Night sweats', icon: '💦' },
      { id: 'joint_pain', label: 'Joint pain', icon: '🦵' },
      { id: 'brain_fog', label: 'Brain fog', icon: '🌫️' },
      { id: 'dry_skin', label: 'Dry skin', icon: '🧴' },
      { id: 'dry_eyes', label: 'Dry eyes', icon: '👁️' },
    ],
  },
  {
    id: 'discharge',
    title: 'Vaginal discharge',
    tags: [
      { id: 'none', label: 'No discharge', icon: '🚫', exclusive: true },
      { id: 'creamy', label: 'Creamy', icon: '🍦' },
      { id: 'watery', label: 'Watery', icon: '💧' },
      { id: 'sticky', label: 'Sticky', icon: '🍯' },
      { id: 'egg_white', label: 'Egg white', icon: '🥚' },
      { id: 'spotting', label: 'Spotting', icon: '🔴' },
      { id: 'unusual', label: 'Unusual', icon: '❓' },
      { id: 'clumpy_white', label: 'Clumpy white', icon: '🧀' },
      { id: 'gray', label: 'Gray', icon: '🩶' },
    ],
  },
  {
    id: 'digestion',
    title: 'Digestion and stool',
    tags: [
      { id: 'nausea', label: 'Nausea', icon: '🤢' },
      { id: 'bloating', label: 'Bloating', icon: '🎈' },
      { id: 'constipation', label: 'Constipation', icon: '🪨' },
      { id: 'diarrhea', label: 'Diarrhea', icon: '💨' },
    ],
  },
  {
    id: 'pregnancy_test',
    title: 'Pregnancy test',
    single: true,
    tags: [
      { id: 'none', label: "Didn't take tests", icon: '🚫', exclusive: true },
      { id: 'positive', label: 'Positive', icon: '➕' },
      { id: 'negative', label: 'Negative', icon: '➖' },
      { id: 'faint_line', label: 'Faint line', icon: '👀' },
    ],
  },
  {
    id: 'ovulation_test',
    title: 'Ovulation test',
    single: true,
    tags: [
      { id: 'none', label: "Didn't take tests", icon: '🚫', exclusive: true },
      { id: 'positive', label: 'Positive', icon: '➕' },
      { id: 'negative', label: 'Negative', icon: '➖' },
      { id: 'my_method', label: 'My method', icon: '🌡️' },
    ],
  },
  {
    id: 'other',
    title: 'Other',
    tags: [
      { id: 'travel', label: 'Travel', icon: '✈️' },
      { id: 'stress', label: 'Stress', icon: '😫' },
      { id: 'meditation', label: 'Meditation', icon: '🧘' },
      { id: 'journaling', label: 'Journaling', icon: '📓' },
      { id: 'kegel', label: 'Kegel exercises', icon: '💪' },
      { id: 'breathing', label: 'Breathing exercises', icon: '🌬️' },
      { id: 'illness', label: 'Disease or injury', icon: '🤒' },
      { id: 'alcohol', label: 'Alcohol', icon: '🍷' },
    ],
  },
  {
    id: 'exercise',
    title: 'Physical activity',
    tags: [
      { id: 'none', label: "Didn't exercise", icon: '🚫', exclusive: true },
      { id: 'yoga', label: 'Yoga', icon: '🧘' },
      { id: 'gym', label: 'Gym', icon: '🏋️' },
      { id: 'aerobics', label: 'Aerobics & dancing', icon: '💃' },
      { id: 'swimming', label: 'Swimming', icon: '🏊' },
      { id: 'team_sports', label: 'Team sports', icon: '🏐' },
      { id: 'running', label: 'Running', icon: '🏃' },
      { id: 'cycling', label: 'Cycling', icon: '🚴' },
      { id: 'walking', label: 'Walking', icon: '🚶' },
    ],
  },
];

export const categoryById = new Map(CATEGORIES.map((c) => [c.id, c]));

export function tagLabel(catId: string, tagId: string): string {
  const t = categoryById.get(catId)?.tags.find((x) => x.id === tagId);
  return t?.label ?? tagId.replace(/_/g, ' ');
}

/** Resolve order/hidden prefs into the visible, ordered category list.
 * Unknown categories (added later to CATEGORIES) append at the end. */
export function orderedCategories(prefs: {
  order?: string[];
  hidden?: string[];
}): CategoryDef[] {
  const order = prefs.order ?? [];
  const hidden = new Set(prefs.hidden ?? []);
  const known = new Set(CATEGORIES.map((c) => c.id));
  const ids = [
    ...order.filter((id) => known.has(id)),
    ...CATEGORIES.map((c) => c.id).filter((id) => !order.includes(id)),
  ];
  return ids
    .map((id) => categoryById.get(id)!)
    .filter((c) => !hidden.has(c.id));
}
