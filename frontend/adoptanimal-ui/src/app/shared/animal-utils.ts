export const KNOWN_SPECIES = ['chien', 'chat', 'lapin'] as const;

const LABELS: Record<string, { label: string; emoji: string }> = {
  chien: { label: 'Dog', emoji: '🐶' },
  chat: { label: 'Cat', emoji: '🐱' },
  lapin: { label: 'Rabbit', emoji: '🐰' }
};

export function speciesInfo(espece: string): { label: string; emoji: string } {
  return LABELS[espece.trim().toLowerCase()] ?? { label: espece, emoji: '🐾' };
}

export function formatAge(age: number | null): string {
  if (age == null) return 'Age unknown';
  if (age < 1) return '< 1 year';
  return age === 1 ? '1 year' : `${age} years`;
}
