import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { catchError, forkJoin, of } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { PetPassService } from '../../services/petpass.service';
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
}

interface UpcomingEvent {
  id: number;
  title: string;
  description: string;
  date: string;
  animalPhoto: string;
  icon: string;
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
  
  filteredTreatments = computed(() => {
    let result = this.treatments();
    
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

  constructor(
    private authService: AuthService,
    private petPassService: PetPassService,
    private http: HttpClient,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    // Charger les données depuis le backend
    const user = this.authService.currentUser();
    if (!user?.id) return;

    // Simuler des données pour le moment
    this.animals.set([
      { 
        id: 1, 
        name: 'Bella', 
        species: 'CHIEN', 
        breed: 'Golden Retriever',
        birthDate: '2021-05-15',
        microchipNumber: 'RK2026-001',
        microchipStatus: 'VERIFIED',
        ownerId: user.id,
        photoUrl: 'assets/images/pets/bella.jpg',
        weightKg: 25,
        gender: 'F'
      },
      { 
        id: 2, 
        name: 'Mimi', 
        species: 'CHAT', 
        breed: 'Européen',
        birthDate: '2022-03-20',
        microchipNumber: 'RK2026-002',
        microchipStatus: 'VERIFIED',
        ownerId: user.id,
        photoUrl: 'assets/images/pets/mimi.jpg',
        weightKg: 4,
        gender: 'F'
      },
      { 
        id: 3, 
        name: 'Max', 
        species: 'CHIEN', 
        breed: 'Labrador',
        birthDate: '2019-08-10',
        microchipNumber: 'RK2026-003',
        microchipStatus: 'VERIFIED',
        ownerId: user.id,
        photoUrl: 'assets/images/pets/max.jpg',
        weightKg: 30,
        gender: 'M'
      },
      { 
        id: 4, 
        name: 'Luna', 
        species: 'CHAT', 
        breed: 'Persan',
        birthDate: '2023-11-05',
        microchipNumber: 'RK2026-004',
        microchipStatus: 'VERIFIED',
        ownerId: user.id,
        photoUrl: 'assets/images/pets/luna.jpg',
        weightKg: 3.5,
        gender: 'F'
      }
    ]);

    this.treatments.set([
      {
        id: 1,
        type: 'vaccination',
        animalId: 1,
        animalName: 'Bella',
        animalPhoto: 'assets/images/pets/bella.jpg',
        title: 'Vaccination annuelle',
        description: 'Vaccin : Rage | Lot : RK2026-001',
        status: 'Effectué',
        date: '12/12/2026',
        time: '10:00',
        badgeColor: 'success'
      },
      {
        id: 2,
        type: 'traitement',
        animalId: 2,
        animalName: 'Mimi',
        animalPhoto: 'assets/images/pets/mimi.jpg',
        title: 'Traitement antiparasitaire',
        description: 'Comprimés : NexGard',
        status: 'En cours',
        date: '05/12/2026',
        time: '09:30',
        badgeColor: 'warning'
      },
      {
        id: 3,
        type: 'consultation',
        animalId: 3,
        animalName: 'Max',
        animalPhoto: 'assets/images/pets/max.jpg',
        title: 'Consultation de suivi',
        description: 'Contrôle général',
        status: 'Terminé',
        date: '28/11/2026',
        time: '11:00',
        badgeColor: 'info'
      },
      {
        id: 4,
        type: 'vaccination',
        animalId: 4,
        animalName: 'Luna',
        animalPhoto: 'assets/images/pets/luna.jpg',
        title: 'Vaccination contre la leptospirose',
        description: 'Vaccin : Lepto',
        status: 'Terminé',
        date: '15/11/2026',
        time: '14:00',
        badgeColor: 'info'
      }
    ]);

    this.upcomingEvents.set([
      {
        id: 1,
        title: 'Rappel vaccination',
        description: 'Vaccin : Rage',
        date: '12/06/2027',
        animalPhoto: 'assets/images/pets/bella.jpg',
        icon: 'syringe'
      },
      {
        id: 2,
        title: 'Traitement antiparasitaire',
        description: 'Comprimés : NexGard',
        date: '05/07/2027',
        animalPhoto: 'assets/images/pets/mimi.jpg',
        icon: 'pill'
      }
    ]);
  }

  selectAnimal(animal: Animal): void {
    this.selectedAnimal.set(animal);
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

  getAge(birthDate: string): number {
    const today = new Date();
    const birth = new Date(birthDate);
    let age = today.getFullYear() - birth.getFullYear();
    const monthDiff = today.getMonth() - birth.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
      age--;
    }
    return age;
  }

  addVaccination(): void {
    // Ouvrir modal pour ajouter une vaccination
    console.log('Ajouter une vaccination');
  }

  prescribeTreatment(): void {
    // Ouvrir modal pour prescrire un traitement
    console.log('Prescrire un traitement');
  }

  viewHealthRecord(): void {
    if (this.selectedAnimal()) {
      this.viewAnimalDetail(this.selectedAnimal()!.id);
    }
  }
}
