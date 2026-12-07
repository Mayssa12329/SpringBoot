export const KNOWN_SPECIES = ['chien', 'chat', 'lapin'] as const;

const LABELS: Record<string, { label: string; emoji: string }> = {
  chien: { label: 'Chien', emoji: '🐶' },
  chat: { label: 'Chat', emoji: '🐱' },
  lapin: { label: 'Lapin', emoji: '🐰' }
};

export function speciesInfo(espece: string): { label: string; emoji: string } {
  const normalized = espece.trim().toLowerCase();
  return LABELS[normalized] ?? {
    label: normalized ? normalized.charAt(0).toUpperCase() + normalized.slice(1) : 'Animal',
    emoji: '🐾'
  };
}

export function formatAge(age: number | null): string {
  if (age == null) return 'Âge inconnu';
  if (age < 1) return 'Moins d’un an';
  return age === 1 ? '1 an' : `${age} ans`;
}
