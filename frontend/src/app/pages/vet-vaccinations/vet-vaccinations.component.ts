import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { catchError, forkJoin, of } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { PetPassService } from '../../services/petpass.service';
import { ToastService } from '../../components/ui/toast/toast.service';
import { Animal } from '../../models/animal.model';
import { formatSpeciesLabel } from '../../utils/display-labels';

interface VaccinationTreatment {
  id: number;
  type: 'vaccination' | 'traitement' | 'consultation';
  animalId: number;
  animalName: string;
  animalPhoto: string;
  title: string;
  description: string;
  status: 'Effectué' | 'En cours' | 'Terminé';
  date: string;
  time: string;
  badgeColor: string;
  dateIso?: string;
}

interface UpcomingEvent {
  id: number;
  animalId: number;
  title: string;
  description: string;
  date: string;
  animalPhoto: string;
  icon: string;
  dateIso?: string;
}

@Component({
  selector: 'app-vet-vaccinations',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './vet-vaccinations.component.html',
  styleUrls: ['./vet-vaccinations.component.scss']
})
export class VetVaccinationsComponent implements OnInit {
  readonly speciesLabel = formatSpeciesLabel;


  searchQuery = signal('');
  selectedFilter = signal<'all' | 'vaccination' | 'traitement' | 'consultation'>('all');
  selectedAnimal = signal<Animal | null>(null);

  animals = signal<Animal[]>([]);
  treatments = signal<VaccinationTreatment[]>([]);
  upcomingEvents = signal<UpcomingEvent[]>([]);

  // Données complètes PostgreSQL pour la section "Détails du soin" de l'animal sélectionné
  careAnimalDetails = signal<any | null>(null);
  careVaccinations = signal<any[]>([]);
  careMedications = signal<any[]>([]);
  careRecords = signal<any[]>([]);
  careDetailsLoading = signal(false);

  // Card "Ajouter une vaccination" + données PostgreSQL de l'animal choisi
  showAddVaccineCard = signal(false);
  vaccineTargetAnimalId = signal<number | null>(null);
  vaccineCardAnimal = signal<any | null>(null);
  vaccineCardVaccinations = signal<any[]>([]);
  vaccineCardLoading = signal(false);
  vaccineSaving = signal(false);
  vaccineError = signal('');
  vaccineForm = {
    vaccineName: '',
    batchNumber: '',
    injectionDate: new Date().toISOString().slice(0, 10),
    nextDueDate: new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().slice(0, 10)
  };

