export type UserRole = 'UTILISATEUR' | 'VETERINAIRE' | 'ADMINISTRATEUR' | 'PHARMACIE';
export type ProfessionalValidationStatus = 'NON_REQUISE' | 'EN_ATTENTE' | 'APPROUVEE' | 'REFUSEE';

export interface User {
  id?: number;
  nom: string;
  prenom: string;
  email: string;
  telephone: string;
  adresse?: string;
  avatarUrl?: string;
  role: UserRole;
  demandeVeterinaire?: boolean;
  diplomeUrl?: string;
  roleDemande?: 'VETERINAIRE' | 'PHARMACIE' | null;
  statutValidationProfessionnelle?: ProfessionalValidationStatus | null;
  justificatifProfessionnelUrl?: string | null;
}

export interface LoginResponse {
  id: number;
  token: string;
  email: string;
  role: UserRole;
  nom: string;
  prenom: string;
  name?: string;
  firstName?: string;
  lastName?: string;
  telephone?: string;
  adresse?: string;
  avatarUrl?: string;
  demandeVeterinaire: boolean;
  diplomeUrl?: string;
  roleDemande?: 'VETERINAIRE' | 'PHARMACIE' | null;
  statutValidationProfessionnelle?: ProfessionalValidationStatus | null;
  justificatifProfessionnelUrl?: string | null;
}

export interface UserProfile {
  id?: string | number;
  name: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  role?: string;
  avatarUrl?: string;
  token?: string;
}

export interface AppNotification {
  id: number;
  userId: number;
  titre: string;
  message: string;
  type: 'RENDEZ_VOUS' | 'VACCINATION' | 'ADOPTION' | 'URGENCE' | 'PHARMACIE' | 'ADMIN' | string;
  lu: boolean;
  dateCreation: string;
}
