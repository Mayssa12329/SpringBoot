const SPECIES_LABELS: Record<string, string> = {
  CHIEN: 'Chien',
  DOG: 'Chien',
  CHAT: 'Chat',
  CAT: 'Chat',
  LAPIN: 'Lapin',
  RABBIT: 'Lapin',
  NAC: 'NAC',
  RONGEUR: 'Rongeur',
  RODENT: 'Rongeur',
  OISEAU: 'Oiseau',
  BIRD: 'Oiseau',
  AUTRE: 'Autre',
  OTHER: 'Autre'
};

export function formatSpeciesLabel(value: string | null | undefined): string {
  const species = (value || '').trim();
  if (!species) return 'Espèce inconnue';

  const normalized = species.toUpperCase();
  return SPECIES_LABELS[normalized] || species.charAt(0).toUpperCase() + species.slice(1).toLowerCase();
}

const ROLE_LABELS: Record<string, string> = {
  ADMIN: 'Administrateur',
  ADMINISTRATEUR: 'Administrateur',
  PHARMACIEN: 'Pharmacien',
  PHARMACIST: 'Pharmacien',
  PET_OWNER: 'Propriétaire',
  USER: 'Propriétaire',
  UTILISATEUR: 'Propriétaire',
  VETERINARIAN: 'Vétérinaire',
  VETERINAIRE: 'Vétérinaire',
  RESCUER: 'Secouriste',
  SAUVETEUR: 'Secouriste',
};

export function formatRoleLabel(value: string | null | undefined): string {
  const role = (value || '').trim();
  if (!role) return 'Rôle inconnu';

  const normalized = role.toUpperCase().replace(/[\s-]+/g, '_');
  return ROLE_LABELS[normalized] || role.charAt(0).toUpperCase() + role.slice(1).toLowerCase();
}
