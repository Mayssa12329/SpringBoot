export type StatutAnnonce = 'VERIFICATION_EN_ATTENTE' | 'ACTIVE' | 'CLOTUREE' | 'MASQUEE';

/** Miroir de AnnonceResponse (backend adoptanimal-service). */
export interface Annonce {
  id: number;
  animalId: number;
  puce: string;
  nom: string;
  espece: string;
  ageEstime: number | null;
  localisation: string | null;
  description: string | null;
  photoUrl: string | null;
  refugeId: number;
  statut: StatutAnnonce;
  createdAt: string;
}

export interface CandidatureRequest {
  candidatId: number;
  commentaire?: string;
}

export interface Candidature {
  id: number;
  annonceId: number;
  candidatId: number;
  statut: 'SOUMISE' | 'EN_EXAMEN' | 'ACCEPTEE' | 'REFUSEE';
  commentaire: string | null;
  createdAt: string;
}

/** Miroir de ApiError (backend). */
export interface ApiError {
  timestamp: string;
  status: number;
  error: string;
  message: string;
  details: string[];
  path: string;
}

export interface AnnonceFilters {
  espece?: string;
  localisation?: string;
  ageMax?: number;
}

export type StatutCandidature = 'SOUMISE' | 'EN_EXAMEN' | 'ACCEPTEE' | 'REFUSEE';

export type StatutRencontre = 'PLANIFIEE' | 'EFFECTUEE' | 'ANNULEE';

export interface RencontreInfo {
  id: number;
  candidatureId: number;
  dateRencontre: string;
  statut: StatutRencontre;
}

export interface HistoriqueItem {
  id: number;
  decision: string;
  motif: string | null;
  createdAt: string;
}

/** Miroir de SuiviCandidatureResponse (backend) : candidature + annonce + rencontre + historique. */
export interface SuiviCandidature {
  id: number;
  annonceId: number;
  annonceNom: string | null;
  annonceEspece: string | null;
  annoncePhotoUrl: string | null;
  candidatId: number;
  statut: StatutCandidature;
  commentaire: string | null;
  createdAt: string;
  rencontre: RencontreInfo | null;
  historique: HistoriqueItem[];
}
