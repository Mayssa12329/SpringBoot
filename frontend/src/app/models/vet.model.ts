export type ConsultationType =
  | 'GENERAL' | 'SURGERY' | 'DERMATOLOGY'
  | 'CARDIOLOGY' | 'ORTHOPEDICS' | 'OPHTHALMOLOGY'
  | 'DENTISTRY' | 'EMERGENCY';

export interface Vet {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  clinicName?: string;
  address?: string;
  city?: string;
  latitude?: number;
  longitude?: number;
  consultationType?: ConsultationType;
  active: boolean;
  /** True when this veterinarian has an active profile in vetbooking_db.public.vets */
  hasBookingProfile?: boolean;
  rating?: number;
  avatarUrl?: string;
}

/** Profil vétérinaire issu de auth-service (PostgreSQL) — utilisé pour résoudre l'avatar de profil. */
export interface VetProfile {
  id: number;
  email: string;
  nom: string;
  prenom: string;
  avatarUrl?: string;
}