  filteredAnimals = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const list = this.animals();
    if (!q) return list;
    return list.filter(a =>
      (a.name || '').toLowerCase().includes(q) ||
      (a.species || '').toLowerCase().includes(q) ||
      (a.breed || '').toLowerCase().includes(q)
    );
  });

  filteredTreatments = computed(() => {
    let result = this.treatments();
    const selected = this.selectedAnimal();
    if (selected) result = result.filter(t => t.animalId === selected.id);

    if (this.selectedFilter() !== 'all') {
      result = result.filter(t => t.type === this.selectedFilter());
    }

    const query = this.searchQuery().toLowerCase();
    if (query) {
      result = result.filter(t =>
        t.animalName.toLowerCase().includes(query) ||
        t.title.toLowerCase().includes(query) ||
        t.description.toLowerCase().includes(query)
      );
    }

    return result;
  });

  selectedLastVaccination = computed(() => {
    const vacs = this.careVaccinations();
    if (vacs.length > 0) {
      const sorted = [...vacs].sort((a, b) =>
        String(b.dateAdministered || b.injectionDate || b.administeredDate || b.createdAt || '')
          .localeCompare(String(a.dateAdministered || a.injectionDate || a.administeredDate || a.createdAt || ''))
      );
      const latest = sorted[0];
      const d = latest.dateAdministered || latest.injectionDate || latest.administeredDate;
      return {
        title: latest.vaccineName || 'Vaccin',
        date: d ? this.formatDate(d) : '—',
        dateIso: String(d || '').slice(0, 10)
      };
    }
    const id = this.selectedAnimal()?.id;
    if (!id) return null;
    return this.treatments()
      .filter(t => t.animalId === id && t.type === 'vaccination')
      .sort((a, b) => (b.dateIso || '').localeCompare(a.dateIso || ''))[0] || null;
  });

  selectedNextReminder = computed(() => {
    const today = new Date().toISOString().slice(0, 10);
    const vacs = this.careVaccinations()
      .filter(v => !!v.nextDueDate)
      .map(v => ({
        title: v.vaccineName || 'Rappel vaccin',
        date: this.formatDate(v.nextDueDate),
        dateIso: String(v.nextDueDate).slice(0, 10)
      }))
      .sort((a, b) => a.dateIso.localeCompare(b.dateIso));
    if (vacs.length > 0) {
      return vacs.find(v => v.dateIso >= today) || vacs[0];
    }
    const id = this.selectedAnimal()?.id;
    if (!id) return null;
    const items = this.upcomingEvents()
      .filter(e => e.animalId === id)
      .sort((a, b) => (a.dateIso || '').localeCompare(b.dateIso || ''));
    return items.find(e => (e.dateIso || '') >= today) || items[0] || null;
  });

  selectedCurrentTreatment = computed(() => {
    const meds = this.careMedications();
    if (meds.length > 0) {
      const active = meds.filter(m => (m.status || '').toLowerCase() === 'en cours' || (m.status || '').toLowerCase() === 'préventif');
      const target = active[0] || meds[0];
      return {
        title: [target.medicationName, target.dosage].filter(Boolean).join(' — ') || 'Traitement',
        status: target.status || 'En cours'
      };
    }
    const details = this.careAnimalDetails();
    if (details?.currentMedications && String(details.currentMedications).trim() && String(details.currentMedications).trim().toLowerCase() !== 'aucun') {
      return { title: String(details.currentMedications).trim(), status: 'En cours' };
    }
    const id = this.selectedAnimal()?.id;
    if (!id) return null;
    const treatments = this.treatments()
      .filter(t => t.animalId === id && t.type === 'traitement')
      .sort((a, b) => (b.dateIso || '').localeCompare(a.dateIso || ''));
    return treatments.find(t => t.status === 'En cours') || treatments[0] || null;
  });

  selectedHealthStatus = computed(() => {
    const details = this.careAnimalDetails();
    const animal = this.selectedAnimal();
    if (!animal) return '—';
    if (details?.healthStatus && String(details.healthStatus).trim()) {
      return String(details.healthStatus).trim();
    }
    const hasOverdue = this.upcomingEvents().some(e => {
      if (e.animalId !== animal.id || !e.dateIso) return false;
      return e.dateIso < new Date().toISOString().slice(0, 10);
    });
    const activeTreatment = this.selectedCurrentTreatment();
    if (hasOverdue) return 'Suivi requis';
    if (activeTreatment?.status === 'En cours') return 'Sous traitement';
    return 'En bonne santé';
  });

  selectedTreatmentsCount = computed(() => {
    const meds = this.careMedications();
    if (meds.length > 0) {
      return meds.filter(m => (m.status || '').toLowerCase() === 'en cours').length;
    }
    const id = this.selectedAnimal()?.id;
    if (!id) return 0;
    return this.treatments().filter(t => t.animalId === id && t.type === 'traitement' && t.status === 'En cours').length;
  });

  constructor(
    private authService: AuthService,
    private http: HttpClient,
    private router: Router,
    private petPassService: PetPassService,
    private toast: ToastService
  ) {}

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    const user = this.authService.currentUser();
    const token = this.authService.token();
    const headers = token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
    const userEmail = (this.authService.userEmail() || '').toLowerCase();
    const userId = user?.id;

    forkJoin({
      vets: this.http.get<any[]>('/api/v1/vets', { headers }).pipe(catchError(() => of([]))),
      animals: this.http.get<any[]>('/api/v1/animals', { headers }).pipe(catchError(() => of([])))
    }).subscribe(({ vets, animals }) => {
      const matchedVet = userEmail ? (vets as any[]).find((v: any) => (v.email || '').toLowerCase() === userEmail) : undefined;
      const effectiveVetId = matchedVet?.id ?? null;
      const todayIso = new Date().toISOString().slice(0, 10);

      const isAuthorized = (a: any) => {
        const idMatch = (effectiveVetId != null && a.veterinarianId === effectiveVetId) || (userId != null && a.veterinarianId === userId);
        const emailMatch = !!userEmail && !!a.veterinarianEmail && (a.veterinarianEmail || '').toLowerCase() === userEmail;
        const exp = (a.expiryDate || a.expiresAt || '').split('T')[0];
        const notExpired = a.expired !== true && (!exp || exp >= todayIso);
        return (idMatch || emailMatch) && notExpired && ['APPROVED', 'ACTIVE', 'ACTIF'].includes((a.status || '').toUpperCase());
      };

      const allAnimals = (animals as any[]) || [];
      if (allAnimals.length === 0) {
        this.animals.set([]);
        return;
      }

      forkJoin(allAnimals.map((a: any) =>
        this.http.get<any[]>(`/api/v1/animals/${a.id}/authorizations`, { headers }).pipe(catchError(() => of([])))
      )).subscribe((authsPerAnimal: any[][]) => {
        const authorizedAnimals = allAnimals
          .filter((_, idx) => (authsPerAnimal[idx] || []).some(isAuthorized))
          .map((a: any) => ({
            ...a,
            weightKg: a.weight ?? a.weightKg,
            microchipNumber: a.microchipId ?? a.microchipNumber,
            photoUrl: this.fixPhotoUrl(a.photoUrl)
          }));
        this.animals.set(authorizedAnimals as Animal[]);
        if (authorizedAnimals.length === 0) {
          this.selectedAnimal.set(null);
          this.careAnimalDetails.set(null);
        } else {
          const currentSelected = this.selectedAnimal();
          const targetAnimal = currentSelected && authorizedAnimals.some((a: any) => a.id === currentSelected.id)
            ? authorizedAnimals.find((a: any) => a.id === currentSelected.id)
            : authorizedAnimals[0];
          this.selectedAnimal.set(targetAnimal as Animal);
          this.loadSelectedAnimalCareDetails(Number(targetAnimal.id));
        }
        this.loadCareForAnimals(authorizedAnimals as Animal[], headers);
      });
    });
  }

  private loadCareForAnimals(animals: Animal[], headers: HttpHeaders): void {
    if (!animals.length) {
      this.treatments.set([]);
      this.upcomingEvents.set([]);
      return;
    }
    const ids = animals.slice(0, 12).map(a => a.id);
    forkJoin({
      vaccinations: forkJoin(ids.map(id => this.http.get<any[]>(`/api/v1/animals/${id}/vaccinations`, { headers }).pipe(catchError(() => of([]))))),
      medications: forkJoin(ids.map(id => this.http.get<any[]>(`/api/v1/animals/${id}/medications`, { headers }).pipe(catchError(() => of([]))))),
      records: forkJoin(ids.map(id => this.http.get<any[]>(`/api/v1/animals/${id}/medical-records`, { headers }).pipe(catchError(() => of([])))))
    }).subscribe(({ vaccinations, medications, records }) => {
      const byId = new Map<number, Animal>(animals.map(a => [a.id, a]));
      const items: VaccinationTreatment[] = [];

      (vaccinations as any[][]).forEach((list, idx) => {
        const animal = byId.get(ids[idx]);
        (list || []).forEach((v: any) => items.push({
          id: Number(v.id),
          type: 'vaccination',
          animalId: ids[idx],
          animalName: animal?.name || 'Animal sans nom',
          animalPhoto: animal?.photoUrl || 'assets/images/pet-placeholder.png',
          title: v.vaccineName || 'Vaccination',
          description: [v.batchNumber ? `Lot : ${v.batchNumber}` : '', v.nextDueDate ? `Prochaine dose : ${this.formatDate(v.nextDueDate)}` : ''].filter(Boolean).join(' | ') || 'Vaccination enregistrée',
          status: this.statusFromDate(v.nextDueDate),
          date: this.formatDate(v.dateAdministered || v.injectionDate || v.administeredDate),
          time: '--:--',
          badgeColor: 'success',
          dateIso: String(v.dateAdministered || v.injectionDate || v.administeredDate || v.nextDueDate || '').slice(0, 10)
        }));
      });

      (medications as any[][]).forEach((list, idx) => {
        const animal = byId.get(ids[idx]);
        (list || []).forEach((m: any) => items.push({
          id: Number(m.id),
          type: 'traitement',
          animalId: ids[idx],
          animalName: animal?.name || 'Animal sans nom',
          animalPhoto: animal?.photoUrl || 'assets/images/pet-placeholder.png',
          title: m.medicationName || 'Traitement',
          description: [m.dosage, m.frequency].filter(Boolean).join(' • ') || 'Traitement enregistré',
          status: m.status === 'En cours' || m.status === 'Préventif'
            ? 'En cours'
            : (m.status === 'Terminé' ? 'Terminé' : this.statusFromDate(m.endDate || m.nextDoseDate)),
          date: this.formatDate(m.startDate || m.nextDoseDate),
          time: '--:--',
          badgeColor: 'warning',
          dateIso: String(m.startDate || m.nextDoseDate || m.endDate || '').slice(0, 10)
        }));
      });

      (records as any[][]).forEach((list, idx) => {
        const animal = byId.get(ids[idx]);
        (list || []).forEach((r: any) => items.push({
          id: Number(r.id),
          type: 'consultation',
          animalId: ids[idx],
          animalName: animal?.name || 'Animal sans nom',
          animalPhoto: animal?.photoUrl || 'assets/images/pet-placeholder.png',
          title: r.diagnosis || 'Consultation',
          description: r.treatment || r.notes || 'Compte rendu médical',
          status: 'Terminé',
          date: this.formatDate(r.consultationDate),
          time: this.formatTime(r.consultationDate),
          badgeColor: 'info',
          dateIso: String(r.consultationDate || '').slice(0, 10)
        }));
      });

      items.sort((a, b) => (b.dateIso || '').localeCompare(a.dateIso || ''));
      this.treatments.set(items);

      const upcoming: UpcomingEvent[] = [];
      (vaccinations as any[][]).forEach((list, idx) => {
        const animal = byId.get(ids[idx]);
        (list || []).forEach((v: any) => {
          if (!v.nextDueDate) return;
          upcoming.push({
            id: Number(v.id),
            animalId: ids[idx],
            title: 'Rappel vaccination',
            description: v.vaccineName || 'Vaccin',
            date: this.formatDate(v.nextDueDate),
            animalPhoto: animal?.photoUrl || 'assets/images/pet-placeholder.png',
            icon: 'syringe',
            dateIso: String(v.nextDueDate).slice(0, 10)
          });
        });
      });
      (medications as any[][]).forEach((list, idx) => {
        const animal = byId.get(ids[idx]);
        (list || []).forEach((m: any) => {
          const d = m.nextDoseDate || m.endDate;
          if (!d) return;
          upcoming.push({
            id: Number(m.id),
            animalId: ids[idx],
            title: 'Traitement à suivre',
            description: m.medicationName || 'Traitement',
            date: this.formatDate(d),
            animalPhoto: animal?.photoUrl || 'assets/images/pet-placeholder.png',
            icon: 'pill',
            dateIso: String(d).slice(0, 10)
          });
        });
      });
      upcoming.sort((a, b) => (a.dateIso || '').localeCompare(b.dateIso || ''));
      this.upcomingEvents.set(upcoming.slice(0, 6));
    });
  }

  private statusFromDate(date?: string): 'Effectué' | 'En cours' | 'Terminé' {
    if (!date) return 'Effectué';
    const d = new Date(date);
    if (Number.isNaN(d.getTime())) return 'Effectué';
    const today = new Date(); today.setHours(0,0,0,0); d.setHours(0,0,0,0);
    if (d.getTime() === today.getTime()) return 'En cours';
    return d > today ? 'En cours' : 'Terminé';
  }

  formatDate(value?: string): string {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
    return d.toLocaleDateString('fr-FR');
  }

  private formatTime(value?: string): string {
    if (!value || !String(value).includes('T')) return '--:--';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '--:--';
    return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }

  selectAnimal(animal: Animal): void {
    this.selectedAnimal.set(animal);
    this.loadSelectedAnimalCareDetails(animal.id);
    if (this.showAddVaccineCard()) {
      this.vaccineTargetAnimalId.set(animal.id);
      this.loadChosenAnimalFromPostgres(animal.id);
    }
  }

  private loadSelectedAnimalCareDetails(animalId: number): void {
    const token = this.authService.token();
    const headers = token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
    this.careDetailsLoading.set(true);

    forkJoin({
      animal: this.http.get<any>(`/api/v1/animals/${animalId}`, { headers }).pipe(catchError(() => of(null))),
      vaccinations: this.http.get<any[]>(`/api/v1/animals/${animalId}/vaccinations`, { headers }).pipe(catchError(() => of([]))),
      medications: this.http.get<any[]>(`/api/v1/animals/${animalId}/medications`, { headers }).pipe(catchError(() => of([]))),
      records: this.http.get<any[]>(`/api/v1/animals/${animalId}/medical-records`, { headers }).pipe(catchError(() => of([])))
    }).subscribe(({ animal, vaccinations, medications, records }) => {
      const fallback = this.animals().find(a => Number(a.id) === animalId) || this.selectedAnimal();
      const src = animal || fallback;
      if (src) {
        const normalized = {
          ...src,
          weightKg: src.weight ?? src.weightKg ?? null,
          microchipNumber: src.microchipId ?? src.microchipNumber ?? '',
          photoUrl: this.fixPhotoUrl(src.photoUrl) || fallback?.photoUrl || ''
        };
        this.careAnimalDetails.set(normalized);
        if (this.selectedAnimal()?.id === animalId) {
          this.selectedAnimal.set(normalized as Animal);
        }
      } else {
        this.careAnimalDetails.set(null);
      }
      this.careVaccinations.set(vaccinations || []);
      this.careMedications.set(medications || []);
      this.careRecords.set(records || []);
      this.careDetailsLoading.set(false);
    });
  }

  setFilter(filter: 'all' | 'vaccination' | 'traitement' | 'consultation'): void {
    this.selectedFilter.set(filter);
  }

  viewCareDetails(animalId: number): void {
    this.openPatientRecord(this.animals().find(a => a.id === animalId) || null);
  }

  addAnimal(): void {
    // La création d'animaux relève de l'espace propriétaire : on renvoie le vétérinaire vers Mes Patients
    this.router.navigate(['/vet-patients']);
  }

  viewAnimalDetail(animalId: number): void {
    this.openPatientRecord(this.animals().find(a => a.id === animalId) || null);
  }

  /** Ouvre le dossier médical (carnet) du patient sélectionné pour y enregistrer un acte. */
  private openPatientRecord(animal: Animal | null): void {
    if (!animal) {
      this.router.navigate(['/vet-patients']);
      return;
    }
    this.petPassService.selectAnimal(animal);
    this.router.navigate(['/vet-consultations'], { queryParams: { view: 'carnet' } });
  }

  getTreatmentIcon(type: string): string {
    switch(type) {
      case 'vaccination': return 'syringe';
      case 'traitement': return 'pill';
      case 'consultation': return 'stethoscope';
      default: return 'file';
    }
  }

  onImageError(event: Event): void {
    (event.target as HTMLImageElement).src = 'assets/images/pet-placeholder.png';
  }

  onHeroImgErr(event: Event): void {
    (event.target as HTMLImageElement).src = 'assets/images/dogcat.png';
  }

  getAge(birthDate?: string): number {
    if (!birthDate) return 0;
    const today = new Date();
    const birth = new Date(birthDate);
    if (Number.isNaN(birth.getTime())) return 0;
    let age = today.getFullYear() - birth.getFullYear();
    const monthDiff = today.getMonth() - birth.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
      age--;
    }
    return Math.max(0, age);
  }

  private fixPhotoUrl(raw: any): string {
    const clean = String(raw || '').split('#')[0].trim();
    if (!clean) return '';
    if (/^data:(application\/octet-stream|);base64,/i.test(clean)) {
      const b64 = (clean.split(',')[1] || '').replace(/\s/g, '');
      const mime = b64.startsWith('iVBOR') ? 'image/png' : b64.startsWith('R0lGOD') ? 'image/gif' : b64.startsWith('UklGR') ? 'image/webp' : 'image/jpeg';
      return `data:${mime};base64,${b64}`;
    }
    if (/^[A-Za-z0-9+/=\r\n]+$/.test(clean) && clean.length > 128) {
      const b64 = clean.replace(/\s/g, '');
      const mime = b64.startsWith('iVBOR') ? 'image/png' : b64.startsWith('R0lGOD') ? 'image/gif' : b64.startsWith('UklGR') ? 'image/webp' : 'image/jpeg';
      return `data:${mime};base64,${b64}`;
    }
    return clean;
  }

  formatVaccinationStatus(status?: string): string {
    switch ((status || '').toUpperCase()) {
      case 'UP_TO_DATE': return 'À jour';
      case 'PARTIALLY': return 'Partiellement vacciné';
      case 'NOT_VACCINATED': return 'Non vacciné';
      default: return status || 'Non renseigné';
    }
  }

  addVaccination(): void {
    const list = this.animals();
    if (list.length === 0) {
      this.toast.show('Aucun patient autorisé disponible pour ajouter une vaccination.', 'error');
      return;
    }
    const target = this.selectedAnimal() || list[0];
    this.selectedAnimal.set(target);
    this.vaccineTargetAnimalId.set(target.id);
    this.vaccineError.set('');
    this.vaccineForm = {
      vaccineName: '',
      batchNumber: '',
      injectionDate: new Date().toISOString().slice(0, 10),
      nextDueDate: new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().slice(0, 10)
    };
    this.showAddVaccineCard.set(true);
    this.loadChosenAnimalFromPostgres(target.id);
  }

  closeAddVaccineCard(): void {
    this.showAddVaccineCard.set(false);
    this.vaccineError.set('');
  }

  onVaccineAnimalChange(rawId: any): void {
    const id = Number(rawId);
    if (!Number.isFinite(id)) return;
    this.vaccineTargetAnimalId.set(id);
    const matched = this.animals().find(a => Number(a.id) === id) || null;
    if (matched) this.selectedAnimal.set(matched);
    this.loadChosenAnimalFromPostgres(id);
  }

  private loadChosenAnimalFromPostgres(animalId: number): void {
    const token = this.authService.token();
    const headers = token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
    this.vaccineCardLoading.set(true);
    this.vaccineError.set('');

    forkJoin({
      animal: this.http.get<any>(`/api/v1/animals/${animalId}`, { headers }).pipe(catchError(() => of(null))),
      vaccinations: this.http.get<any[]>(`/api/v1/animals/${animalId}/vaccinations`, { headers }).pipe(catchError(() => of([])))
    }).subscribe(({ animal, vaccinations }) => {
      const fallback = this.animals().find(a => Number(a.id) === animalId) || null;
      const src = animal || fallback;
      if (src) {
        this.vaccineCardAnimal.set({
          ...src,
          weightKg: src.weight ?? src.weightKg ?? null,
          microchipNumber: src.microchipId ?? src.microchipNumber ?? '',
          photoUrl: this.fixPhotoUrl(src.photoUrl) || fallback?.photoUrl || ''
        });
      } else {
        this.vaccineCardAnimal.set(null);
      }
      this.vaccineCardVaccinations.set(vaccinations || []);
      this.vaccineCardLoading.set(false);
    });
  }

  submitQuickVaccination(): void {
    const animalId = this.vaccineTargetAnimalId();
    if (!animalId) {
      this.vaccineError.set('Veuillez choisir un animal.');
      return;
    }
    if (!this.vaccineForm.vaccineName.trim()) {
      this.vaccineError.set('Veuillez saisir le nom du vaccin.');
      return;
    }
    if (!this.vaccineForm.injectionDate) {
      this.vaccineError.set('Veuillez indiquer la date d’injection.');
      return;
    }

    this.vaccineSaving.set(true);
    this.vaccineError.set('');

    this.petPassService.addVaccination(animalId, {
      vaccineName: this.vaccineForm.vaccineName.trim(),
      batchNumber: this.vaccineForm.batchNumber.trim(),
      injectionDate: this.vaccineForm.injectionDate,
      nextDueDate: this.vaccineForm.nextDueDate || undefined
    }).subscribe({
      next: () => {
        this.vaccineSaving.set(false);
        this.toast.show('Vaccination enregistrée.', 'success');
        this.vaccineForm.vaccineName = '';
        this.vaccineForm.batchNumber = '';
        const token = this.authService.token();
        const headers = token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
        this.loadChosenAnimalFromPostgres(animalId);
        if (this.selectedAnimal()?.id === animalId) {
          this.loadSelectedAnimalCareDetails(animalId);
        }
        this.loadCareForAnimals(this.animals(), headers);
      },
      error: () => {
        this.vaccineSaving.set(false);
        const msg = 'Enregistrement impossible. Réessayez.';
        this.vaccineError.set(msg);
        this.toast.show(msg, 'error');
      }
    });
  }

}
