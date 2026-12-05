import { Component, signal, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { PetPassHomeComponent } from './petpass-home.component';
import { PetPassViewComponent } from './petpass-view.component';
import { PetPassAllPetsComponent } from './petpass-all-pets.component';
import { PetPassVaccinationsComponent } from './petpass-vaccinations.component';
import { PetPassConsultationsComponent } from './petpass-consultations.component';
import { Animal } from '../../models/animal.model';
import { PetPassService } from '../../services/petpass.service';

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
    @if (currentView() === 'home') {
      <app-petpass-home 
        (viewDetails)="showCarnet()" 
        (viewAllPets)="showAllPets()"
        (viewVaccinations)="showVaccinations()"
        (viewConsultations)="showConsultations()"
      ></app-petpass-home>
    } @else if (currentView() === 'all-pets') {
      <app-petpass-all-pets 
        (back)="showHome()" 
        (openCarnet)="showCarnet($event)"
        (addPet)="showHomeAndAddPet()"
      ></app-petpass-all-pets>
    } @else if (currentView() === 'vaccinations') {
      <app-petpass-vaccinations 
        (back)="showHome()" 
        (openCarnet)="showCarnet($event)"
      ></app-petpass-vaccinations>
    } @else if (currentView() === 'consultations') {
      <app-petpass-consultations 
        (back)="showHome()" 
        (openCarnet)="showCarnet($event)"
      ></app-petpass-consultations>
    } @else {
      <app-petpass-view 
        (back)="showHome()"
      ></app-petpass-view>
    }
  `
})
export class PetsComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private petPassService = inject(PetPassService);

  // Par défaut : la page d'accueil PetPass d'origine
  currentView = signal<'home' | 'all-pets' | 'carnet' | 'vaccinations' | 'consultations'>('home');

  ngOnInit(): void {
    this.route.queryParams.subscribe(params => {
      const view = (params['view'] || '').toLowerCase();
      if (view === 'all-pets' || view === 'all' || view === 'animaux') {
        this.currentView.set('all-pets');
      } else if (view === 'vaccinations' || view === 'vaccins') {
        this.currentView.set('vaccinations');
      } else if (view === 'consultations' || view === 'visits') {
        this.currentView.set('consultations');
      } else if (view === 'carnet') {
        this.currentView.set('carnet');
      } else {
        const role = (localStorage.getItem('userRole') || '').toUpperCase();
        this.currentView.set(role === 'VETERINAIRE' ? 'consultations' : 'home');
      }
    });
  }

  private setView(view: 'home' | 'all-pets' | 'carnet' | 'vaccinations' | 'consultations'): void {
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
