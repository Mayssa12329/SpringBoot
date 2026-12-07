import { Component, computed, inject, OnInit, output, signal, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { catchError, forkJoin, of } from 'rxjs';
import { PetPassService } from '../../services/petpass.service';
import { VetService } from '../../services/vet.service';
import { AuthService } from '../../services/auth.service';
import { SearchService } from '../../services/search.service';
import { ToastService } from '../../components/ui/toast/toast.service';
import { Animal } from '../../models/animal.model';
import { AppointmentResponse } from '../../models/appointment.model';
import { Slot } from '../../models/slot.model';
import { formatSpeciesLabel } from '../../utils/display-labels';

export interface DisplayConsultation {
  id: number;
  animalId: number;
  animalName: string;
  animalGender: 'M' | 'F';
  animalBreed: string;
  animalPhoto?: string;
  veterinarianName: string;
  clinicName: string;
  vetAvatarUrl: string;
  ownerName?: string;
  animalDetails?: {
    species?: string;
    breed?: string;
    birthDate?: string;
    ageLabel?: string;
    weightKg?: number | null;
    microchipNumber?: string;
    microchipStatus?: string;
    isSterilized?: boolean;
    vaccinationStatus?: string;
    declaredVaccines?: string;
    healthStatus?: string;
    healthConditions?: string;
    allergies?: string;
    currentMedications?: string;
    additionalNotes?: string;
  };
  animalConsultations?: Array<{
    date: string;
    time: string;
    diagnosis: string;
    treatment: string;
    notes: string;
  }>;
  consultationDate: string; // e.g. 15/10/2026
  consultationTime: string; // e.g. 10:30 AM
  motif: string;
  diagnosis: string;
  diagnosticStatus: 'healthy' | 'warning' | 'cured' | 'scheduled';
  treatment?: string;
  notes?: string;
  isAppointment?: boolean;
  appointmentStatus?: AppointmentResponse['status'];
  appointmentRef?: AppointmentResponse;
}

@Component({
  selector: 'app-petpass-consultations',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="consultations-page">
      <!-- 1. HERO BANNER: MES CONSULTATIONS -->
      <section class="consultations-banner">
        <!-- Background Decor Wave Image -->
        <div class="banner-bg-decor" aria-hidden="true">
          <img 
            src="assets/images/mes-consultations-banner-bg.webp" 
            alt="Paws and waves" 
            class="bg-wave-img"
            (error)="$any($event.target).style.display = 'none'"
          />
        </div>

        <!-- Left Content -->
        <div class="banner-left-content">
          <div class="banner-title-row">
            <svg class="banner-paw-icon" viewBox="0 0 24 24" fill="#059669" width="32" height="32">
              <path d="M12 11c-1.8 0-3.3 1.5-3.3 3.8 0 2.3 1.5 4.2 3.3 4.2s3.3-1.9 3.3-4.2c0-2.3-1.5-3.8-3.3-3.8zM7 9.5C5.9 9.5 5 10.4 5 11.5S5.9 13.5 7 13.5s2-.9 2-2S8.1 9.5 7 9.5zm10 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zM4.5 14C3.7 14 3 14.7 3 15.5S3.7 17 4.5 17 6 16.3 6 15.5 5.3 14 4.5 14zm15 0c-.8 0-1.5.7-1.5 1.5s.7 1.5 1.5 1.5 1.5-.7 1.5-1.5-.7-1.5-1.5-1.5z"/>
            </svg>
            <h1 class="banner-title">{{ isVet() ? 'Mes Consultations Vétérinaires' : 'Mes Consultations' }}</h1>
          </div>
          <p class="banner-subtitle">
            {{ isVet()
              ? 'Vos consultations et rendez-vous autorisés'
              : 'Historique des consultations de vos animaux' }}
          </p>

          <div class="banner-actions-row">
            <button type="button" class="btn-retour-petpass" (click)="goBack()">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <line x1="19" y1="12" x2="5" y2="12"></line>
                <polyline points="12 19 5 12 12 5"></polyline>
              </svg>
              <span>{{ isVet() ? 'Retour à Mes patients' : 'Retour à PetPass' }}</span>
            </button>
          </div>
        </div>

        <!-- Right Pets Cutout (Golden Retriever & Kitten lying down) -->
        <div class="banner-pets-wrapper">
          <img 
            src="assets/images/mes-consultations-pets-cutout.webp" 
            alt="Golden Retriever et chaton" 
            class="banner-pets-cutout"
            (error)="$any($event.target).src = 'assets/images/profile-pets.png'"
          />
        </div>
      </section>

      <!-- 2. FILTER CONTROLS TOOLBAR -->
      <section class="filters-toolbar-card">
        <div class="filter-paw-badge" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="#059669" width="22" height="22">
            <path d="M12 11c-1.8 0-3.3 1.5-3.3 3.8 0 2.3 1.5 4.2 3.3 4.2s3.3-1.9 3.3-4.2c0-2.3-1.5-3.8-3.3-3.8zM7 9.5C5.9 9.5 5 10.4 5 11.5S5.9 13.5 7 13.5s2-.9 2-2S8.1 9.5 7 9.5zm10 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zM4.5 14C3.7 14 3 14.7 3 15.5S3.7 17 4.5 17 6 16.3 6 15.5 5.3 14 4.5 14zm15 0c-.8 0-1.5.7-1.5 1.5s.7 1.5 1.5 1.5 1.5-.7 1.5-1.5-.7-1.5-1.5-1.5z"/>
          </svg>
        </div>

        <div class="filter-inputs-group">
          <!-- Filter: Animal -->
          <div class="filter-field">
            <label class="filter-label">Animal</label>
            <div class="select-container">
              <select [ngModel]="filterAnimal()" (ngModelChange)="filterAnimal.set($event)" class="clean-select">
                <option value="ALL">{{ isVet() ? 'Tous mes patients autorisés' : 'Tous mes animaux' }}</option>
                @for (pet of myPets(); track pet.id) {
                  <option [value]="pet.id">{{ pet.name }}</option>
                }
              </select>
              <svg class="select-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"></polyline></svg>
            </div>
          </div>

          <!-- Filter: Vétérinaire (propriétaire uniquement) -->
          @if (!isVet()) {
            <div class="filter-field">
              <label class="filter-label">Vétérinaire</label>
              <div class="select-container">
                <select [ngModel]="filterVet()" (ngModelChange)="filterVet.set($event)" class="clean-select">
                  <option value="ALL">Tous les vétérinaires</option>
                  @for (vetName of veterinarianOptions(); track vetName) {
                    <option [value]="vetName">{{ vetName }}</option>
                  }
                </select>
                <svg class="select-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"></polyline></svg>
              </div>
            </div>
          }

          <!-- Filter: Période -->
          <div class="filter-field">
            <label class="filter-label">Période</label>
            <div class="select-container">
              <select [ngModel]="filterPeriod()" (ngModelChange)="filterPeriod.set($event)" class="clean-select">
                <option value="ALL">Toutes les périodes</option>
                <option [value]="currentYear">Année {{ currentYear }}</option>
                <option value="30D">30 derniers jours</option>
              </select>
              <svg class="select-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"></polyline></svg>
            </div>
          </div>

          <!-- Filter: Type de consultation -->
          <div class="filter-field">
            <label class="filter-label">Type de consultation</label>
            <div class="select-container">
              <select [ngModel]="filterType()" (ngModelChange)="filterType.set($event)" class="clean-select">
                <option value="ALL">Tous les types</option>
                @for (motif of consultationTypeOptions(); track motif) {
                  <option [value]="motif">{{ motif }}</option>
                }
              </select>
              <svg class="select-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"></polyline></svg>
            </div>
          </div>
        </div>

        <div class="filter-buttons-group">
          <button type="button" class="btn-apply-filters" (click)="applyFilters()">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
              <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon>
            </svg>
            <span>Appliquer les filtres</span>
          </button>

          <button type="button" class="btn-reset-filters" (click)="resetFilters()">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <path d="M23 4v6h-6"></path>
              <path d="M1 20v-6h6"></path>
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
            </svg>
            <span>Réinitialiser</span>
          </button>
        </div>
      </section>

      <!-- 3. CONSULTATIONS LIST -->
      <section class="consultations-list-container">
        @if (appointmentsError()) {
          <div class="appointments-load-error">{{ appointmentsError() }}</div>
        }
        @for (item of filteredConsultations(); track item.id) {
          <div class="consultation-row-card">
            <!-- Col 1: Animal -->
            <div class="col-animal">
              <div class="animal-avatar-wrap">
                <img [src]="item.animalPhoto || getDefaultAnimalPhoto(item)" [alt]="item.animalName" class="animal-avatar-img" (error)="$any($event.target).src = getDefaultAnimalPhoto(item)" />
              </div>
              <div class="animal-text-wrap">
                <div class="animal-name-gender">
                  <span class="animal-name">{{ item.animalName }}</span>
                  <img 
                    [src]="item.animalGender === 'F' ? 'assets/images/gender-female.png' : 'assets/images/gender-male.png'" 
                    [alt]="item.animalGender === 'F' ? 'Femelle' : 'Mâle'" 
                    class="gender-icon-img" 
                  />
                </div>
                <span class="animal-breed">{{ item.animalBreed }}</span>
              </div>
            </div>

            <!-- Col 2: Vétérinaire (ou Propriétaire côté vétérinaire) -->
            <div class="col-vet">
              @if (isVet()) {
                <div class="vet-text-wrap">
                  <span class="vet-name">{{ item.ownerName ? 'Propriétaire : ' + item.ownerName : item.veterinarianName }}</span>
                  <span class="vet-clinic">{{ item.veterinarianName }}{{ item.clinicName ? ' · ' + item.clinicName : '' }}</span>
                </div>
              } @else {
                <div class="vet-avatar-wrap">
                  @if (item.vetAvatarUrl) {
                    <img [src]="item.vetAvatarUrl" [alt]="item.veterinarianName" class="vet-avatar-img" (error)="onVetAvatarErr($event)" />
                  }
                </div>
                <div class="vet-text-wrap">
                  <span class="vet-name">{{ item.veterinarianName }}</span>
                  @if (item.clinicName) {
                    <span class="vet-clinic">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#64748b" stroke-width="2.2">
                        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                        <circle cx="12" cy="10" r="3"></circle>
                      </svg>
                      <span>{{ item.clinicName }}</span>
                    </span>
                  }
                </div>
              }
            </div>

            <!-- Col 3: Date & Heure -->
            <div class="col-datetime">
              <div class="datetime-item date">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                  <line x1="16" y1="2" x2="16" y2="6"></line>
                  <line x1="8" y1="2" x2="8" y2="6"></line>
                  <line x1="3" y1="10" x2="21" y2="10"></line>
                </svg>
                <span>{{ item.consultationDate }}</span>
              </div>
              <div class="datetime-item time">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#64748b" stroke-width="2.2">
                  <circle cx="12" cy="12" r="10"></circle>
                  <polyline points="12 6 12 12 16 14"></polyline>
                </svg>
                <span>{{ item.consultationTime }}</span>
              </div>
            </div>

            <!-- Col 4: Motif -->
            <div class="col-motif">
              <span class="column-micro-label">Motif</span>
              <span class="motif-value">{{ item.motif }}</span>
            </div>

            <!-- Col 5: Diagnostic -->
            <div class="col-diagnostic">
              <span class="column-micro-label">{{ item.isAppointment ? 'Statut' : 'Diagnostic' }}</span>
              @if (item.isAppointment) {
                <div class="diag-status-wrap scheduled">
                  <span class="diag-check">●</span>
                  <span class="diag-text">{{ getAppointmentStatusLabel(item.appointmentStatus) }}</span>
                </div>
              } @else if (item.diagnosticStatus === 'healthy' || item.diagnosticStatus === 'cured') {
                <div class="diag-status-wrap healthy">
                  <span class="diag-check">✓</span>
                  <span class="diag-text">{{ item.diagnosis }}</span>
                </div>
              } @else {
                <div class="diag-status-wrap warning">
                  <span class="diag-warning-icon">⚠</span>
                  <span class="diag-text">{{ item.diagnosis }}</span>
                </div>
              }
            </div>

            <!-- Col 6: Actions (Never cut off!) -->
            <div class="col-actions" style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;">
              <button type="button" class="btn-voir-detail" (click)="openDetailModal(item)">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                  <circle cx="12" cy="12" r="3"></circle>
                </svg>
                <span>Voir le détail</span>
              </button>
              @if (!isVet() && item.isAppointment && item.appointmentRef && (item.appointmentStatus === 'CONFIRMED' || item.appointmentStatus === 'PENDING')) {
                @if (item.appointmentStatus === 'CONFIRMED') {
                  <button type="button" class="btn-appt-edit" (click)="openModifyAppointmentModal(item.appointmentRef!)">
                    Modifier
                  </button>
                }
                <button type="button" class="btn-appt-cancel" (click)="cancelAppointment(item.appointmentRef!)">
                  Annuler
                </button>
              }
            </div>
          </div>
        }

        @if (filteredConsultations().length === 0) {
          <div class="empty-state-card">
            <div class="empty-icon">🔍</div>
            <h3>Aucune consultation ne correspond à vos filtres</h3>
            <p>Essayez de réinitialiser vos critères de recherche.</p>
            <button type="button" class="btn-reset-empty" (click)="resetFilters()">
              Réinitialiser les filtres
            </button>
          </div>
        }
      </section>

      <!-- 4. BOTTOM STATS & ADVICE ROW -->
      <section class="bottom-stats-row">
        <!-- 1. Total Consultations -->
        <div class="stat-pill-card">
          <div class="pill-icon stethoscope">
            <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" width="22" height="22">
              <path d="M4.5 3v5a4.5 4.5 0 0 0 9 0V3"></path>
              <path d="M9 12.5a6 6 0 0 0 6 6h1a4 4 0 0 0 4-4v-1.5"></path>
              <circle cx="20" cy="13" r="2"></circle>
            </svg>
          </div>
          <div class="pill-text">
            <span class="pill-num">{{ totalConsultationsCount() }}</span>
            <span class="pill-lbl">Consultations totales</span>
          </div>
        </div>

        <!-- 2. This Year -->
        <div class="stat-pill-card">
          <div class="pill-icon calendar">
            <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="20" height="20">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
              <line x1="16" y1="2" x2="16" y2="6"></line>
              <line x1="8" y1="2" x2="8" y2="6"></line>
              <line x1="3" y1="10" x2="21" y2="10"></line>
            </svg>
          </div>
          <div class="pill-text">
            <span class="pill-num">{{ thisYearCount() }}</span>
            <span class="pill-lbl">Cette année</span>
          </div>
        </div>

        <!-- 3. Health Status Summary -->
        <div class="stat-pill-card">
          <div class="pill-icon heart">
            <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" width="22" height="22">
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
            </svg>
          </div>
          <div class="pill-text">
            <span class="pill-lbl-bold">{{ healthSummaryLabel() }}</span>
          </div>
        </div>

        <!-- 4. Conseil / Espace praticien -->
        <div class="advice-card-item">
          <div class="advice-bulb-icon">{{ isVet() ? '🩺' : '💡' }}</div>
          <div class="advice-text-wrap">
            <span class="advice-title">{{ isVet() ? 'Patients autorisés' : 'Conseil' }}</span>
            <p class="advice-p">
              {{ isVet()
                ? 'Vos consultations et dossiers autorisés.'
                : 'Consultez régulièrement votre vétérinaire.' }}
            </p>
          </div>
          <div class="advice-paw-decor" aria-hidden="true">
            <img src="assets/images/green-paw-icon.png" alt="" class="advice-paw-img" (error)="$any($event.target).style.display='none'" />
          </div>
        </div>
      </section>

      <!-- 5. MODAL: DÉTAIL DE LA CONSULTATION -->
      @if (selectedConsultation) {
        <div class="modal-backdrop" (click)="closeDetailModal()">
          <div class="modal-card" (click)="$event.stopPropagation()">
            <div class="modal-header">
              <div class="modal-header-left">
                <span class="modal-icon">🩺</span>
                <div>
                  <h3 class="modal-title">
                    {{ selectedConsultation.isAppointment ? 'Détail du rendez-vous' : 'Détail de la consultation' }}
                  </h3>
                  <p class="modal-subtitle">{{ selectedConsultation.animalName }} · {{ selectedConsultation.consultationDate }}</p>
                </div>
              </div>
              <button type="button" class="btn-close-modal" (click)="closeDetailModal()">✕</button>
            </div>

            <div class="modal-body">
              @if (isVet()) {
                <div class="vet-modal-animal-hero">
                  <img
                    [src]="selectedConsultation.animalPhoto || getDefaultAnimalPhoto(selectedConsultation)"
                    [alt]="selectedConsultation.animalName"
                    class="vet-modal-pet-img"
                    (error)="$any($event.target).src = getDefaultAnimalPhoto(selectedConsultation)"
                  />
                  <div class="vet-modal-pet-meta">
                    <div class="vet-modal-pet-title">
                      <strong>{{ selectedConsultation.animalName }}</strong>
                      <span class="vet-modal-chip">{{ speciesLabel(selectedConsultation.animalDetails?.species) }}</span>
                      @if (selectedConsultation.animalBreed && selectedConsultation.animalBreed !== '—') {
                        <span class="vet-modal-chip subtle">{{ selectedConsultation.animalBreed }}</span>
                      }
                    </div>
                    <div class="vet-modal-owner-line">
                      👤 Propriétaire : <strong>{{ selectedConsultation.ownerName || 'Non renseigné' }}</strong>
                    </div>
                  </div>
                </div>

                @if (selectedConsultation.animalDetails; as petInfo) {
                  <div class="vet-modal-section-title">Informations de l’animal</div>
                  <div class="detail-grid vet-animal-grid">
                    <div class="detail-item">
                      <span class="item-label">Sexe &amp; Âge</span>
                      <span class="item-val">{{ selectedConsultation.animalGender === 'F' ? 'Femelle' : 'Mâle' }} · {{ petInfo.ageLabel || '—' }}</span>
                    </div>
                    <div class="detail-item">
                      <span class="item-label">Poids</span>
                      <span class="item-val">{{ petInfo.weightKg ? (petInfo.weightKg + ' kg') : '—' }}</span>
                    </div>
                    <div class="detail-item">
                      <span class="item-label">Numéro de puce</span>
                      <span class="item-val">{{ petInfo.microchipNumber || '—' }} <small *ngIf="petInfo.microchipStatus">({{ petInfo.microchipStatus }})</small></span>
                    </div>
                    <div class="detail-item">
                      <span class="item-label">Statut vaccinal</span>
                      <span class="item-val">{{ formatVaccinationStatus(petInfo.vaccinationStatus) }}</span>
                    </div>
                    <div class="detail-item">
                      <span class="item-label">Stérilisé</span>
                      <span class="item-val">{{ petInfo.isSterilized === true ? 'Oui' : petInfo.isSterilized === false ? 'Non' : '—' }}</span>
                    </div>
                    <div class="detail-item">
                      <span class="item-label">État général</span>
                      <span class="item-val">{{ petInfo.healthStatus || '—' }}</span>
                    </div>
                    <div class="detail-item full-width" *ngIf="petInfo.declaredVaccines">
                      <span class="item-label">Vaccins déclarés</span>
                      <span class="item-val">{{ petInfo.declaredVaccines }}</span>
                    </div>
                    <div class="detail-item" *ngIf="petInfo.healthConditions">
                      <span class="item-label">Problèmes de santé</span>
                      <span class="item-val">{{ petInfo.healthConditions }}</span>
                    </div>
                    <div class="detail-item" *ngIf="petInfo.allergies">
                      <span class="item-label">Allergies</span>
                      <span class="item-val">{{ petInfo.allergies }}</span>
                    </div>
                    <div class="detail-item full-width" *ngIf="petInfo.currentMedications">
                      <span class="item-label">Médicaments actuels</span>
                      <span class="item-val">{{ petInfo.currentMedications }}</span>
                    </div>
                    <div class="detail-item full-width" *ngIf="petInfo.additionalNotes">
                      <span class="item-label">Notes médicales (dossier)</span>
                      <span class="item-val">{{ petInfo.additionalNotes }}</span>
                    </div>
                  </div>
                }

                <div class="vet-modal-section-title">Détails de la consultation</div>
              }
              <div class="detail-grid">
                <div class="detail-item" *ngIf="!isVet()">
                  <span class="item-label">Animal</span>
                  <span class="item-val"><strong>{{ selectedConsultation.animalName }}</strong> ({{ selectedConsultation.animalBreed }})</span>
                </div>
                <div class="detail-item">
                  <span class="item-label">Vétérinaire</span>
                  <span class="item-val"><strong>{{ selectedConsultation.veterinarianName }}</strong></span>
                </div>
                <div class="detail-item">
                  <span class="item-label">Clinique</span>
                  <span class="item-val">{{ selectedConsultation.clinicName || '—' }}</span>
                </div>
                <div class="detail-item">
                  <span class="item-label">Date &amp; Heure</span>
                  <span class="item-val">{{ selectedConsultation.consultationDate }} à {{ selectedConsultation.consultationTime }}</span>
                </div>
                <div class="detail-item">
                  <span class="item-label">Motif</span>
                  <span class="item-val font-semibold">{{ selectedConsultation.motif }}</span>
                </div>
                <div class="detail-item">
                  <span class="item-label">{{ selectedConsultation.isAppointment ? 'Statut' : 'Diagnostic' }}</span>
                  <span class="item-val font-bold text-emerald-700">
                    {{ selectedConsultation.isAppointment
                      ? getAppointmentStatusLabel(selectedConsultation.appointmentStatus)
                      : selectedConsultation.diagnosis }}
                  </span>
                </div>
                @if (!selectedConsultation.isAppointment) {
                  <div class="detail-item full-width">
                  <span class="item-label">Traitement prescrit</span>
                  <span class="item-val">{{ selectedConsultation.treatment || '—' }}</span>
                  </div>
                }
                <div class="detail-item full-width">
                  <span class="item-label">{{ selectedConsultation.isAppointment ? 'Notes du rendez-vous' : 'Notes cliniques' }}</span>
                  <span class="item-val">
                    {{ selectedConsultation.notes || '—' }}
                  </span>
                </div>
              </div>

              @if (isVet() && selectedConsultation.animalConsultations && selectedConsultation.animalConsultations.length > 0) {
                <div class="vet-modal-section-title">Vos consultations effectuées sur {{ selectedConsultation.animalName }}</div>
                <div class="vet-modal-history-list">
                  @for (c of selectedConsultation.animalConsultations; track $index) {
                    <div class="vet-modal-history-row">
                      <div class="vmh-top">
                        <strong>{{ c.date }} <span *ngIf="c.time !== '—'">· {{ c.time }}</span></strong>
                        <span class="vmh-diag">{{ c.diagnosis }}</span>
                      </div>
                      <div class="vmh-sub" *ngIf="c.treatment && c.treatment !== '—'">Traitement : {{ c.treatment }}</div>
                      <div class="vmh-sub" *ngIf="c.notes && c.notes !== '—'">Notes : {{ c.notes }}</div>
                    </div>
                  }
                </div>
              }
            </div>

            <div class="modal-footer">
              @if (!isVet() && selectedConsultation.isAppointment && selectedConsultation.appointmentRef && (selectedConsultation.appointmentStatus === 'CONFIRMED' || selectedConsultation.appointmentStatus === 'PENDING')) {
                @if (selectedConsultation.appointmentStatus === 'CONFIRMED') {
                  <button type="button" class="btn-appt-edit" (click)="openModifyAppointmentModal(selectedConsultation.appointmentRef!); closeDetailModal()">
                    Modifier
                  </button>
                }
                <button type="button" class="btn-appt-cancel" (click)="cancelAppointment(selectedConsultation.appointmentRef!); closeDetailModal()">
                  Annuler
                </button>
              }
              <button type="button" class="btn-open-pet-carnet" (click)="goToAnimalCarnet(selectedConsultation)">
                Carnet
              </button>
            </div>
          </div>
        </div>
      }

      <!-- 6. MODAL: MODIFIER / REPROGRAMMER RENDEZ-VOUS (PATCH /api/v1/appointments/{id}) -->
      @if (editingAppointment) {
        <div class="modal-backdrop" (click)="closeModifyModal()">
          <div class="modal-card" (click)="$event.stopPropagation()">
            <div class="modal-header">
              <div class="modal-header-left">
                <span class="modal-icon">📅</span>
                <div>
                  <h3 class="modal-title">Modifier le rendez-vous</h3>
                  <p class="modal-subtitle">Dr. {{ editingAppointment.vetFullName }} · Actuellement le {{ formatAppointmentDate(editingAppointment.slotStartTime) }} à {{ formatAppointmentTime(editingAppointment.slotStartTime) }}</p>
                </div>
              </div>
              <button type="button" class="btn-close-modal" (click)="closeModifyModal()">✕</button>
            </div>

            <div class="modal-body" style="display:flex;flex-direction:column;gap:14px;">
              <div class="detail-item">
                <span class="item-label">Nouvelle date (optionnel)</span>
                <input type="date" [(ngModel)]="modifyDate" (change)="loadModifySlots()" class="modify-input" />
              </div>

              @if (modifySlotsLoading) {
                <p style="margin:0;font-size:0.85rem;color:#64748b;">Chargement des créneaux disponibles...</p>
              } @else if (modifyAvailableSlots.length > 0) {
                <div class="detail-item">
                  <span class="item-label">Choisir un nouveau créneau (optionnel)</span>
                  <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    @for (slot of modifyAvailableSlots; track slot.id) {
                      <button
                        type="button"
                        class="btn-slot-chip"
                        [class.selected]="modifyNewSlotId === slot.id"
                        (click)="modifyNewSlotId = (modifyNewSlotId === slot.id ? null : slot.id)">
                        {{ formatAppointmentTime(slot.startTime) }}
                      </button>
                    }
                  </div>
                </div>
              } @else {
                <p style="margin:0;font-size:0.83rem;color:#64748b;">Aucun autre créneau disponible à cette date (vous pouvez modifier uniquement les notes).</p>
              }

              <div class="detail-item">
                <span class="item-label">Notes pour le vétérinaire</span>
                <textarea [(ngModel)]="modifyNotes" rows="3" placeholder="Symptômes, précisions..." class="modify-input"></textarea>
              </div>
            </div>

            <div class="modal-footer">
              <button type="button" class="btn-modal-close" (click)="closeModifyModal()">Annuler</button>
              <button type="button" class="btn-open-pet-carnet" [disabled]="modifySaving" (click)="saveModifiedAppointment()">
                {{ modifySaving ? 'Enregistrement...' : 'Enregistrer' }}
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .consultations-page {
      max-width: 1320px;
      margin: 0 auto;
      padding: 24px 28px 60px;
      display: flex;
      flex-direction: column;
      gap: 22px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
    }

    /* 1. HERO BANNER */
    .consultations-banner {
      position: relative;
      background: linear-gradient(105deg, #e6fcf5 0%, #d3f9ec 45%, #c1f4e5 100%);
      border-radius: 28px;
      padding: 38px 44px;
      min-height: 200px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      overflow: hidden;
      box-shadow: 0 4px 20px rgba(16, 185, 129, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.7);
    }

    .banner-bg-decor {
      position: absolute;
      inset: 0;
      pointer-events: none;
      z-index: 1;

      .bg-wave-img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
    }

    .banner-left-content {
      position: relative;
      z-index: 2;
      max-width: 580px;
    }

    .banner-title-row {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 8px;

      .banner-paw-icon {
        flex-shrink: 0;
      }

      .banner-title {
        font-size: 2.25rem;
        font-weight: 800;
        color: #064e3b;
        margin: 0;
        letter-spacing: -0.02em;
      }
    }

    .banner-subtitle {
      font-size: 1.05rem;
      color: #046c4e;
      margin: 0 0 24px 0;
      font-weight: 500;
    }

    .banner-actions-row {
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .btn-retour-petpass {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 10px 22px;
      background: #044e3f;
      color: #ffffff;
      font-size: 0.92rem;
      font-weight: 700;
      border: none;
      border-radius: 9999px;
      cursor: pointer;
      transition: all 0.2s ease;
      box-shadow: 0 2px 10px rgba(4, 78, 63, 0.2);

      &:hover {
        background: #022c24;
        transform: translateY(-1px);
        box-shadow: 0 4px 14px rgba(4, 78, 63, 0.3);
      }
    }

    .banner-pets-wrapper {
      position: relative;
      z-index: 2;
      flex-shrink: 0;
      margin-right: 10px;

      .banner-pets-cutout {
        height: 190px;
        width: auto;
        object-fit: contain;
        filter: drop-shadow(0 10px 18px rgba(0, 0, 0, 0.12));
      }
    }

    /* 2. FILTERS TOOLBAR CARD */
    .filters-toolbar-card {
      background: #ffffff;
      border: 1px solid #eef2f6;
      border-radius: 22px;
      padding: 16px 24px;
      box-shadow: 0 2px 12px rgba(0, 0, 0, 0.025);
      display: flex;
      align-items: flex-end;
      gap: 16px;
      flex-wrap: wrap;
    }

    .filter-paw-badge {
      width: 44px;
      height: 44px;
      border-radius: 14px;
      background: #ecfdf5;
      border: 1.5px solid #d1fae5;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      margin-bottom: 2px;
    }

    .filter-inputs-group {
      display: flex;
      align-items: flex-end;
      gap: 14px;
      flex: 1;
      flex-wrap: wrap;
    }

    .filter-field {
      display: flex;
      flex-direction: column;
      gap: 5px;
      flex: 1 1 185px;
      min-width: 175px;

      .filter-label {
        font-size: 0.8rem;
        font-weight: 700;
        color: #1e293b;
        letter-spacing: -0.1px;
      }

      .select-container {
        position: relative;
        display: flex;
        align-items: center;
        width: 100%;

        .clean-select {
          width: 100%;
          appearance: none;
          -webkit-appearance: none;
          padding: 10px 32px 10px 14px;
          border-radius: 12px;
          border: 1.5px solid #e2e8f0;
          background: #f8fafc;
          font-size: 0.88rem;
          font-weight: 600;
          color: #0f172a;
          cursor: pointer;
          outline: none;
          transition: all 0.18s ease;

          &:hover {
            border-color: #cbd5e1;
            background: #ffffff;
          }

          &:focus {
            border-color: #059669;
            background: #ffffff;
            box-shadow: 0 0 0 3px rgba(5, 150, 105, 0.12);
          }
        }

        .select-arrow {
          position: absolute;
          right: 12px;
          width: 15px;
          height: 15px;
          color: #64748b;
          pointer-events: none;
        }
      }
    }

    .filter-buttons-group {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-shrink: 0;
      margin-bottom: 2px;
    }

    .btn-apply-filters {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 11px 20px;
      background: #044e3f;
      color: #ffffff;
      font-size: 0.88rem;
      font-weight: 700;
      border: none;
      border-radius: 12px;
      cursor: pointer;
      transition: all 0.2s ease;
      white-space: nowrap;
      box-shadow: 0 2px 8px rgba(4, 78, 63, 0.18);

      &:hover {
        background: #022c24;
        transform: translateY(-1px);
        box-shadow: 0 4px 12px rgba(4, 78, 63, 0.25);
      }
    }

    .btn-reset-filters {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 10px 18px;
      background: #ffffff;
      color: #059669;
      border: 1.5px solid #a7f3d0;
      border-radius: 12px;
      font-size: 0.88rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s ease;
      white-space: nowrap;

      &:hover {
        background: #ecfdf5;
        border-color: #059669;
      }
    }

    /* 3. CONSULTATIONS LIST CARDS */
    .consultations-list-container {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .consultation-row-card {
      background: #ffffff;
      border: 1px solid #edf2f7;
      border-radius: 20px;
      padding: 16px 24px;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.02);
      display: grid;
      grid-template-columns: minmax(160px, 1.4fr) minmax(180px, 1.6fr) minmax(140px, 1.1fr) minmax(130px, 1.1fr) minmax(150px, 1.2fr) minmax(135px, auto);
      align-items: center;
      gap: 20px;
      transition: all 0.2s ease;

      &:hover {
        border-color: #cbd5e1;
        box-shadow: 0 6px 20px rgba(0, 0, 0, 0.045);
        transform: translateY(-1px);
      }
    }

    /* Col 1: Animal */
    .col-animal {
      display: flex;
      align-items: center;
      gap: 12px;

      .animal-avatar-wrap {
        width: 52px;
        height: 52px;
        border-radius: 15px;
        overflow: hidden;
        background: #f1f5f9;
        flex-shrink: 0;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);

        .animal-avatar-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
      }

      .animal-text-wrap {
        display: flex;
        flex-direction: column;
        line-height: 1.25;

        .animal-name-gender {
          display: flex;
          align-items: center;
          gap: 6px;

          .animal-name {
            font-size: 1.12rem;
            font-weight: 800;
            color: #0f172a;
          }

          .gender-icon-img {
            width: 18px;
            height: 18px;
            object-fit: contain;
            flex-shrink: 0;
          }
        }

        .animal-breed {
          font-size: 0.85rem;
          color: #64748b;
          font-weight: 500;
          margin-top: 2px;
        }
      }
    }

    /* Col 2: Vet */
    .col-vet {
      display: flex;
      align-items: center;
      gap: 12px;

      .vet-avatar-wrap {
        width: 44px;
        height: 44px;
        border-radius: 50%;
        overflow: hidden;
        background: #e2e8f0;
        flex-shrink: 0;
        border: 2px solid #f8fafc;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.06);

        .vet-avatar-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
      }

      .vet-text-wrap {
        display: flex;
        flex-direction: column;
        line-height: 1.25;

        .vet-name {
          font-size: 0.98rem;
          font-weight: 700;
          color: #0f172a;
        }

        .vet-clinic {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font-size: 0.82rem;
          color: #64748b;
          font-weight: 500;
          margin-top: 2px;
        }
      }
    }

    /* Col 3: Date & Time */
    .col-datetime {
      display: flex;
      flex-direction: column;
      gap: 4px;

      .datetime-item {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 0.88rem;
        font-weight: 600;

        &.date {
          color: #1e293b;
        }

        &.time {
          color: #64748b;
          font-size: 0.82rem;
          font-weight: 500;
        }
      }
    }

    /* Col 4: Motif */
    .col-motif {
      display: flex;
      flex-direction: column;
      gap: 4px;

      .column-micro-label {
        font-size: 0.78rem;
        color: #94a3b8;
        font-weight: 600;
      }

      .motif-value {
        font-size: 0.95rem;
        font-weight: 700;
        color: #0f172a;
      }
    }

    /* Col 5: Diagnostic */
    .col-diagnostic {
      display: flex;
      flex-direction: column;
      gap: 4px;

      .column-micro-label {
        font-size: 0.78rem;
        color: #94a3b8;
        font-weight: 600;
      }

      .diag-status-wrap {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 0.92rem;
        font-weight: 700;

        &.healthy {
          color: #059669;

          .diag-check {
            font-size: 1rem;
            font-weight: 900;
          }
        }

        &.warning {
          color: #d97706;

          .diag-warning-icon {
            font-size: 0.95rem;
          }
        }

        &.scheduled {
          color: #0284c7;

          .diag-check {
            font-size: 0.6rem;
          }
        }
      }
    }

    /* Col 6: Actions */
    .col-actions {
      display: flex;
      justify-content: flex-end;

      .btn-voir-detail {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 9px 18px;
        background: transparent;
        border: 1.5px solid #a7f3d0;
        border-radius: 9999px;
        color: #059669;
        font-size: 0.86rem;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.2s ease;
        white-space: nowrap;

        &:hover {
          background: #044e3f;
          border-color: #044e3f;
          color: #ffffff;
          box-shadow: 0 3px 10px rgba(4, 78, 63, 0.2);
          transform: translateY(-1px);
        }
      }
    }

    /* Empty state */
    .appointments-load-error {
      padding: 14px 18px;
      border: 1px solid #fecaca;
      border-radius: 12px;
      background: #fef2f2;
      color: #b91c1c;
      font-size: 0.9rem;
      font-weight: 600;
    }

    .empty-state-card {
      background: #ffffff;
      border: 1.5px dashed #cbd5e1;
      border-radius: 20px;
      padding: 50px 24px;
      text-align: center;

      .empty-icon {
        font-size: 2.2rem;
        margin-bottom: 12px;
      }

      h3 {
        font-size: 1.2rem;
        font-weight: 800;
        color: #0f172a;
        margin: 0 0 6px 0;
      }

      p {
        color: #64748b;
        font-size: 0.9rem;
        margin: 0 0 16px 0;
      }

      .btn-reset-empty {
        padding: 9px 20px;
        background: #059669;
        color: #ffffff;
        border: none;
        border-radius: 9999px;
        font-weight: 700;
        font-size: 0.88rem;
        cursor: pointer;
      }
    }

    /* 4. BOTTOM STATS ROW */
    .bottom-stats-row {
      display: grid;
      grid-template-columns: 1fr 1fr 1.3fr 2.2fr;
      gap: 16px;
      align-items: stretch;
    }

    .stat-pill-card {
      background: #ffffff;
      border: 1px solid #eef2f6;
      border-radius: 20px;
      padding: 16px 20px;
      display: flex;
      align-items: center;
      gap: 14px;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.02);

      .pill-icon {
        width: 44px;
        height: 44px;
        border-radius: 13px;
        background: #ecfdf5;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }

      .pill-text {
        display: flex;
        flex-direction: column;
        line-height: 1.25;

        .pill-num {
          font-size: 1.4rem;
          font-weight: 800;
          color: #0f172a;
        }

        .pill-lbl {
          font-size: 0.84rem;
          color: #64748b;
          font-weight: 600;
        }

        .pill-lbl-bold {
          font-size: 0.96rem;
          font-weight: 800;
          color: #0f172a;
        }
      }
    }

    .advice-card-item {
      background: linear-gradient(120deg, #ecfdf5 0%, #d1fae5 100%);
      border: 1.5px solid #a7f3d0;
      border-radius: 20px;
      padding: 14px 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      position: relative;
      overflow: hidden;

      .advice-bulb-icon {
        width: 38px;
        height: 38px;
        border-radius: 12px;
        background: #ffffff;
        box-shadow: 0 2px 8px rgba(5, 150, 105, 0.12);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 1.2rem;
        flex-shrink: 0;
      }

      .advice-text-wrap {
        flex: 1;
        min-width: 0;

        .advice-title {
          display: block;
          font-size: 0.88rem;
          font-weight: 800;
          color: #065f46;
        }

        .advice-p {
          font-size: 0.8rem;
          font-weight: 500;
          color: #047857;
          margin: 2px 0 0 0;
          line-height: 1.3;
        }
      }

      .advice-paw-decor {
        width: 34px;
        height: 34px;
        border-radius: 10px;
        background: rgba(255, 255, 255, 0.72);
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }

      .advice-paw-img {
        width: 22px;
        height: 22px;
        object-fit: contain;
      }
    }

    /* 5. MODAL */
    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.45);
      backdrop-filter: blur(4px);
      z-index: 9999;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }

    .modal-card {
      background: #ffffff;
      border-radius: 24px;
      width: 100%;
      max-width: 660px;
      max-height: 90vh;
      display: flex;
      flex-direction: column;
      box-shadow: 0 20px 45px rgba(0, 0, 0, 0.16);
      overflow: hidden;
      animation: modalPop 0.2s cubic-bezier(0.16, 1, 0.3, 1);

      .modal-body {
        overflow-y: auto;
      }
    }

    @keyframes modalPop {
      from {
        transform: scale(0.94);
        opacity: 0;
      }
      to {
        transform: scale(1);
        opacity: 1;
      }
    }

    .modal-header {
      padding: 20px 24px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      display: flex;
      align-items: center;
      justify-content: space-between;

      .modal-header-left {
        display: flex;
        align-items: center;
        gap: 12px;

        .modal-icon {
          font-size: 1.5rem;
        }

        .modal-title {
          font-size: 1.18rem;
          font-weight: 800;
          color: #0f172a;
          margin: 0;
        }

        .modal-subtitle {
          font-size: 0.84rem;
          color: #64748b;
          margin: 2px 0 0 0;
        }
      }

      .btn-close-modal {
        background: transparent;
        border: none;
        font-size: 1.2rem;
        color: #94a3b8;
        cursor: pointer;

        &:hover {
          color: #0f172a;
        }
      }
    }

    .modal-body {
      padding: 24px;

      .detail-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 14px;

        .detail-item {
          display: flex;
          flex-direction: column;
          gap: 4px;

          &.full-width {
            grid-column: 1 / -1;
          }

          .item-label {
            font-size: 0.78rem;
            color: #64748b;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.4px;
          }

          .item-val {
            font-size: 0.92rem;
            color: #0f172a;
          }
        }
      }
    }

    .modal-footer {
      padding: 16px 24px;
      background: #f8fafc;
      border-top: 1px solid #e2e8f0;
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 10px;
      flex-wrap: wrap;

      .btn-appt-edit,
      .btn-appt-cancel,
      .btn-open-pet-carnet,
      .btn-modal-close {
        min-width: 120px;
        padding: 10px 16px;
        border-radius: 9999px;
        font-size: 0.88rem;
        font-weight: 700;
        cursor: pointer;
        text-align: center;
      }

      .btn-appt-edit {
        background: #ecfdf5;
        color: #047857;
        border: 1px solid #a7f3d0;
        &:hover { background: #d1fae5; }
      }

      .btn-appt-cancel {
        background: #fef2f2;
        color: #dc2626;
        border: 1px solid #fecaca;
        &:hover { background: #fee2e2; }
      }

      .btn-open-pet-carnet {
        background: #044e3f;
        color: #ffffff;
        border: 1px solid #044e3f;
        &:hover { background: #022c24; }
      }

      .btn-modal-close {
        background: #ffffff;
        color: #64748b;
        border: 1px solid #cbd5e1;
        &:hover { background: #f1f5f9; }
      }
    }

    .vet-modal-animal-hero {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 12px 14px;
      background: #f0fdf4;
      border: 1px solid #bbf7d0;
      border-radius: 14px;
      margin-bottom: 14px;
    }

    .vet-modal-pet-img {
      width: 56px;
      height: 56px;
      border-radius: 50%;
      object-fit: cover;
      border: 2px solid #059669;
      flex-shrink: 0;
    }

    .vet-modal-pet-meta {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }

    .vet-modal-pet-title {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      font-size: 1rem;
      color: #091e3a;
    }

    .vet-modal-chip {
      padding: 2px 8px;
      border-radius: 9999px;
      background: #059669;
      color: #fff;
      font-size: 0.7rem;
      font-weight: 700;
      &.subtle {
        background: #dcfce7;
        color: #065f46;
      }
    }

    .vet-modal-owner-line {
      font-size: 0.84rem;
      color: #065f46;
    }

    .vet-modal-section-title {
      font-size: 0.78rem;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #047857;
      margin: 12px 0 8px;
      padding-bottom: 4px;
      border-bottom: 1px solid #e2e8f0;
    }

    .vet-animal-grid {
      margin-bottom: 8px;
    }

    .vet-modal-history-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-top: 6px;
    }

    .vet-modal-history-row {
      padding: 9px 12px;
      border-radius: 10px;
      border: 1px solid #e2e8f0;
      background: #f8fafc;
      .vmh-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        font-size: 0.82rem;
        color: #091e3a;
      }
      .vmh-diag {
        font-weight: 700;
        color: #047857;
      }
      .vmh-sub {
        font-size: 0.77rem;
        color: #475569;
        margin-top: 2px;
      }
    }

    .btn-appt-edit {
      padding: 7px 14px;
      background: #ecfdf5;
      color: #047857;
      border: 1px solid #a7f3d0;
      border-radius: 9999px;
      font-size: 0.82rem;
      font-weight: 700;
      cursor: pointer;
      &:hover { background: #d1fae5; }
    }

    .btn-appt-cancel {
      padding: 7px 14px;
      background: #fef2f2;
      color: #dc2626;
      border: 1px solid #fecaca;
      border-radius: 9999px;
      font-size: 0.82rem;
      font-weight: 700;
      cursor: pointer;
      &:hover { background: #fee2e2; }
    }

    .modify-input {
      width: 100%;
      padding: 9px 12px;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      font: inherit;
      font-size: 0.9rem;
      box-sizing: border-box;
    }

    .btn-slot-chip {
      padding: 6px 12px;
      border-radius: 9999px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      font-size: 0.82rem;
      font-weight: 600;
      color: #334155;
      cursor: pointer;
      &.selected {
        background: #059669;
        border-color: #059669;
        color: #ffffff;
      }
    }

    @media (max-width: 1150px) {
      .filters-toolbar-card {
        flex-wrap: wrap;
      }

      .consultation-row-card {
        grid-template-columns: 1fr 1fr;
        gap: 14px;
      }

      .col-actions {
        justify-content: flex-start;
      }

      .bottom-stats-row {
        grid-template-columns: 1fr 1fr;
      }
    }
  `]
})
export class PetPassConsultationsComponent implements OnInit {
  readonly speciesLabel = formatSpeciesLabel;

  private readonly petPassService = inject(PetPassService);
  private readonly vetService = inject(VetService);
  private readonly authService = inject(AuthService);
  private readonly searchService = inject(SearchService);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly http = inject(HttpClient);

  /** Le vétérinaire consulte les consultations depuis son espace professionnel dédié. */
  readonly isVet = computed(() => (this.authService.userRole() || '').toUpperCase() === 'VETERINAIRE');
  /** Patients autorisés du vétérinaire (données PostgreSQL PetPass). */
  private readonly vetPatients = signal<Animal[]>([]);
  private readonly ownVetIds = signal<number[]>([]);
  private readonly ownVetNameKeys = signal<string[]>([]);

  readonly appointments = signal<AppointmentResponse[]>([]);
  readonly appointmentsError = signal('');

  back = output<void>();
  openCarnet = output<Animal>();

  readonly filterAnimal = signal<string>('ALL');
  readonly filterVet = signal<string>('ALL');
  readonly filterPeriod = signal<string>('ALL');
  readonly filterType = signal<string>('ALL');

  // Avatars de profil des vétérinaires, résolus dynamiquement depuis PostgreSQL (auth_db)
  private readonly vetPhotoById = signal<Map<number, string>>(new Map());
  private readonly vetPhotoByName = signal<Map<string, string>>(new Map());

  selectedConsultation: DisplayConsultation | null = null;
  editingAppointment: AppointmentResponse | null = null;
  modifyDate = new Date().toISOString().slice(0, 10);
  modifyAvailableSlots: Slot[] = [];
  modifySlotsLoading = false;
  modifyNewSlotId: number | null = null;
  modifyNotes = '';
  modifySaving = false;

  ngOnInit(): void {
    this.loadAppointments();
    this.loadVetPhotos();
  }

  /**
   * Charge les avatars de profil des vétérinaires depuis PostgreSQL (auth_db)
   * et les indexe par identifiant et par nom complet pour la résolution des consultations.
   */
  private loadVetPhotos(): void {
    this.vetService.getVetProfiles().subscribe(vets => {
      const byId = new Map<number, string>();
      const byName = new Map<string, string>();
      (vets || []).forEach(v => {
        const pic = (v.avatarUrl || '').trim();
        if (!pic) return;
        if (v.id != null) byId.set(Number(v.id), pic);
        const key = this.normalizeVetName(`${v.prenom || ''} ${v.nom || ''}`);
        if (key) byName.set(key, pic);
      });
      this.vetPhotoById.set(byId);
      this.vetPhotoByName.set(byName);
    });
  }

  /** Résout la photo de profil d'un vétérinaire via PostgreSQL ; chaîne vide si aucune photo. */
  private resolveVetPhoto(vetId: number | null | undefined, vetName: string): string {
    if (vetId != null) {
      const byId = this.vetPhotoById().get(Number(vetId));
      if (byId) return byId;
    }
    const key = this.normalizeVetName(vetName);
    return key ? (this.vetPhotoByName().get(key) || '') : '';
  }

  private normalizeVetName(name: string): string {
    return (name || '')
      .replace(/^dr\.?\s+/i, '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /** La photo de profil n'a pas pu être chargée : on laisse l'emplacement vide. */
  onVetAvatarErr(e: Event): void {
    const img = e.target as HTMLImageElement;
    img.style.display = 'none';
    img.removeAttribute('src');
  }

  private loadAppointments(): void {
    if (this.isVet()) {
      this.loadVetData();
      return;
    }

    const ownerId = this.authService.currentUser()?.id;
    if (ownerId == null) {
      this.appointmentsError.set('Connectez-vous pour consulter vos rendez-vous.');
      return;
    }

    this.vetService.getAppointmentsByOwner(ownerId).subscribe({
      next: appointments => {
        this.appointments.set(appointments || []);
        this.appointmentsError.set('');
      },
      error: err => {
        console.error('Erreur lors du chargement des rendez-vous réservés:', err);
        this.appointmentsError.set('Les rendez-vous réservés ne sont pas disponibles pour le moment.');
      }
    });
  }

  /**
   * Chargement côté vétérinaire (PostgreSQL) :
   * - ses rendez-vous via VetBooking : GET /api/v1/appointments/vet/{vetId}
   * - ses patients autorisés et leurs dossiers médicaux via PetPass.
   */
  private loadVetData(): void {
    const user = this.authService.currentUser();
    const email = (this.authService.userEmail() || '').toLowerCase();
    const headers = this.authHeaders();

    this.http.get<any[]>('/api/v1/vets', { headers }).pipe(catchError(() => of([]))).subscribe(vets => {
      const matchedVet = (vets || []).find((v: any) => (v.email || '').toLowerCase() === email);
      const vetIds: number[] = [];
      if (matchedVet?.id != null) vetIds.push(Number(matchedVet.id));
      if (user?.id != null && !vetIds.includes(Number(user.id))) vetIds.push(Number(user.id));

      const nameCandidates = [
        matchedVet ? `${matchedVet.firstName || ''} ${matchedVet.lastName || ''}` : '',
        matchedVet ? `${matchedVet.lastName || ''} ${matchedVet.firstName || ''}` : '',
        user ? `${user.prenom || ''} ${user.nom || ''}` : '',
        user ? `${user.nom || ''} ${user.prenom || ''}` : '',
      ]
        .map(n => this.normalizeVetName(n))
        .filter((n, idx, arr) => !!n && arr.indexOf(n) === idx);

      this.ownVetIds.set(vetIds);
      this.ownVetNameKeys.set(nameCandidates);

      if (matchedVet?.id != null) {
        this.vetService.getAppointmentsByVet(Number(matchedVet.id)).subscribe({
          next: appointments => {
            this.appointments.set(appointments || []);
            this.appointmentsError.set('');
          },
          error: err => {
            console.error('Erreur lors du chargement des rendez-vous du vétérinaire:', err);
            this.appointmentsError.set('Les rendez-vous ne sont pas disponibles pour le moment.');
          }
        });
      } else {
        this.appointments.set([]);
        this.appointmentsError.set('');
      }

      if (vetIds.length > 0 || !!email) {
        this.loadVetPatients(headers, email, vetIds);
      } else {
        this.appointmentsError.set('Profil vétérinaire introuvable.');
      }
    });
  }

  private authHeaders(): HttpHeaders {
    const token = this.authService.token();
    return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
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

  private isOwnVetRecord(record: any): boolean {
    if (!this.isVet()) return true;
    const vetIds = this.ownVetIds();
    if (record?.veterinarianId != null && vetIds.includes(Number(record.veterinarianId))) {
      return true;
    }
    const recNameKey = this.normalizeVetName(record?.veterinarianName || '');
    if (!recNameKey) return false;
    return this.ownVetNameKeys().includes(recNameKey);
  }

  /** Charge les patients pour lesquels le vétérinaire possède une autorisation valide (PetPass). */
  private loadVetPatients(headers: HttpHeaders, vetEmail: string, vetIds: number[]): void {
    this.http.get<any[]>('/api/v1/animals', { headers }).pipe(catchError(() => of([]))).subscribe(animals => {
      const list = (animals || []) as any[];
      if (list.length === 0) {
        this.vetPatients.set([]);
        this.petPassService.allMedicalRecords.set(new Map());
        return;
      }

      const todayIso = new Date().toISOString().slice(0, 10);
      const isAuthorized = (a: any) => {
        const idMatch = vetIds.includes(Number(a.veterinarianId));
        const emailMatch = !!vetEmail && !!a.veterinarianEmail && String(a.veterinarianEmail).toLowerCase() === vetEmail;
        const exp = String(a.expiryDate || a.expiresAt || '').split('T')[0];
        const notExpired = a.expired !== true && (!exp || exp >= todayIso);
        return (idMatch || emailMatch) && notExpired && ['APPROVED', 'ACTIVE', 'ACTIF'].includes(String(a.status || '').toUpperCase());
      };

      forkJoin(list.map(a =>
        this.http.get<any[]>(`/api/v1/animals/${a.id}/authorizations`, { headers }).pipe(catchError(() => of([])))
      )).subscribe((authsPerAnimal: any[][]) => {
        const authorized = list
          .filter((_, idx) => (authsPerAnimal[idx] || []).some(isAuthorized))
          .map(a => ({
            ...a,
            weightKg: a.weight ?? a.weightKg,
            microchipNumber: a.microchipId ?? a.microchipNumber,
            photoUrl: this.fixPhotoUrl(a.photoUrl)
          }));
        this.vetPatients.set(authorized as Animal[]);
        this.loadVetRecords(authorized, headers);
      });
    });
  }

  /** Charge les comptes rendus médicaux des patients autorisés (PetPass / PostgreSQL). */
  private loadVetRecords(animals: any[], headers: HttpHeaders): void {
    if (!animals.length) {
      this.petPassService.allMedicalRecords.set(new Map());
      return;
    }
    forkJoin(animals.map(a =>
      this.http.get<any[]>(`/api/v1/animals/${a.id}/medical-records`, { headers }).pipe(catchError(() => of([])))
    )).subscribe((lists: any[][]) => {
      const map = new Map<number, any[]>();
      animals.forEach((a, idx) => map.set(Number(a.id), lists[idx] || []));
      this.petPassService.allMedicalRecords.set(map);
    });
  }

  // Animaux réels issus de PostgreSQL : ceux du propriétaire, ou les patients autorisés d'un vétérinaire
  readonly myPets = computed<Animal[]>(() => {
    return this.isVet() ? this.vetPatients() : this.petPassService.animals();
  });

  // Données réelles issues de PostgreSQL
  readonly allConsultations = computed<DisplayConsultation[]>(() => {
    const isVet = this.isVet();
    const pets = this.myPets();
    const authorizedIds = new Set(pets.map(p => Number(p.id)));
    const recordsMap = this.petPassService.allMedicalRecords();
    const list: DisplayConsultation[] = [];

    for (const pet of pets) {
      const recs = recordsMap.get(pet.id);
      if (recs && recs.length > 0) {
        recs.forEach(r => {
          if (isVet && !this.isOwnVetRecord(r)) return;
          const dStr = r.consultationDate ? String(r.consultationDate) : '';
          let dateFormatted = '—';
          let timeFormatted = '—';
          if (dStr.includes('T')) {
            const [dPart, tPart] = dStr.split('T');
            const dArr = dPart.split('-');
            if (dArr.length === 3) dateFormatted = `${dArr[2]}/${dArr[1]}/${dArr[0]}`;
            if (tPart) timeFormatted = tPart.substring(0, 5);
          }

          const diag = r.diagnosis || '—';
          let diagStatus: 'healthy' | 'warning' | 'cured' = 'healthy';
          const diagLower = diag.toLowerCase();
          if (diagLower.includes('allergie') || diagLower.includes('problème') || diagLower.includes('attention')) {
            diagStatus = 'warning';
          } else if (diagLower.includes('guérison') || diagLower.includes('guéri')) {
            diagStatus = 'cured';
          }

          let motif = diag;
          if (r.notes && r.notes.includes('Motif:')) {
            const mMatch = r.notes.match(/Motif:\s*([^.]+)/);
            if (mMatch) motif = mMatch[1].trim();
          }

          const vetName = r.veterinarianName || '—';
          // Avatar de profil résolu depuis PostgreSQL ; vide si le vétérinaire n'a pas de photo
          const vetAvatarRec = this.resolveVetPhoto(r.veterinarianId, vetName);
          // Clinique issue du dossier médical (veterinarianName peut contenir la clinique après " — ")
          const clinicFromRecord = r.notes?.match(/Clinique[^.;]*/i)?.[0]?.trim() || '';

          list.push({
            id: r.id,
            animalId: pet.id,
            animalName: pet.name,
            animalGender: (pet.gender || 'M') as 'M' | 'F',
            animalBreed: pet.breed || '—',
            animalPhoto: pet.photoUrl,
            veterinarianName: vetName,
            clinicName: clinicFromRecord,
            vetAvatarUrl: vetAvatarRec,
            ownerName: (pet as any).ownerName || '',
            animalDetails: this.buildAnimalDetails(pet),
            consultationDate: dateFormatted,
            consultationTime: timeFormatted,
            motif: motif,
            diagnosis: diag,
            diagnosticStatus: diagStatus,
            treatment: r.treatment || '—',
            notes: r.notes || '—'
          });
        });
      }
    }

    for (const appointment of this.appointments()) {
      if (appointment.status !== 'CONFIRMED' && appointment.status !== 'PENDING' && appointment.status !== 'COMPLETED') continue;
      if (isVet && !authorizedIds.has(Number(appointment.petId))) continue;
      if (appointment.status === 'COMPLETED' && list.some(c => (c.notes || '').includes(`Rendez-vous #${appointment.id}`))) continue;

      const pet = pets.find(candidate => candidate.id === appointment.petId);
      const rawVetName = appointment.vetFullName?.trim() || '';
      const veterinarianName = rawVetName
        ? (/^dr\.?\s/i.test(rawVetName) ? rawVetName : `Dr. ${rawVetName}`)
        : '—';

      // Clinique issue du rendez-vous
      let clinicName = appointment.vetClinicName || '';
      // Enrichir avec la ville si disponible
      if (appointment.vetCity && clinicName && !clinicName.includes(appointment.vetCity)) {
        clinicName = `${clinicName} — ${appointment.vetCity}`;
      }
      // Avatar de profil résolu depuis PostgreSQL ; vide si le vétérinaire n'a pas de photo
      const vetAvatarUrl = this.resolveVetPhoto(appointment.vetId, veterinarianName);

      list.push({
        id: -appointment.id,
        animalId: pet?.id ?? 0,
        animalName: pet?.name || '—',
        animalGender: pet?.gender || 'M',
        animalBreed: pet?.breed || '—',
        animalPhoto: pet?.photoUrl,
        veterinarianName,
        clinicName,
        vetAvatarUrl,
        ownerName: (pet as any)?.ownerName || '',
        animalDetails: this.buildAnimalDetails(pet),
        consultationDate: this.formatAppointmentDate(appointment.slotStartTime),
        consultationTime: this.formatAppointmentTime(appointment.slotStartTime),
        motif: this.getConsultationTypeLabel(appointment.consultationType),
        diagnosis: '',
        diagnosticStatus: 'scheduled',
        treatment: '',
        notes: appointment.notes || '—',
        isAppointment: true,
        appointmentStatus: appointment.status,
        appointmentRef: appointment
      });
    }

    const sorted = list.sort((a, b) => Number(!!b.isAppointment) - Number(!!a.isAppointment));
    if (isVet) {
      const recordsByAnimal = new Map<number, Array<{ date: string; time: string; diagnosis: string; treatment: string; notes: string }>>();
      sorted.filter(item => !item.isAppointment).forEach(item => {
        const arr = recordsByAnimal.get(item.animalId) || [];
        arr.push({
          date: item.consultationDate,
          time: item.consultationTime,
          diagnosis: item.diagnosis || '—',
          treatment: item.treatment || '—',
          notes: item.notes || '—'
        });
        recordsByAnimal.set(item.animalId, arr);
      });
      sorted.forEach(item => {
        item.animalConsultations = recordsByAnimal.get(item.animalId) || [];
      });
    }
    return sorted;
  });

  private buildAnimalDetails(pet?: any) {
    if (!pet) return undefined;
    const birthDate = pet.birthDate ? String(pet.birthDate).slice(0, 10) : '';
    let ageLabel = '—';
    if (birthDate) {
      const b = new Date(birthDate);
      if (!isNaN(b.getTime())) {
        const years = Math.max(0, Math.floor((Date.now() - b.getTime()) / (365.25 * 24 * 3600 * 1000)));
        ageLabel = years <= 1 ? `${years} an` : `${years} ans`;
      }
    }
    return {
      species: pet.species || '—',
      breed: pet.breed || '—',
      birthDate,
      ageLabel,
      weightKg: pet.weightKg ?? pet.weight ?? null,
      microchipNumber: pet.microchipNumber || pet.microchipId || '',
      microchipStatus: pet.microchipStatus || '',
      isSterilized: pet.isSterilized,
      vaccinationStatus: pet.vaccinationStatus || '',
      declaredVaccines: pet.declaredVaccines || '',
      healthStatus: pet.healthStatus || '',
      healthConditions: pet.healthConditions || '',
      allergies: pet.allergies || '',
      currentMedications: pet.currentMedications || '',
      additionalNotes: pet.additionalNotes || pet.description || ''
    };
  }

  formatVaccinationStatus(status?: string): string {
    switch ((status || '').toUpperCase()) {
      case 'UP_TO_DATE': return 'À jour';
      case 'PARTIALLY': return 'Partiellement vacciné';
      case 'NOT_VACCINATED': return 'Non vacciné';
      default: return status || '—';
    }
  }

  readonly veterinarianOptions = computed(() =>
    [...new Set(this.allConsultations().map(item => item.veterinarianName))]
  );

  readonly consultationTypeOptions = computed(() =>
    [...new Set(this.allConsultations().map(item => item.motif))]
  );

  getConsultationTypeLabel(type: AppointmentResponse['consultationType']): string {
    const labels: Record<AppointmentResponse['consultationType'], string> = {
      GENERAL: 'Contrôle général',
      SURGERY: 'Chirurgie',
      DERMATOLOGY: 'Dermatologie',
      CARDIOLOGY: 'Cardiologie',
      ORTHOPEDICS: 'Orthopédie',
      OPHTHALMOLOGY: 'Ophtalmologie',
      DENTISTRY: 'Dentisterie',
      EMERGENCY: 'Urgence'
    };
    return labels[type] || type;
  }

  getAppointmentStatusLabel(status?: AppointmentResponse['status']): string {
    if (status === 'PENDING') return 'En attente';
    if (status === 'CONFIRMED') return 'Confirmé';
    if (status === 'COMPLETED') return 'Effectué';
    return 'Réservé';
  }

  private formatAppointmentDate(value: string): string {
    const [year, month, day] = value.split('T')[0].split('-');
    return year && month && day ? `${day}/${month}/${year}` : value;
  }

  private formatAppointmentTime(value: string): string {
    const time = value.split('T')[1];
    return time ? time.slice(0, 5) : '—';
  }

  readonly filteredConsultations = computed<DisplayConsultation[]>(() => {
    const q = this.searchService.query().trim().toLowerCase();
    let list = this.allConsultations();

    const animal = this.filterAnimal();
    if (animal !== 'ALL') {
      list = list.filter(c => String(c.animalId) === animal);
    }

    const vet = this.filterVet();
    if (vet !== 'ALL') {
      list = list.filter(c => c.veterinarianName.toLowerCase().includes(vet.toLowerCase()));
    }

    const type = this.filterType();
    if (type !== 'ALL') {
      list = list.filter(c => c.motif.toLowerCase().includes(type.toLowerCase()));
    }

    const period = this.filterPeriod();
    if (period !== 'ALL') {
      const now = new Date();
      if (period === this.currentYear) {
        list = list.filter(c => c.consultationDate.includes(this.currentYear));
      } else if (period === '30D') {
        list = list.filter(c => {
          const parts = c.consultationDate.split('/');
          if (parts.length === 3) {
            const d = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
            const diffDays = Math.abs(now.getTime() - d.getTime()) / (1000 * 3600 * 24);
            return diffDays <= 30;
          }
          return true;
        });
      }
    }

    if (!q) return list;

    return list.filter(c => 
      c.animalName.toLowerCase().includes(q) ||
      c.animalBreed.toLowerCase().includes(q) ||
      c.veterinarianName.toLowerCase().includes(q) ||
      c.clinicName.toLowerCase().includes(q) ||
      c.motif.toLowerCase().includes(q) ||
      c.diagnosis.toLowerCase().includes(q)
    );
  });

  readonly currentYear = String(new Date().getFullYear());
  readonly totalConsultationsCount = computed(() => this.filteredConsultations().length);
  readonly thisYearCount = computed(() => {
    return this.filteredConsultations().filter(c => c.consultationDate.includes(this.currentYear)).length;
  });
  readonly healthSummaryLabel = computed(() => {
    const list = this.filteredConsultations();
    if (list.length === 0) return 'Aucune consultation enregistrée';
    const hasAlert = list.some(c => {
      const text = `${c.diagnosis || ''} ${c.notes || ''}`.toLowerCase();
      return /urgence|critique|pathologie|surveiller|traitement/i.test(text);
    });
    return hasAlert ? 'Suivi vétérinaire actif' : 'Aucun problème majeur';
  });

  goBack(): void {
    this.back.emit();
  }

  resetFilters(): void {
    this.filterAnimal.set('ALL');
    this.filterVet.set('ALL');
    this.filterPeriod.set('ALL');
    this.filterType.set('ALL');
    this.searchService.clear();
    if (!this.isVet()) {
      this.petPassService.refreshAll();
    }
    this.loadAppointments();
  }

  applyFilters(): void {
    // Les signals filterAnimal, filterVet, filterPeriod, filterType mettent à jour la liste en temps réel
  }

  openDetailModal(consultation: DisplayConsultation): void {
    this.selectedConsultation = consultation;
  }

  closeDetailModal(): void {
    this.selectedConsultation = null;
  }

  goToAnimalCarnet(consultation: DisplayConsultation): void {
    const animal = this.myPets().find(p => p.id === consultation.animalId);
    if (animal) {
      this.petPassService.selectAnimal(animal);
      this.openCarnet.emit(animal);
    }
    this.closeDetailModal();
  }

  getDefaultAnimalPhoto(item: DisplayConsultation): string {
    if (item.animalBreed.toLowerCase().includes('chien') || item.animalName.toLowerCase().includes('max')) {
      return 'assets/images/buddy-avatar.png';
    }
    return 'assets/images/luna-pet-avatar.png';
  }

  openModifyAppointmentModal(appt: AppointmentResponse): void {
    this.editingAppointment = appt;
    this.modifyDate = (appt.slotStartTime || '').slice(0, 10) || new Date().toISOString().slice(0, 10);
    this.modifyNewSlotId = null;
    this.modifyNotes = appt.notes || '';
    this.loadModifySlots();
  }

  closeModifyModal(): void {
    if (this.modifySaving) return;
    this.editingAppointment = null;
    this.modifyAvailableSlots = [];
    this.modifyNewSlotId = null;
  }

  loadModifySlots(): void {
    if (!this.editingAppointment || !this.modifyDate) return;
    this.modifySlotsLoading = true;
    const currentSlotId = this.editingAppointment.slotId;
    this.vetService.getAvailableSlots(this.editingAppointment.vetId, this.modifyDate).subscribe({
      next: slots => {
        this.modifyAvailableSlots = (slots || []).filter(s => s.id !== currentSlotId && s.status === 'AVAILABLE');
        this.modifySlotsLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.modifyAvailableSlots = [];
        this.modifySlotsLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  saveModifiedAppointment(): void {
    if (!this.editingAppointment || this.modifySaving) return;
    this.modifySaving = true;
    const payload: { newSlotId?: number; notes?: string } = { notes: this.modifyNotes };
    if (this.modifyNewSlotId != null) {
      payload.newSlotId = this.modifyNewSlotId;
    }
    this.vetService.modifyAppointment(this.editingAppointment.id, payload).subscribe({
      next: () => {
        this.modifySaving = false;
        this.editingAppointment = null;
        this.toast.show('Rendez-vous modifié.', 'success');
        this.loadAppointments();
        this.cdr.detectChanges();
      },
      error: () => {
        this.modifySaving = false;
        this.toast.show('Modification impossible. Réessayez.', 'error');
        this.cdr.detectChanges();
      }
    });
  }

  cancelAppointment(appt: AppointmentResponse): void {
    this.vetService.cancelAppointment(appt.id).subscribe({
      next: () => {
        this.toast.show('Rendez-vous annulé. Le créneau a été libéré.', 'info');
        this.loadAppointments();
        this.cdr.detectChanges();
      },
      error: () => {
        this.toast.show('Annulation impossible. Réessayez.', 'error');
        this.cdr.detectChanges();
      }
    });
  }
}
