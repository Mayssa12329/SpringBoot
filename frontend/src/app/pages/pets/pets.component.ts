import { Component, signal, computed, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { PetPassHomeComponent } from './petpass-home.component';
import { PetPassViewComponent } from './petpass-view.component';
import { PetPassAllPetsComponent } from './petpass-all-pets.component';
import { PetPassVaccinationsComponent } from './petpass-vaccinations.component';
import { PetPassConsultationsComponent } from './petpass-consultations.component';
import { Animal } from '../../models/animal.model';
import { PetPassService } from '../../services/petpass.service';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-pets',
  standalone: true,
  imports: [
    CommonModule, 
    PetPassHomeComponent, 
    PetPassViewComponent, 
    PetPassAllPetsComponent, 
    PetPassVaccinationsComponent,
    PetPassConsultationsComponent
  ],
  template: `
    @if (!isVet() && currentView() === 'home') {
      <app-petpass-home 
        (viewDetails)="showCarnet()" 
        (viewAllPets)="showAllPets()"
        (viewVaccinations)="showVaccinations()"
        (viewConsultations)="showConsultations()"
      ></app-petpass-home>
    } @else if (!isVet() && currentView() === 'all-pets') {
      <app-petpass-all-pets 
        (back)="showHome()" 
        (openCarnet)="showCarnet($event)"
        (addPet)="showHomeAndAddPet()"
      ></app-petpass-all-pets>
    } @else if (!isVet() && currentView() === 'vaccinations') {
      <app-petpass-vaccinations 
        (back)="showHome()" 
        (openCarnet)="showCarnet($event)"
      ></app-petpass-vaccinations>
    } @else if (currentView() === 'carnet') {
      <app-petpass-view
        (back)="showHome()"
      ></app-petpass-view>
    } @else {
      <app-petpass-consultations 
        (back)="showHome()" 
        (openCarnet)="showCarnet($event)"
      ></app-petpass-consultations>
    }
  `
})
export class PetsComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private petPassService = inject(PetPassService);
  private authService = inject(AuthService);

  readonly isVet = computed(() => (this.authService.userRole() || '').toUpperCase() === 'VETERINAIRE');

  // Par défaut : la page d'accueil PetPass pour le propriétaire, ou Consultations pour le vétérinaire
  currentView = signal<'home' | 'all-pets' | 'carnet' | 'vaccinations' | 'consultations'>('home');

  ngOnInit(): void {
    this.route.queryParams.subscribe(params => {
      const vet = this.isVet();
      const view = (params['view'] || '').toLowerCase();
      if (vet) {
        this.currentView.set(view === 'carnet' ? 'carnet' : 'consultations');
        return;
      }
      if (view === 'all-pets' || view === 'all' || view === 'animaux') {
        this.currentView.set('all-pets');
      } else if (view === 'vaccinations' || view === 'vaccins') {
        this.currentView.set('vaccinations');
      } else if (view === 'consultations' || view === 'visits') {
        this.currentView.set('consultations');
      } else if (view === 'carnet') {
        this.currentView.set('carnet');
      } else {
        this.currentView.set('home');
      }
    });
  }

  private setView(view: 'home' | 'all-pets' | 'carnet' | 'vaccinations' | 'consultations'): void {
    if (this.isVet() && view !== 'consultations' && view !== 'carnet') {
      view = 'consultations';
    }
    this.currentView.set(view);
    if ((this.route.snapshot.queryParams['view'] || '') !== view) {
      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { view },
        queryParamsHandling: 'merge'
      });
    }
  }

  showHome(): void {
    // Pour le vétérinaire, « retour » renvoie vers sa liste de patients autorisés
    if (this.isVet()) {
      this.router.navigate(['/vet-patients']);
      return;
    }
    this.setView('home');
  }

  showAllPets(): void {
    this.setView('all-pets');
  }

  showCarnet(animal?: Animal): void {
    if (animal) {
      this.petPassService.selectedAnimal.set(animal);
    }
    this.setView('carnet');
  }

  showVaccinations(): void {
    this.setView('vaccinations');
  }

  showConsultations(): void {
    this.setView('consultations');
  }

  showHomeAndAddPet(): void {
    this.setView('home');
  }
}
