import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, tap, catchError, of, throwError, finalize, map } from 'rxjs';
import { Animal, AnimalResponse, CreateAnimalRequest, Species } from '../models/animal.model';
import {
  MedicalRecord,
  Vaccination,
  AddConsultationRequest,
  AddVaccinationRequest,
  MedicalHistoryResponse,
  MedicalEligibilityResponse
} from '../models/medical-record.model';
import { VetAuthorization, GrantAccessRequest } from '../models/vet-authorization.model';
import { AuthService } from './auth.service';

export interface Medication {
  id: number;
  animalId: number;
  name: string;
  dosage: string;
  startDate: string;
  nextDoseDate?: string | null;
  status: string;
  veterinarianName?: string;
}

@Injectable({
  providedIn: 'root'
})
export class PetPassService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);

  // Endpoint réel du backend Spring Boot Medivet
  private readonly baseUrl = '/api/v1/animals';

  // État réactif par Signals (Données 100% réelles issues de PostgreSQL)
  readonly animals = signal<Animal[]>([]);
  readonly selectedAnimal = signal<Animal | null>(null);
  // Demande d'ouverture directe du formulaire d'édition de l'animal sélectionné (ex. depuis une carte d'accueil)
  readonly pendingEdit = signal<boolean>(false);
  readonly currentHistory = signal<MedicalHistoryResponse | null>(null);
  readonly currentMedications = signal<Medication[]>([]);
  readonly allHistories = signal<Map<number, MedicalHistoryResponse>>(new Map());
  readonly allVaccinations = signal<Map<number, any[]>>(new Map());
  readonly allMedicalRecords = signal<Map<number, any[]>>(new Map());
  readonly currentAuthorizations = signal<VetAuthorization[]>([]);
  readonly currentEligibility = signal<MedicalEligibilityResponse | null>(null);
  readonly activeSubTab = signal<'overview' | 'vaccinations' | 'records' | 'authorizations' | 'eligibility'>('overview');
  readonly isLoading = signal<boolean>(false);
  readonly error = signal<string | null>(null);

  constructor() {
    // Chargement différé - ne charge les animaux QUE si l'utilisateur est authentifié
    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('medivet_token');
      if (token) {
        // Chargement asynchrone après initialisation du composant
        setTimeout(() => {
          if (this.animals().length === 0 && !this.isLoading()) {
            this.loadAnimals();
          }
        }, 100);
      }
    }
  }

  /**
   * Construit dynamiquement les headers avec l'identifiant de l'utilisateur connecté
   */
  private getHeaders(customUserId?: number): HttpHeaders {
    const current = this.authService.currentUser();
    const userId = customUserId ?? current?.id;
    const role = this.authService.userRole();
    const email = this.authService.userEmail();
    const token = this.authService.token() || localStorage.getItem('medivet_token') || localStorage.getItem('auth_token') || '';
    let headers = new HttpHeaders({
      'Content-Type': 'application/json'
    });
    if (userId != null) {
      headers = headers.set('X-User-Id', String(userId));
    }
    if (role) {
      headers = headers.set('X-User-Role', String(role));
    }
    if (email) {
      headers = headers.set('X-User-Email', String(email));
    }
    if (token) {
      headers = headers.set('Authorization', `Bearer ${token}`);
    }
    return headers;
  }

  private mapApiAnimal(a: any, fallbackOwnerId: number = 0): Animal {
    let cleanPhoto = a.photoUrl || '';
    let parsedGender: 'M' | 'F' = a.gender ? (String(a.gender).toUpperCase() === 'F' ? 'F' : 'M') : 'M';
    const parsedWeight: number = a.weight ?? a.weightKg ?? 0;

    if (cleanPhoto.includes('#gender=')) {
      const hashParts = cleanPhoto.split('#gender=');
      cleanPhoto = hashParts[0];
      parsedGender = hashParts[1].toUpperCase() === 'M' ? 'M' : 'F';
    }
    cleanPhoto = cleanPhoto.trim();
    if (/^data:(application\/octet-stream|);base64,/i.test(cleanPhoto)) {
      const b64 = (cleanPhoto.split(',')[1] || '').replace(/\s/g, '');
      const mime = b64.startsWith('iVBOR') ? 'image/png' : b64.startsWith('R0lGOD') ? 'image/gif' : b64.startsWith('UklGR') ? 'image/webp' : 'image/jpeg';
      cleanPhoto = `data:${mime};base64,${b64}`;
    } else if (/^[A-Za-z0-9+/=\r\n]+$/.test(cleanPhoto) && cleanPhoto.length > 128) {
      const b64 = cleanPhoto.replace(/\s/g, '');
      const mime = b64.startsWith('iVBOR') ? 'image/png' : b64.startsWith('R0lGOD') ? 'image/gif' : b64.startsWith('UklGR') ? 'image/webp' : 'image/jpeg';
      cleanPhoto = `data:${mime};base64,${b64}`;
    }

    if (!cleanPhoto) {
      if (a.species === 'CHIEN') {
        cleanPhoto = 'assets/images/buddy-avatar.png';
      } else if (a.species === 'RONGEUR' || a.species === 'NAC') {
        cleanPhoto = 'assets/images/milo-avatar.png';
      } else {
        cleanPhoto = 'assets/images/luna-pet-avatar.png';
      }
    }

    return {
      id: a.id,
      ownerId: a.ownerId || fallbackOwnerId,
      name: a.name,
      species: a.species,
      breed: a.breed || '',
      birthDate: a.birthDate,
      microchipNumber: a.microchipId || a.microchipNumber || '',
      microchipStatus: (a.microchipStatus || '') as any,
      photoUrl: cleanPhoto,
      weightKg: parsedWeight,
      gender: parsedGender,
      isEligibleForAdoption: a.isEligibleForAdoption ?? a.eligibleForAdoption ?? false,
      description: a.description || '',
      isSterilized: a.isSterilized ?? undefined,
      vaccinationStatus: a.vaccinationStatus || '',
      declaredVaccines: a.declaredVaccines || '',
      healthStatus: a.healthStatus || '',
      healthConditions: a.healthConditions || '',
      allergies: a.allergies || '',
      currentMedications: a.currentMedications || '',
      additionalNotes: a.additionalNotes || ''
    };
  }

  /**
   * US08 : Charger la liste réelle des animaux de l'utilisateur depuis PostgreSQL
   */
  loadAnimals(): void {
    this.isLoading.set(true);
    this.error.set(null);
    const current = this.authService.currentUser();
    const userId = current?.id;
    if (userId == null) {
      this.animals.set([]);
      this.selectedAnimal.set(null as any);
      this.currentHistory.set(null);
      this.currentMedications.set([]);
      this.allHistories.set(new Map());
      this.allVaccinations.set(new Map());
      this.allMedicalRecords.set(new Map());
      this.isLoading.set(false);
      return;
    }

    this.http.get<any[]>(`${this.baseUrl}/my-pets?ownerId=${userId}`, { headers: this.getHeaders(userId) })
      .pipe(
        catchError((err) => {
          console.warn('Backend /my-pets failed, falling back to port 8082:', err);
          return this.http.get<any[]>(`/api/v1/animals/my-pets?ownerId=${userId}`, { headers: this.getHeaders(userId) });
        }),
        catchError((finalErr) => {
          console.error('Erreur chargement animaux réels depuis PostgreSQL:', finalErr);
          return of([]);
        })
      )
      .subscribe({
        next: (data) => {
          const mapped: Animal[] = (data || []).map((a: any) => this.mapApiAnimal(a, userId));

          // Uniquement les animaux réels de PostgreSQL (aucun mock)
          this.animals.set(mapped);
          this.isLoading.set(false);
          this.loadAllHistories(mapped);

          const currentSel = this.selectedAnimal();
          const stillExists = currentSel ? mapped.find(a => a.id === currentSel.id) : null;
          const isVet = (this.authService.userRole() || '').toUpperCase() === 'VETERINAIRE';
          if (stillExists) {
            this.selectAnimal(stillExists);
          } else if (mapped.length > 0) {
            this.selectAnimal(mapped[0]);
          } else if (!(isVet && currentSel && currentSel.id > 0)) {
            this.selectedAnimal.set(null as any);
            this.currentHistory.set(null);
            this.currentMedications.set([]);
          }
        },
        error: (err) => {
          console.error('Erreur chargement animaux réels:', err);
          this.animals.set([]);
          this.selectedAnimal.set(null as any);
          this.isLoading.set(false);
        }
      });
  }

  /**
   * Recharge un animal précis depuis PostgreSQL et met à jour selectedAnimal
   * (utile pour le vétérinaire et le propriétaire afin d'avoir les détails médicaux à jour).
   */
  refreshAnimalById(animalId: number): Observable<Animal> {
    const headers = this.getHeaders();
    return this.http.get<any>(`${this.baseUrl}/${animalId}`, { headers }).pipe(
      catchError(() => this.http.get<any>(`/api/v1/animals/${animalId}`, { headers })),
      map(raw => this.mapApiAnimal(raw, raw?.ownerId || 0)),
      tap(mapped => {
        if (this.selectedAnimal()?.id === animalId || !this.selectedAnimal()) {
          this.selectedAnimal.set(mapped);
        }
        const currentList = this.animals();
        if (currentList.some(a => a.id === animalId)) {
          this.animals.set(currentList.map(a => a.id === animalId ? mapped : a));
        }
      })
    );
  }

  /**
   * Sélectionne un animal pour voir son carnet PetPass complet
   */
  selectAnimal(animal: Animal): void {
    const isVet = (this.authService.userRole() || '').toUpperCase() === 'VETERINAIRE';
    this.selectedAnimal.set(animal);
    this.currentHistory.set(null);
    this.currentMedications.set([]);
    this.loadMedicalHistory(animal.id, isVet);
    this.loadMedications(animal.id);
    this.loadAuthorizations(animal.id);
    this.loadEligibility(animal.id);
  }

  /**
   * US07 : Enregistrer un animal avec validation SOAP de la puce électronique
   */
  createAnimal(request: CreateAnimalRequest): Observable<AnimalResponse> {
    this.isLoading.set(true);

    const current = this.authService.currentUser();
    const userId = current?.id;
    if (userId == null) {
      this.isLoading.set(false);
      return throwError(() => new Error('Utilisateur non authentifié'));
    }

    let defaultPhoto = 'assets/images/buddy-avatar.png';
    if (request.species === 'CHAT') {
      defaultPhoto = 'assets/images/luna-pet-avatar.png';
    } else if (request.species === 'RONGEUR' || request.species === 'NAC') {
      defaultPhoto = 'assets/images/milo-avatar.png';
    }
    const basePhoto = (request.photoUrl && request.photoUrl.trim().length > 0)
      ? request.photoUrl.split('#')[0].trim()
      : defaultPhoto;
    const chipNum = request.microchipNumber?.trim() || '';

    const payload = {
      ownerId: userId,
      name: request.name.trim(),
      species: (request.species ? String(request.species).toUpperCase() : '') as Species,
      breed: request.breed?.trim() || '',
      birthDate: request.birthDate || null,
      microchipId: chipNum,
      photoUrl: basePhoto,
      gender: request.gender || '',
      weight: request.weightKg ?? null,
      vaccinationStatus: request.vaccinationStatus || null,
      declaredVaccines: request.declaredVaccines?.trim() || '',
      currentMedications: request.currentMedications?.trim() || '',
      healthConditions: request.healthConditions?.trim() || '',
      allergies: request.allergies?.trim() || '',
      additionalNotes: request.additionalNotes?.trim() || ''
    };

    return this.http.post<AnimalResponse>(this.baseUrl, payload, { headers: this.getHeaders(userId) })
      .pipe(
        tap((created) => {
          const mapped = this.mapApiAnimal(created, userId);
          this.selectedAnimal.set(mapped);
          this.loadAnimals();
        }),
        finalize(() => {
          this.isLoading.set(false);
        })
      );
  }

  /**
   * US08 : Consulter le dossier médical et l'historique complet (Consultations et Vaccins)
   */
  loadMedicalHistory(animalId: number, isVet = false): void {
    this.http.get<MedicalHistoryResponse>(`${this.baseUrl}/${animalId}/medical-history?isVet=${isVet}`, {
      headers: this.getHeaders()
    })
    .pipe(
      catchError(() => {
        return this.http.get<MedicalHistoryResponse>(`/api/v1/animals/${animalId}/medical-history`, { headers: this.getHeaders() });
      })
    )
    .subscribe({
      next: (history) => {
        this.currentHistory.set(history);
        this.allHistories.update(map => {
          const next = new Map(map);
          next.set(animalId, history);
          return next;
        });
      },
      error: (err) => {
        console.error(`Erreur historique médical animal ${animalId}:`, err);
        this.currentHistory.set({
          animalId,
          consultations: [],
          vaccinations: []
        });
      }
    });
  }

  /**
   * Charge l'historique médical, les vaccinations et les consultations réelles depuis PostgreSQL
   */
  loadAllHistories(animals: Animal[]): void {
    if (!animals || animals.length === 0) {
      this.allHistories.set(new Map());
      this.allVaccinations.set(new Map());
      this.allMedicalRecords.set(new Map());
      return;
    }
    animals.forEach(a => {
      // 1. Medical history
      this.http.get<MedicalHistoryResponse>(`${this.baseUrl}/${a.id}/medical-history?isVet=false`, {
        headers: this.getHeaders()
      })
      .pipe(
        catchError(() => {
          return this.http.get<MedicalHistoryResponse>(`/api/v1/animals/${a.id}/medical-history`, { headers: this.getHeaders() });
        }),
        catchError(() => of(null))
      )
      .subscribe({
        next: (hist) => {
          if (hist) {
            this.allHistories.update(map => {
              const next = new Map(map);
              next.set(a.id, hist);
              return next;
            });
          }
        }
      });

      // 2. Vaccinations réelles PostgreSQL
      this.loadAnimalVaccinations(a.id);

      // 3. Consultations / Actes médicaux réels PostgreSQL
      this.loadAnimalMedicalRecords(a.id);
    });
  }

  /**
   * Charge les vaccins réels d'un animal depuis PostgreSQL
   */
  loadAnimalVaccinations(animalId: number): void {
    this.http.get<any[]>(`${this.baseUrl}/${animalId}/vaccinations`, {
      headers: this.getHeaders()
    })
    .pipe(
      catchError(() => this.http.get<any[]>(`/api/v1/animals/${animalId}/vaccinations`, { headers: this.getHeaders() })),
      catchError(() => of([]))
    )
    .subscribe(vacs => {
      this.allVaccinations.update(map => {
        const next = new Map(map);
        next.set(animalId, vacs || []);
        return next;
      });
    });
  }

  /**
   * Charge les actes médicaux et consultations réels d'un animal depuis PostgreSQL
   */
  loadAnimalMedicalRecords(animalId: number): void {
    this.http.get<any[]>(`${this.baseUrl}/${animalId}/medical-records`, {
      headers: this.getHeaders()
    })
    .pipe(
      catchError(() => this.http.get<any[]>(`/api/v1/animals/${animalId}/medical-records`, { headers: this.getHeaders() })),
      catchError(() => of([]))
    )
    .subscribe(recs => {
      this.allMedicalRecords.update(map => {
        const next = new Map(map);
        next.set(animalId, recs || []);
        return next;
      });
    });
  }

  /**
   * Rafraîchir toutes les données réelles
   */
  refreshAll(): void {
    this.loadAnimals();
  }

  /**
   * US09 : Ajouter une consultation médicale dans le dossier réel
   */
  addConsultation(animalId: number, req: AddConsultationRequest): Observable<MedicalRecord> {
    const current = this.authService.currentUser();
    const payload = {
      diagnosis: req.diagnosis.trim(),
      treatment: req.treatment ? req.treatment.trim() : '',
      notes: req.notes,
      consultationDate: req.consultationDate || new Date().toISOString(),
      veterinarianName: current ? `${current.prenom} ${current.nom}`.trim() : ''
    };

    const vetHeaders = this.getHeaders();

    const isVet = (this.authService.userRole() || '').toUpperCase() === 'VETERINAIRE';
    return this.http.post<MedicalRecord>(`${this.baseUrl}/${animalId}/medical-records`, payload, {
      headers: vetHeaders
    })
    .pipe(
      catchError(() => {
        return this.http.post<MedicalRecord>(`/api/v1/animals/${animalId}/medical-records`, payload, { headers: vetHeaders });
      }),
      tap(() => {
        this.loadMedicalHistory(animalId, isVet);
        this.loadAnimalMedicalRecords(animalId);
      })
    );
  }

  /**
   * US09 : Modifier une consultation / acte médical existant
   */
  updateConsultation(animalId: number, recordId: number, req: AddConsultationRequest): Observable<MedicalRecord> {
    const current = this.authService.currentUser();
    const isVet = (this.authService.userRole() || '').toUpperCase() === 'VETERINAIRE';
    const payload = {
      diagnosis: req.diagnosis.trim(),
      treatment: req.treatment ? req.treatment.trim() : '',
      notes: req.notes || '',
      consultationDate: req.consultationDate || new Date().toISOString(),
      veterinarianName: current ? `${current.prenom} ${current.nom}`.trim() : ''
    };
    const headers = this.getHeaders();
    return this.http.put<MedicalRecord>(`${this.baseUrl}/${animalId}/medical-records/${recordId}`, payload, { headers }).pipe(
      catchError(() => this.http.put<MedicalRecord>(`/api/v1/animals/${animalId}/medical-records/${recordId}`, payload, { headers })),
      tap(() => {
        this.loadMedicalHistory(animalId, isVet);
        this.loadAnimalMedicalRecords(animalId);
      })
    );
  }

  /**
   * US09 : Supprimer un acte médical / consultation
   */
  deleteConsultation(animalId: number, recordId: number): Observable<void> {
    const isVet = (this.authService.userRole() || '').toUpperCase() === 'VETERINAIRE';
    const headers = this.getHeaders();
    return this.http.delete<void>(`${this.baseUrl}/${animalId}/medical-records/${recordId}`, { headers }).pipe(
      catchError(() => this.http.delete<void>(`/api/v1/animals/${animalId}/medical-records/${recordId}`, { headers })),
      tap(() => {
        this.loadMedicalHistory(animalId, isVet);
        this.loadAnimalMedicalRecords(animalId);
      })
    );
  }

  /**
   * US10 : Ajouter une vaccination réelle dans le dossier
   */
  addVaccination(animalId: number, req: AddVaccinationRequest): Observable<Vaccination> {
    const current = this.authService.currentUser();
    const isVet = (this.authService.userRole() || '').toUpperCase() === 'VETERINAIRE';
    const rawName = current ? `${current.prenom} ${current.nom}`.trim() : '';
    const vetName = isVet
      ? (rawName ? (/^dr\.?\s/i.test(rawName) ? rawName : `Dr. ${rawName}`) : 'Vétérinaire')
      : 'Déclaré par le propriétaire';
    const payload = {
      vaccineName: req.vaccineName.trim(),
      batchNumber: req.batchNumber || '',
      dateAdministered: req.injectionDate || req.administeredDate || null,
      nextDueDate: req.nextDueDate || req.nextBoosterDate || null,
      veterinarianName: vetName,
      status: 'À jour'
    };

    const vetHeaders = this.getHeaders();

    return this.http.post<Vaccination>(`${this.baseUrl}/${animalId}/vaccinations`, payload, {
      headers: vetHeaders
    })
    .pipe(
      catchError(() => {
        return this.http.post<Vaccination>(`/api/v1/animals/${animalId}/vaccinations`, payload, { headers: vetHeaders });
      }),
      tap(() => {
        this.loadMedicalHistory(animalId, isVet);
        this.loadAnimalVaccinations(animalId);
      })
    );
  }

  /**
   * US10 : Modifier une vaccination existante
   */
  updateVaccination(animalId: number, vaccinationId: number, req: AddVaccinationRequest): Observable<Vaccination> {
    const current = this.authService.currentUser();
    const isVet = (this.authService.userRole() || '').toUpperCase() === 'VETERINAIRE';
    const rawName = current ? `${current.prenom} ${current.nom}`.trim() : '';
    const vetName = isVet
      ? (rawName ? (/^dr\.?\s/i.test(rawName) ? rawName : `Dr. ${rawName}`) : 'Vétérinaire')
      : 'Déclaré par le propriétaire';
    const payload = {
      vaccineName: req.vaccineName.trim(),
      batchNumber: req.batchNumber || '',
      dateAdministered: req.injectionDate || req.administeredDate || null,
      nextDueDate: req.nextDueDate || req.nextBoosterDate || null,
      veterinarianName: vetName,
      status: 'À jour'
    };
    const headers = this.getHeaders();
    return this.http.put<Vaccination>(`${this.baseUrl}/${animalId}/vaccinations/${vaccinationId}`, payload, { headers }).pipe(
      catchError(() => this.http.put<Vaccination>(`/api/v1/animals/${animalId}/vaccinations/${vaccinationId}`, payload, { headers })),
      tap(() => {
        this.loadMedicalHistory(animalId, isVet);
        this.loadAnimalVaccinations(animalId);
      })
    );
  }

  /**
   * US10 : Supprimer une vaccination
   */
  deleteVaccination(animalId: number, vaccinationId: number): Observable<void> {
    const isVet = (this.authService.userRole() || '').toUpperCase() === 'VETERINAIRE';
    const headers = this.getHeaders();
    return this.http.delete<void>(`${this.baseUrl}/${animalId}/vaccinations/${vaccinationId}`, { headers }).pipe(
      catchError(() => this.http.delete<void>(`/api/v1/animals/${animalId}/vaccinations/${vaccinationId}`, { headers })),
      tap(() => {
        this.loadMedicalHistory(animalId, isVet);
        this.loadAnimalVaccinations(animalId);
      })
    );
  }

  /**
   * US10 : Vérifier l'éligibilité pour l'adoption
   */
  loadEligibility(animalId: number): void {
    const headers = this.getHeaders();
    this.http.get<MedicalEligibilityResponse>(`${this.baseUrl}/${animalId}/eligibility`, { headers })
    .pipe(
      catchError(() => {
        return this.http.get<MedicalEligibilityResponse>(`/api/v1/animals/${animalId}/eligibility`, { headers });
      })
    )
    .subscribe({
      next: (resp) => {
        this.currentEligibility.set(resp);
      },
      error: (err) => {
        console.error(`Erreur éligibilité animal ${animalId}:`, err);
        this.currentEligibility.set({
          animalId,
          eligible: false,
          status: 'NOT_ELIGIBLE',
          reasons: ['Données indisponibles']
        });
      }
    });
  }

  /**
   * US12 : Charger les autorisations vétérinaires d'un animal depuis PostgreSQL
   */
  loadAuthorizations(animalId: number): void {
    this.http.get<VetAuthorization[]>(`${this.baseUrl}/${animalId}/authorizations`, {
      headers: this.getHeaders()
    })
    .pipe(
      catchError(() => {
        return this.http.get<VetAuthorization[]>(`/api/v1/animals/${animalId}/authorizations`, {
          headers: this.getHeaders()
        });
      })
    )
    .subscribe({
      next: (auths) => {
        const todayIso = new Date().toISOString().slice(0, 10);
        const mapped = (auths || []).map((a: any) => {
          const status = String(a.status || '').toUpperCase();
          const revoked = a.isRevoked === true || status.includes('VOQU') || status === 'REVOKED';
          const expiryRaw = a.expiresAt || a.expiryDate || '';
          const expiryDatePart = expiryRaw ? String(expiryRaw).split('T')[0] : '';
          const expired = a.expired === true || (expiryDatePart !== '' && expiryDatePart < todayIso);
          const pending = status === 'PENDING' || status === 'EN_ATTENTE';
          const isActive = a.active !== undefined ? Boolean(a.active) && !expired && !revoked : (!revoked && !expired && !pending);
          return {
            ...a,
            veterinarianEmail: a.veterinarianEmail || '',
            accessScope: (a.accessScope || a.scope || 'FULL_ACCESS') as any,
            grantedAt: a.grantedAt || a.grantedDate || a.createdAt || null,
            expiresAt: expiryRaw || null,
            status: revoked ? 'Révoqué' : (expired ? 'Expiré' : (a.status || 'Actif')),
            isRevoked: revoked,
            expired,
            active: isActive
          };
        });
        this.currentAuthorizations.set(mapped);
      },
      error: (err) => {
        console.error(`Erreur autorisations animal ${animalId}:`, err);
        this.currentAuthorizations.set([]);
      }
    });
  }

  /**
   * US12 : Accorder une autorisation vétérinaire
   */
  grantAccess(animalId: number, req: GrantAccessRequest): Observable<VetAuthorization> {
    const payload = {
      veterinarianId: req.veterinarianId,
      veterinarianName: req.veterinarianName,
      veterinarianEmail: req.veterinarianEmail || '',
      accessScope: req.accessScope || req.scope || 'FULL_ACCESS',
      grantedDate: req.grantedDate || new Date().toISOString().slice(0, 10),
      expiryDate: req.expiresAt ? req.expiresAt.split('T')[0] : null,
      status: req.status || 'Actif'
    };

    return this.http.post<VetAuthorization>(`${this.baseUrl}/${animalId}/authorizations`, payload, {
      headers: this.getHeaders()
    })
    .pipe(
      catchError(() => {
        return this.http.post<VetAuthorization>(`/api/v1/animals/${animalId}/authorizations`, payload, {
          headers: this.getHeaders()
        });
      }),
      tap(() => this.loadAuthorizations(animalId))
    );
  }

  /**
   * US12 : Révoquer l'accès d'un vétérinaire
   */
  revokeAccess(animalId: number, authId: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${animalId}/authorizations/${authId}`, {
      headers: this.getHeaders()
    })
    .pipe(
      catchError(() => {
        return this.http.delete<void>(`/api/v1/animals/${animalId}/authorizations/${authId}`, {
          headers: this.getHeaders()
        });
      }),
      tap(() => this.loadAuthorizations(animalId))
    );
  }

  /**
   * Charge les médicaments réels d'un animal depuis PostgreSQL
   */
  loadMedications(animalId: number): void {
    const headers = this.getHeaders();
    this.http.get<Medication[]>(`${this.baseUrl}/${animalId}/medications`, { headers })
      .pipe(
        catchError(() => this.http.get<Medication[]>(`/api/v1/animals/${animalId}/medications`, { headers })),
        catchError(() => of([]))
      )
      .subscribe({
        next: (meds) => {
          this.currentMedications.set((meds || []).map((m: any) => ({
            ...m,
            name: m.name || m.medicationName || ''
          })));
        },
        error: () => {
          this.currentMedications.set([]);
        }
      });
  }

  /**
   * Enregistre un nouveau médicament dans la base PostgreSQL pour l'animal
   */
  addMedication(animalId: number, med: Partial<Medication>): Observable<Medication> {
    const current = this.authService.currentUser();
    const isVet = (this.authService.userRole() || '').toUpperCase() === 'VETERINAIRE';
    const defaultSource = isVet
      ? (current ? `Dr. ${current.prenom} ${current.nom}`.trim() : 'Vétérinaire')
      : 'Déclaré par le propriétaire';
    const payload = {
      medicationName: med.name,
      dosage: med.dosage,
      startDate: med.startDate,
      nextDoseDate: med.nextDoseDate || null,
      status: med.status || 'En cours',
      veterinarianName: med.veterinarianName?.trim() || defaultSource
    };
    const headers = this.getHeaders();
    return this.http.post<Medication>(`${this.baseUrl}/${animalId}/medications`, payload, { headers })
      .pipe(
        catchError(() => this.http.post<Medication>(`/api/v1/animals/${animalId}/medications`, payload, { headers })),
        tap(() => this.loadMedications(animalId))
      );
  }

  /**
   * Modifier un médicament existant dans PostgreSQL
   */
  updateMedication(animalId: number, medicationId: number, med: Partial<Medication>): Observable<Medication> {
    const current = this.authService.currentUser();
    const isVet = (this.authService.userRole() || '').toUpperCase() === 'VETERINAIRE';
    const defaultSource = isVet
      ? (current ? `Dr. ${current.prenom} ${current.nom}`.trim() : 'Vétérinaire')
      : 'Déclaré par le propriétaire';
    const payload = {
      medicationName: med.name,
      dosage: med.dosage,
      startDate: med.startDate,
      nextDoseDate: med.nextDoseDate || null,
      status: med.status || 'En cours',
      veterinarianName: med.veterinarianName?.trim() || defaultSource
    };
    const headers = this.getHeaders();
    return this.http.put<Medication>(`${this.baseUrl}/${animalId}/medications/${medicationId}`, payload, { headers })
      .pipe(
        catchError(() => this.http.put<Medication>(`/api/v1/animals/${animalId}/medications/${medicationId}`, payload, { headers })),
        tap(() => this.loadMedications(animalId))
      );
  }

  /**
   * Supprimer un médicament dans PostgreSQL
   */
  deleteMedication(animalId: number, medicationId: number): Observable<void> {
    const headers = this.getHeaders();
    return this.http.delete<void>(`${this.baseUrl}/${animalId}/medications/${medicationId}`, { headers })
      .pipe(
        catchError(() => this.http.delete<void>(`/api/v1/animals/${animalId}/medications/${medicationId}`, { headers })),
        tap(() => this.loadMedications(animalId))
      );
  }

  /**
   * Vérifier la disponibilité d'un numéro de puce (GET /api/v1/animals/check-microchip)
   */
  checkMicrochip(microchipId: string): Observable<{ exists: boolean }> {
    const chip = encodeURIComponent((microchipId || '').trim());
    const headers = this.getHeaders();
    return this.http.get<{ exists: boolean }>(`${this.baseUrl}/check-microchip?microchipId=${chip}`, { headers }).pipe(
      catchError(() => this.http.get<{ exists: boolean }>(`/api/v1/animals/check-microchip?microchipId=${chip}`, { headers }))
    );
  }

  /**
   * Met à jour la photo d'un animal et persiste la modification dans la base PostgreSQL
   */
  updateAnimalPhoto(animalId: number, base64Data: string, gender: string = 'F'): Observable<{ success: boolean; photoUrl: string; cleanUrl?: string }> {
    const payload = { base64Data, gender };
    const headers = this.getHeaders();
    return this.http.post<{ success: boolean; photoUrl: string; cleanUrl?: string }>(
      `${this.baseUrl}/${animalId}/photo`,
      payload,
      { headers }
    ).pipe(
      catchError(() => {
        return this.http.post<{ success: boolean; photoUrl: string; cleanUrl?: string }>(
          `/api/v1/animals/${animalId}/photo`,
          payload,
          { headers }
        );
      }),
      tap(res => {
        const clean = res.cleanUrl || res.photoUrl.split('#')[0];
        // Met à jour immédiatement le signal de l'animal sélectionné
        this.selectedAnimal.update(pet => pet ? { ...pet, photoUrl: clean } : pet);
        // Met à jour la liste des animaux
        this.animals.update(list => list.map(a => a.id === animalId ? { ...a, photoUrl: clean } : a));
      })
    );
  }

  /**
   * Met à jour les informations d'un animal (nom, race, date de naissance, puce, etc.) dans PostgreSQL
   */
  updateAnimalDetails(animalId: number, details: any): Observable<any> {
    const current = this.authService.currentUser();
    const callerId = current?.id;
    const ownerId = details.ownerId || callerId;
    if (callerId == null || ownerId == null) {
      return throwError(() => new Error('Utilisateur non authentifié'));
    }
    const cleanPhotoBase = (details.photoUrl && details.photoUrl.trim().length > 0)
      ? details.photoUrl.split('#')[0].trim()
      : '';
    const weightRaw = details.weightKg ?? details.weight;

    const payload = {
      ownerId,
      name: (details.name || '').trim(),
      species: details.species || '',
      breed: (details.breed || '').trim(),
      birthDate: details.birthDate || null,
      gender: details.gender || '',
      weight: weightRaw != null ? Number(weightRaw) : null,
      microchipId: details.microchipNumber || details.microchipId || '',
      photoUrl: cleanPhotoBase,
      description: details.description || '',
      isSterilized: details.isSterilized ?? null,
      vaccinationStatus: details.vaccinationStatus || null,
      declaredVaccines: details.declaredVaccines ?? null,
      healthStatus: details.healthStatus || null,
      healthConditions: details.healthConditions ?? null,
      allergies: details.allergies ?? null,
      currentMedications: details.currentMedications ?? null,
      additionalNotes: details.additionalNotes ?? null
    };

    const isVet = (this.authService.userRole() || '').toUpperCase() === 'VETERINAIRE';
    return this.http.put<any>(
      `${this.baseUrl}/${animalId}`,
      payload,
      { headers: this.getHeaders(callerId) }
    ).pipe(
      catchError(() => this.http.put<any>(`/api/v1/animals/${animalId}`, payload, { headers: this.getHeaders(callerId) })),
      tap((updated) => {
        if (updated && updated.id != null) {
          const mapped = this.mapApiAnimal(updated, ownerId);
          if (this.selectedAnimal()?.id === animalId) {
            this.selectedAnimal.set(mapped);
          }
          const currentList = this.animals();
          if (currentList.some(a => a.id === animalId)) {
            this.animals.set(currentList.map(a => a.id === animalId ? mapped : a));
          }
        }
        if (!isVet) {
          this.loadAnimals();
        }
      })
    );
  }

  /**
   * Supprimer un animal et ses données associées dans PostgreSQL
   */
  deleteAnimal(animalId: number): Observable<void> {
    const headers = this.getHeaders();
    return this.http.delete<void>(`${this.baseUrl}/${animalId}`, { headers }).pipe(
      catchError(() => this.http.delete<void>(`/api/v1/animals/${animalId}`, { headers })),
      tap(() => {
        const remaining = this.animals().filter(a => a.id !== animalId);
        this.animals.set(remaining);
        if (this.selectedAnimal()?.id === animalId) {
          this.selectedAnimal.set((remaining[0] ?? null) as any);
        }
      })
    );
  }
}
