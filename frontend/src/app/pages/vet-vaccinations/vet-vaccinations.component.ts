import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { catchError, forkJoin, of } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { Animal } from '../../models/animal.model';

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

  searchQuery = signal('');
  selectedFilter = signal<'all' | 'vaccination' | 'traitement' | 'consultation'>('all');
  selectedAnimal = signal<Animal | null>(null);

  animals = signal<Animal[]>([]);
  treatments = signal<VaccinationTreatment[]>([]);
  upcomingEvents = signal<UpcomingEvent[]>([]);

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
    const id = this.selectedAnimal()?.id;
    if (!id) return null;
    return this.treatments()
      .filter(t => t.animalId === id && t.type === 'vaccination')
      .sort((a, b) => (b.dateIso || '').localeCompare(a.dateIso || ''))[0] || null;
  });

  selectedNextReminder = computed(() => {
    const id = this.selectedAnimal()?.id;
    if (!id) return null;
    const today = new Date().toISOString().slice(0, 10);
    const items = this.upcomingEvents()
      .filter(e => e.animalId === id)
      .sort((a, b) => (a.dateIso || '').localeCompare(b.dateIso || ''));
    return items.find(e => (e.dateIso || '') >= today) || items[0] || null;
  });

  selectedCurrentTreatment = computed(() => {
    const id = this.selectedAnimal()?.id;
    if (!id) return null;
    const treatments = this.treatments()
      .filter(t => t.animalId === id && t.type === 'traitement')
      .sort((a, b) => (b.dateIso || '').localeCompare(a.dateIso || ''));
    return treatments.find(t => t.status === 'En cours') || treatments[0] || null;
  });

  selectedHealthStatus = computed(() => {
    const animal = this.selectedAnimal();
    if (!animal) return '—';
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
    const id = this.selectedAnimal()?.id;
    if (!id) return 0;
    return this.treatments().filter(t => t.animalId === id && t.type === 'traitement' && t.status === 'En cours').length;
  });

  constructor(
    private authService: AuthService,
    private http: HttpClient,
    private router: Router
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
        const authorizedAnimals = allAnimals.filter((_, idx) => (authsPerAnimal[idx] || []).some(isAuthorized));
        this.animals.set(authorizedAnimals as Animal[]);
        if (this.selectedAnimal() && !authorizedAnimals.some((a: any) => a.id === this.selectedAnimal()!.id)) {
          this.selectedAnimal.set(null);
        }
        if (authorizedAnimals.length === 0) {
          this.loadMockData();
        } else {
          this.loadCareForAnimals(authorizedAnimals as Animal[], headers);
        }
      });
    });
  }

  private loadCareForAnimals(animals: Animal[], headers: HttpHeaders): void {
    if (!animals.length) {
      this.loadMockData();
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
          animalName: animal?.name || `Patient #${ids[idx]}`,
          animalPhoto: animal?.photoUrl || 'assets/images/pet-placeholder.png',
          title: v.vaccineName || 'Vaccination',
          description: [v.batchNumber ? `Lot : ${v.batchNumber}` : '', v.nextDueDate ? `Prochaine dose : ${this.formatDate(v.nextDueDate)}` : ''].filter(Boolean).join(' | ') || 'Vaccination enregistrée',
          status: this.statusFromDate(v.nextDueDate),
          date: this.formatDate(v.injectionDate || v.administeredDate),
          time: '--:--',
          badgeColor: 'success',
          dateIso: String(v.injectionDate || v.administeredDate || v.nextDueDate || '').slice(0, 10)
        }));
      });

      (medications as any[][]).forEach((list, idx) => {
        const animal = byId.get(ids[idx]);
        (list || []).forEach((m: any) => items.push({
          id: Number(m.id),
          type: 'traitement',
          animalId: ids[idx],
          animalName: animal?.name || `Patient #${ids[idx]}`,
          animalPhoto: animal?.photoUrl || 'assets/images/pet-placeholder.png',
          title: m.medicationName || 'Traitement',
          description: [m.dosage, m.frequency].filter(Boolean).join(' • ') || 'Traitement enregistré',
          status: this.statusFromDate(m.endDate || m.nextDoseDate),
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
          animalName: animal?.name || `Patient #${ids[idx]}`,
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

  private loadMockData(): void {
    // Données de démonstration si aucune donnée réelle n'est disponible
    const mockAnimals: Animal[] = [
      {
        id: 1001,
        name: 'Milo',
        species: 'CHIEN',
        breed: 'Labrador',
        birthDate: '2020-03-15',
        microchipNumber: '250268500123456',
        microchipStatus: 'VERIFIED',
        gender: 'M',
        photoUrl: 'assets/images/pet-dog.png',
        weightKg: 28.5,
        ownerId: 1
      },
      {
        id: 1002,
        name: 'Luna',
        species: 'CHAT',
        breed: 'Européen',
        birthDate: '2021-06-20',
        microchipNumber: '250268500123457',
        microchipStatus: 'VERIFIED',
        gender: 'F',
        photoUrl: 'assets/images/pet-cat.png',
        weightKg: 4.2,
        ownerId: 2
      },
      {
        id: 1003,
        name: 'Max',
        species: 'CHIEN',
        breed: 'Berger Allemand',
        birthDate: '2019-11-08',
        microchipNumber: '250268500123458',
        microchipStatus: 'VERIFIED',
        gender: 'M',
        photoUrl: 'assets/images/pet-dog.png',
        weightKg: 32.0,
        ownerId: 3
      },
      {
        id: 1004,
        name: 'Bella',
        species: 'CHAT',
        breed: 'Persan',
        birthDate: '2022-01-12',
        microchipNumber: '250268500123459',
        microchipStatus: 'VERIFIED',
        gender: 'F',
        photoUrl: 'assets/images/pet-cat.png',
        weightKg: 3.8,
        ownerId: 1
      }
    ];

    const mockTreatments: VaccinationTreatment[] = [
      {
        id: 1,
        type: 'vaccination',
        animalId: 1001,
        animalName: 'Milo',
        animalPhoto: 'assets/images/pet-dog.png',
        title: 'Vaccin Rage',
        description: 'Lot : VR2024-003 | Prochaine dose : 15/03/2025',
        status: 'Effectué',
        date: '15/03/2024',
        time: '10:30',
        badgeColor: 'success',
        dateIso: '2024-03-15'
      },
      {
        id: 2,
        type: 'vaccination',
        animalId: 1002,
        animalName: 'Luna',
        animalPhoto: 'assets/images/pet-cat.png',
        title: 'Vaccin Typhus',
        description: 'Lot : VT2024-012 | Prochaine dose : 20/06/2025',
        status: 'Effectué',
        date: '20/06/2024',
        time: '14:15',
        badgeColor: 'success',
        dateIso: '2024-06-20'
      },
      {
        id: 3,
        type: 'traitement',
        animalId: 1001,
        animalName: 'Milo',
        animalPhoto: 'assets/images/pet-dog.png',
        title: 'Antiparasitaire',
        description: '1 comprimé • Tous les mois',
        status: 'En cours',
        date: '01/12/2024',
        time: '--:--',
        badgeColor: 'warning',
        dateIso: '2024-12-01'
      },
      {
        id: 4,
        type: 'consultation',
        animalId: 1003,
        animalName: 'Max',
        animalPhoto: 'assets/images/pet-dog.png',
        title: 'Bilan de santé annuel',
        description: 'État général excellent. Poids stable.',
        status: 'Terminé',
        date: '08/11/2024',
        time: '09:00',
        badgeColor: 'info',
        dateIso: '2024-11-08'
      },
      {
        id: 5,
        type: 'vaccination',
        animalId: 1003,
        animalName: 'Max',
        animalPhoto: 'assets/images/pet-dog.png',
        title: 'Vaccin DHPP',
        description: 'Lot : VD2024-089 | Prochaine dose : 08/11/2025',
        status: 'Effectué',
        date: '08/11/2024',
        time: '09:30',
        badgeColor: 'success',
        dateIso: '2024-11-08'
      },
      {
        id: 6,
        type: 'traitement',
        animalId: 1002,
        animalName: 'Luna',
        animalPhoto: 'assets/images/pet-cat.png',
        title: 'Traitement Dermato',
        description: 'Application locale • 2x/jour pendant 10 jours',
        status: 'En cours',
        date: '10/12/2024',
        time: '--:--',
        badgeColor: 'warning',
        dateIso: '2024-12-10'
      },
      {
        id: 7,
        type: 'consultation',
        animalId: 1004,
        animalName: 'Bella',
        animalPhoto: 'assets/images/pet-cat.png',
        title: 'Consultation dermatologique',
        description: 'Allergie alimentaire suspectée. Régime hypoallergénique prescrit.',
        status: 'Terminé',
        date: '05/12/2024',
        time: '16:45',
        badgeColor: 'info',
        dateIso: '2024-12-05'
      }
    ];

    const mockEvents: UpcomingEvent[] = [
      {
        id: 101,
        animalId: 1001,
        title: 'Rappel vaccination',
        description: 'Vaccin Rage',
        date: '15/03/2025',
        animalPhoto: 'assets/images/pet-dog.png',
        icon: 'syringe',
        dateIso: '2025-03-15'
      },
      {
        id: 102,
        animalId: 1002,
        title: 'Rappel vaccination',
        description: 'Vaccin Typhus',
        date: '20/06/2025',
        animalPhoto: 'assets/images/pet-cat.png',
        icon: 'syringe',
        dateIso: '2025-06-20'
      },
      {
        id: 103,
        animalId: 1003,
        title: 'Rappel vaccination',
        description: 'Vaccin DHPP',
        date: '08/11/2025',
        animalPhoto: 'assets/images/pet-dog.png',
        icon: 'syringe',
        dateIso: '2025-11-08'
      },
      {
        id: 104,
        animalId: 1001,
        title: 'Traitement à suivre',
        description: 'Antiparasitaire',
        date: '01/01/2025',
        animalPhoto: 'assets/images/pet-dog.png',
        icon: 'pill',
        dateIso: '2025-01-01'
      }
    ];

    this.animals.set(mockAnimals);
    this.treatments.set(mockTreatments);
    this.upcomingEvents.set(mockEvents);
  }

  private statusFromDate(date?: string): 'Effectué' | 'En cours' | 'Terminé' {
    if (!date) return 'Effectué';
    const d = new Date(date);
    if (Number.isNaN(d.getTime())) return 'Effectué';
    const today = new Date(); today.setHours(0,0,0,0); d.setHours(0,0,0,0);
    if (d.getTime() === today.getTime()) return 'En cours';
    return d > today ? 'En cours' : 'Terminé';
  }

  private formatDate(value?: string): string {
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
    this.selectedAnimal.set(this.selectedAnimal()?.id === animal.id ? null : animal);
  }

  setFilter(filter: 'all' | 'vaccination' | 'traitement' | 'consultation'): void {
    this.selectedFilter.set(filter);
  }

  viewCareDetails(animalId: number): void {
    this.router.navigate(['/pets'], { queryParams: { animalId, view: 'consultations' } });
  }

  addAnimal(): void {
    this.router.navigate(['/pets'], { queryParams: { action: 'add' } });
  }

  viewAnimalDetail(animalId: number): void {
    this.router.navigate(['/pets'], { queryParams: { animalId } });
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

  addVaccination(): void {
    console.log('Ajouter une vaccination');
  }

  prescribeTreatment(): void {
    console.log('Prescrire un traitement');
  }

  viewHealthRecord(): void {
    if (this.selectedAnimal()) {
      this.viewAnimalDetail(this.selectedAnimal()!.id);
    }
  }
}
