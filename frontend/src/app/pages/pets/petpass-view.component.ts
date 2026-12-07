import { Component, computed, effect, inject, OnInit, output, signal, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { catchError, of } from 'rxjs';
import { DETAIL_IMAGES } from '../../utils/constants/detail-images';
import { PetPassService } from '../../services/petpass.service';
import { ToastService } from '../../components/ui/toast/toast.service';
import { AuthService } from '../../services/auth.service';
import { SearchService } from '../../services/search.service';
import { Animal, Species } from '../../models/animal.model';
import { AccessScope } from '../../models/vet-authorization.model';
import { VetService } from '../../services/vet.service';
import { AppointmentResponse } from '../../models/appointment.model';
import { Vet } from '../../models/vet.model';

@Component({
  selector: 'app-petpass-view',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="pet-detail-page">
      <!-- Back to My Pets Pill Header -->
      <div class="back-nav-wrap">
        <button class="btn-back" (click)="goBack()">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <line x1="19" y1="12" x2="5" y2="12"></line>
            <polyline points="12 19 5 12 12 5"></polyline>
          </svg>
          <span>Retour à mes animaux</span>
        </button>
        <div class="top-nav-paw" aria-hidden="true">
          <img src="assets/images/hero-paw.png" alt="" class="top-paw-img" />
        </div>
      </div>

      <!-- Hero Banner Profile (Exact Mockup Match) -->
      <section class="pet-hero-banner">
        <!-- Background Paw Pattern -->
        <div class="banner-paw-pattern" aria-hidden="true">
          <img src="assets/images/hero-paw.png" alt="" class="bg-paw p1" />
          <img src="assets/images/hero-paw.png" alt="" class="bg-paw p2" />
          <img src="assets/images/hero-paw.png" alt="" class="bg-paw p3" />
        </div>

        <div class="hero-left">
          <div class="pet-avatar-wrapper">
            <img [src]="currentPetAvatar()" [alt]="currentPet().name" class="hero-avatar-img" (error)="onAvatarError($event)" />
            @if (!isVetUser() && canEditDossier()) {
              <button class="avatar-camera-btn" (click)="fileInput.click()" aria-label="Changer la photo" title="Changer la photo de l'animal">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
                  <circle cx="12" cy="13" r="4"/>
                </svg>
              </button>
              <input #fileInput type="file" accept="image/*" (change)="onPhotoSelected($event)" style="display: none;" />
            }
          </div>

          <div class="hero-text-block">
            <div class="hero-name-row">
              <h1 class="hero-pet-name">{{ currentPet().name }}</h1>
              <img
                [src]="currentPet().gender === 'F' ? 'assets/images/gender-female.png' : 'assets/images/gender-male.png'"
                [alt]="currentPet().gender === 'F' ? 'Femelle' : 'Mâle'"
                class="hero-gender-icon"
              />
            </div>
            <p class="hero-subtext">{{ heroSubtitle() }}</p>

            <p class="hero-quote">
              {{ petHeroSummary() }}
            </p>
          </div>
        </div>

        <!-- Floating Health Status Card Right -->
        <div class="health-status-card" [class.status-warn]="!isHealthyStatus()">
          <div class="health-card-paw-decor" aria-hidden="true">
            <img src="assets/images/hero-paw.png" alt="" class="card-decor-paw" />
          </div>
          <div class="health-card-inner">
            <div class="heartbeat-badge-icon">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
                <polyline points="7 12 10 12 12 9 14 15 16 12 19 12"/>
              </svg>
            </div>
            <div class="health-card-text">
              <span class="health-status-label">Statut de santé</span>
              <div class="health-status-title">{{ overallHealthStatus() }}</div>
              <div class="health-status-bottom">
                <span class="health-status-note">{{ healthStatusNote() }}</span>
                <span class="status-check-circle">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">
                    @if (isHealthyStatus()) {
                      <polyline points="20 6 9 17 4 12"/>
                    } @else {
                      <line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
                    }
                  </svg>
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      @if (isVetUser()) {
        <div
          style="margin-bottom: 16px; padding: 12px 18px; border-radius: 14px; display: flex; align-items: center; justify-content: space-between; font-size: 13.5px; font-weight: 600;"
          [style.background]="currentVetAuthorization()?.active ? '#ecfdf5' : '#fef2f2'"
          [style.border]="currentVetAuthorization()?.active ? '1px solid #a7f3d0' : '1px solid #fecaca'"
          [style.color]="currentVetAuthorization()?.active ? '#065f46' : '#991b1b'"
        >
          <div>
            @if (currentVetAuthorization(); as vAuth) {
              @if (vAuth.active) {
                <span>🩺 Mode Vétérinaire — Accès accordé : <strong>{{ formatScopeLabel(vAuth.accessScope || vAuth.scope) }}</strong> (valide jusqu'au {{ vAuth.expiresAt | date:'dd/MM/yyyy' }})</span>
              } @else {
                <span>⛔ Autorisation {{ vAuth.expired ? 'expirée' : 'révoquée' }} depuis le {{ vAuth.expiresAt | date:'dd/MM/yyyy' }}. Lecture et ajout d'actes bloqués.</span>
              }
            } @else {
              <span>⛔ Aucune autorisation active trouvée pour ce dossier vétérinaire.</span>
            }
          </div>
        </div>
      }

      <!-- Navigation Tabs Row (Exact Mockup Match) -->
      <nav class="detail-nav-tabs">
        <button class="nav-tab" [class.active]="activeTab === 'medical_record' || activeTab === 'overview'" (click)="setTab('medical_record')">
          <img src="assets/images/tab-stethoscope.png" alt="Dossier médical" class="tab-img-icon" />
          <span>Dossier médical</span>
        </button>

        <button class="nav-tab" [class.active]="activeTab === 'vaccinations'" (click)="setTab('vaccinations')">
          <img src="assets/images/tab-syringe.png" alt="Vaccinations" class="tab-img-icon" />
          <span>Vaccinations</span>
        </button>

        <button class="nav-tab" [class.active]="activeTab === 'visits' || activeTab === 'records'" (click)="setTab('visits')">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="4" width="18" height="18" rx="2"/>
            <line x1="16" y1="2" x2="16" y2="6"/>
            <line x1="8" y1="2" x2="8" y2="6"/>
            <line x1="3" y1="10" x2="21" y2="10"/>
          </svg>
          <span>Historique des visites</span>
        </button>

        <button class="nav-tab" [class.active]="activeTab === 'medications'" (click)="setTab('medications')">
          <img src="assets/images/tab-medications.png" alt="Traitements" class="tab-img-icon" />
          <span>Traitements</span>
        </button>

        <button class="nav-tab" [class.active]="activeTab === 'documents'" (click)="setTab('documents')">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
            <polyline points="14 2 14 8 20 8"/>
            <line x1="16" y1="13" x2="8" y2="13"/>
            <line x1="16" y1="17" x2="8" y2="17"/>
            <polyline points="10 9 9 9 8 9"/>
          </svg>
          <span>Documents</span>
        </button>

        <div class="more-tab-container" (click)="$event.stopPropagation()">
          <button type="button" class="nav-tab" [class.active]="activeTab === 'authorizations' || activeTab === 'eligibility' || showMoreMenu" (click)="toggleMoreMenu($event)">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="12" cy="12" r="2"/>
              <circle cx="19" cy="12" r="2"/>
              <circle cx="5" cy="12" r="2"/>
            </svg>
            <span>Plus</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" [style.transform]="showMoreMenu ? 'rotate(180deg)' : 'none'" style="transition: transform 0.2s ease;">
              <polyline points="6 9 12 15 18 9"/>
            </svg>
          </button>
          @if (showMoreMenu) {
            <div class="more-dropdown-menu" role="menu">
              @if (!isVetUser()) {
                <button type="button" class="dropdown-item" [class.active-item]="activeTab === 'authorizations'" (click)="setTab('authorizations'); showMoreMenu = false">
                  <span class="item-icon">🛡️</span>
                  <span class="item-label">Accès Vétérinaires</span>
                </button>
              }
              <button type="button" class="dropdown-item" [class.active-item]="activeTab === 'eligibility'" (click)="setTab('eligibility'); showMoreMenu = false">
                <span class="item-icon">🐾</span>
                <span class="item-label">Éligibilité Adoption</span>
              </button>
              <button type="button" class="dropdown-item" [class.active-item]="activeTab === 'documents'" (click)="setTab('documents'); showMoreMenu = false">
                <span class="item-icon">📄</span>
                <span class="item-label">Carnet de Santé PDF</span>
              </button>
            </div>
          }
        </div>
      </nav>

      <!-- ==========================================
           TAB 1: MEDICAL RECORD (DEFAULT & EXACT MOCKUP)
           ========================================== -->
      @if (activeTab === 'medical_record' || activeTab === 'overview') {
        <!-- Middle 3-Column Grid -->
        <div class="middle-grid-row">
          <!-- 1. Pet Information Card -->
          <div class="info-card pet-info-card">
            <div class="card-head">
              <div class="head-left">
                <div class="head-icon-circle green-soft">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="#059669">
                    <circle cx="12" cy="14" r="5"/><circle cx="6" cy="8" r="2.5"/><circle cx="18" cy="8" r="2.5"/><circle cx="9" cy="4" r="2"/><circle cx="15" cy="4" r="2"/>
                  </svg>
                </div>
                <h2 class="card-title">Informations sur l’animal</h2>
              </div>
              @if (canEditDossier()) {
                <div class="pet-actions-container" (click)="$event.stopPropagation()">
                  <button type="button" class="btn-actions-kebab" [class.active]="showPetActionsMenu" (click)="togglePetActionsMenu($event)" title="Actions de l'animal" aria-label="Actions de l'animal">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                      <circle cx="12" cy="5" r="2"/>
                      <circle cx="12" cy="12" r="2"/>
                      <circle cx="12" cy="19" r="2"/>
                    </svg>
                  </button>
                  @if (showPetActionsMenu) {
                    <div class="pet-actions-dropdown" role="menu">
                      <button type="button" class="pet-action-item" (click)="isVetUser() ? openEditMedicalDetailsModal() : openEditPetModal(); showPetActionsMenu = false">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                          <path d="M12 20h9"/>
                          <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
                        </svg>
                        <span>{{ isVetUser() ? 'Détails médicaux' : 'Éditer' }}</span>
                      </button>
                      @if (!isVetUser() && currentPet().id > 0) {
                        <button type="button" class="pet-action-item danger" (click)="openDeletePetModal(); showPetActionsMenu = false">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
                            <polyline points="3 6 5 6 21 6"/>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                          </svg>
                          <span>Supprimer</span>
                        </button>
                      }
                    </div>
                  }
                </div>
              }
            </div>

            <div class="info-table">
              <div class="info-row">
                <span class="info-label">
                  <svg class="row-icon" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                  Nom
                </span>
                <span class="info-val">{{ currentPet().name }}</span>
              </div>

              <div class="info-row">
                <span class="info-label">
                  <svg class="row-icon" viewBox="0 0 24 24" fill="#059669"><circle cx="12" cy="14" r="5"/><circle cx="6" cy="8" r="2.5"/><circle cx="18" cy="8" r="2.5"/><circle cx="9" cy="4" r="2"/><circle cx="15" cy="4" r="2"/></svg>
                  Espèce
                </span>
                <span class="info-val">{{ displaySpecies(currentPet().species) }}</span>
              </div>

              <div class="info-row">
                <span class="info-label">
                  <svg class="row-icon" viewBox="0 0 24 24" fill="#059669"><circle cx="12" cy="14" r="5"/><circle cx="6" cy="8" r="2.5"/><circle cx="18" cy="8" r="2.5"/><circle cx="9" cy="4" r="2"/><circle cx="15" cy="4" r="2"/></svg>
                  Race
                </span>
                <span class="info-val">{{ currentPet().breed || '—' }}</span>
              </div>

              <div class="info-row">
                <span class="info-label">
                  <svg class="row-icon" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                  Âge
                </span>
                <span class="info-val">{{ petAgeText() }}</span>
              </div>

              <div class="info-row">
                <span class="info-label">
                  <svg class="row-icon" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2"><circle cx="12" cy="12" r="6"/><line x1="16" y1="8" x2="21" y2="3"/><line x1="17" y1="3" x2="21" y2="3"/><line x1="21" y1="3" x2="21" y2="7"/></svg>
                  Sexe
                </span>
                <span class="info-val">
                  {{ currentPet().gender === 'F' ? 'Femelle' : 'Mâle' }}
                  <img
                    [src]="currentPet().gender === 'F' ? 'assets/images/gender-female.png' : 'assets/images/gender-male.png'"
                    [alt]="currentPet().gender === 'F' ? 'Femelle' : 'Mâle'"
                    class="info-gender-icon"
                  />
                </span>
              </div>

              <div class="info-row">
                <span class="info-label">
                  <svg class="row-icon" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2"><circle cx="12" cy="12" r="9"/><polyline points="12 6 12 12 16 14"/></svg>
                  Poids
                </span>
                <span class="info-val">{{ currentPet().weightKg ? (currentPet().weightKg + ' kg') : '—' }}</span>
              </div>

              <div class="info-row">
                <span class="info-label">
                  <svg class="row-icon" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/></svg>
                  Numéro de puce
                </span>
                <span class="info-val" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end;">
                  <span>{{ currentPet().microchipNumber || 'Non renseigné' }}</span>
                  @if (currentPet().microchipStatus) {
                    <span class="chip-verdict-badge" [class.verified]="currentPet().microchipStatus === 'VERIFIED'" [class.pending]="currentPet().microchipStatus === 'PENDING'">
                      {{ microchipStatusLabel(currentPet().microchipStatus) }}
                    </span>
                  }
                </span>
              </div>
            </div>
          </div>

          <!-- 2. Health Summary Card -->
          <div class="info-card health-summary-card">
            <div class="card-head">
              <div class="head-left">
                <div class="head-icon-circle green-soft">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
                    <line x1="12" y1="5" x2="12" y2="19"></line>
                    <line x1="5" y1="12" x2="19" y2="12"></line>
                  </svg>
                </div>
                <h2 class="card-title">État de santé</h2>
              </div>
              <button class="btn-card-link" (click)="openAddConsultationModal()">Voir les détails &rarr;</button>
            </div>

            <div class="health-summary-body">
              <div class="donut-column">
                <div class="donut-chart-wrap">
                  <svg class="donut-svg" viewBox="0 0 120 120">
                    <circle cx="60" cy="60" r="48" fill="none" [attr.stroke]="isHealthyStatus() ? '#e6f7ef' : '#fef3c7'" stroke-width="11"/>
                    <circle cx="60" cy="60" r="48" fill="none" [attr.stroke]="isHealthyStatus() ? '#059669' : '#d97706'" stroke-width="11"
                            stroke-linecap="round" stroke-dasharray="301" [attr.stroke-dashoffset]="healthScoreOffset()"
                            transform="rotate(-90 60 60)"/>
                  </svg>
                  <div class="donut-center-heart">
                    <svg width="34" height="34" viewBox="0 0 24 24" [attr.fill]="isHealthyStatus() ? '#059669' : '#d97706'">
                      <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
                    </svg>
                  </div>
                </div>
                <div class="donut-bottom-label">
                  <span class="donut-sub-text">État général</span>
                  <span class="donut-main-text" [style.color]="isHealthyStatus() ? '#059669' : '#b45309'">{{ overallHealthStatus() }}</span>
                </div>
              </div>

              <div class="health-checklist">
                @for (item of healthChecklist(); track item.label) {
                  <div class="health-check-item">
                    <span class="green-check-dot" [class.warn-dot]="!item.ok">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">
                        @if (item.ok) {
                          <polyline points="20 6 9 17 4 12"/>
                        } @else {
                          <line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
                        }
                      </svg>
                    </span>
                    <span class="check-item-text">{{ item.label }}</span>
                  </div>
                }
              </div>
            </div>
          </div>

          <!-- 3. Next Visit Card -->
          <div class="info-card next-visit-card">
            <div class="watermark-stethoscope" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="1.2" opacity="0.18">
                <path d="M4.5 3v5a4.5 4.5 0 0 0 9 0V3"/>
                <path d="M9 12.5a5 5 0 0 0 5 5h1a4 4 0 0 0 4-4v-1.5"/>
                <circle cx="19" cy="12" r="2"/>
              </svg>
            </div>

            <div class="card-head">
              <div class="head-left">
                <div class="head-icon-circle green-soft">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2">
                    <rect x="3" y="4" width="18" height="18" rx="2"/>
                    <line x1="16" y1="2" x2="16" y2="6"/>
                    <line x1="8" y1="2" x2="8" y2="6"/>
                    <line x1="3" y1="10" x2="21" y2="10"/>
                  </svg>
                </div>
                <h2 class="card-title">Prochain rendez-vous</h2>
              </div>
            </div>

            <div class="visit-content-row">
              <div class="visit-date-badge">
                <span class="date-month">{{ nextVisitMonth() }}</span>
                <span class="date-day">{{ nextVisitDay() }}</span>
              </div>

              <div class="visit-meta">
                <h4 class="visit-type">{{ nextVisitTitle() }}</h4>
                <p class="visit-time">
                  <span>{{ nextVisitTime() }}</span>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2">
                    <circle cx="12" cy="12" r="10"/>
                    <polyline points="12 6 12 12 16 14"/>
                  </svg>
                </p>
                <p class="visit-doctor">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                    <circle cx="12" cy="7" r="4"/>
                  </svg>
                  <span>{{ nextVisitDoctor() }}</span>
                </p>
              </div>
            </div>

            <button class="btn-add-calendar" (click)="notifyCalendar()">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="4" width="18" height="18" rx="2"/>
                <line x1="16" y1="2" x2="16" y2="6"/>
                <line x1="8" y1="2" x2="8" y2="6"/>
                <line x1="3" y1="10" x2="21" y2="10"/>
              </svg>
              <span>Ajouter au calendrier</span>
            </button>
          </div>
        </div>

        <!-- Bottom 2-Column Grid (50% / 50% split) -->
        <div class="bottom-grid-row">
          <!-- 4. Vaccination History Card -->
          <div class="info-card vaccination-history-card">
            <div class="card-head">
              <div class="head-left">
                <div class="head-icon-circle green-soft">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="m18 2 4 4"/><path d="m17 7 3-3"/><path d="M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5"/><path d="m9 11 4 4"/><path d="m5 19-3 3"/><path d="m14 4 6 6"/>
                  </svg>
                </div>
                <h2 class="card-title">Historique vaccinal</h2>
              </div>
              <button class="btn-card-link" (click)="setTab('vaccinations')">Tout voir &rarr;</button>
            </div>

            <div class="vac-history-table">
              @for (v of displayVaccines(); track v.name) {
                <div class="vac-history-row">
                  <div class="vac-col-name">
                    <span class="vac-check-circle">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">
                        <polyline points="20 6 9 17 4 12"/>
                      </svg>
                    </span>
                    <span class="vac-name-text">{{ v.name }}</span>
                  </div>
                  <div class="vac-col-date">{{ v.date }}</div>
                  <div class="vac-col-valid">{{ v.validUntil }}</div>
                </div>
              }
            </div>
          </div>

          <!-- 5. Medical History Card -->
          <div class="info-card medical-history-card">
            <div class="watermark-paw" aria-hidden="true">
              <img src="assets/images/hero-paw.png" alt="" class="card-watermark-paw" />
            </div>

            <div class="card-head">
              <div class="head-left">
                <div class="head-icon-circle green-soft">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2">
                    <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>
                    <rect x="8" y="2" width="8" height="4" rx="1" ry="1"/>
                    <line x1="9" y1="12" x2="15" y2="12"/>
                    <line x1="9" y1="16" x2="13" y2="16"/>
                  </svg>
                </div>
                <h2 class="card-title">Historique médical</h2>
              </div>
              <button class="btn-card-link" (click)="setTab('visits')">Tout voir &rarr;</button>
            </div>

            <div class="med-history-list">
              @for (rec of displayMedicalHistory(); track rec.title) {
                <div class="med-history-row" (click)="openAddConsultationModal()">
                  <div class="med-date-badge">
                    <span class="med-date-month">{{ rec.month }}</span>
                    <span class="med-date-day">{{ rec.day }}</span>
                  </div>
                  <div class="med-info-content">
                    <h4 class="med-title">{{ rec.title }}</h4>
                    <p class="med-subtitle">{{ rec.subtitle }}</p>
                  </div>
                  <div class="med-chevron">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                      <polyline points="9 18 15 12 9 6"/>
                    </svg>
                  </div>
                </div>
              }
            </div>
          </div>
        </div>

        <!-- Détails médicaux partagés (PostgreSQL : éditables par Propriétaire & Vétérinaire) -->
        <div class="info-card shared-medical-details-card">
          <div class="card-head smd-head">
            <div class="head-left">
              <div class="head-icon-circle green-soft smd-head-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M12 5v14M5 12h14"/>
                </svg>
              </div>
              <div>
                <h2 class="card-title">Détails médicaux</h2>
                <p class="smd-subtitle">Dossier partagé — modifiable par le propriétaire et le vétérinaire</p>
              </div>
            </div>
            @if (canEditDossier()) {
              <button type="button" class="btn-edit-medical-pill" (click)="openEditMedicalDetailsModal()">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M12 20h9"/>
                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
                </svg>
                <span>Modifier les détails médicaux</span>
              </button>
            }
          </div>

          <div class="smd-grid">
            <div class="smd-item">
              <div class="smd-item-head">
                <span class="smd-mini-icon">💉</span>
                <span class="smd-label">Statut vaccinal</span>
              </div>
              <div class="smd-value-wrap">
                <span
                  class="smd-status-badge"
                  [class.up]="(currentPet().vaccinationStatus || '').toUpperCase() === 'UP_TO_DATE'"
                  [class.part]="(currentPet().vaccinationStatus || '').toUpperCase() === 'PARTIALLY'"
                  [class.none]="(currentPet().vaccinationStatus || '').toUpperCase() === 'NOT_VACCINATED'"
                >
                  {{ formatVaccinationStatusLabel(currentPet().vaccinationStatus) }}
                </span>
              </div>
            </div>

            <div class="smd-item">
              <div class="smd-item-head">
                <span class="smd-mini-icon">📋</span>
                <span class="smd-label">Vaccins déclarés</span>
              </div>
              <div class="smd-value" [class.muted]="!currentPet().declaredVaccines">
                {{ currentPet().declaredVaccines || 'Aucun vaccin déclaré' }}
              </div>
            </div>

            <div class="smd-item">
              <div class="smd-item-head">
                <span class="smd-mini-icon">🛡️</span>
                <span class="smd-label">Stérilisation</span>
              </div>
              <div class="smd-value-wrap">
                <span class="smd-status-badge" [class.up]="currentPet().isSterilized === true" [class.neutral]="currentPet().isSterilized !== true">
                  {{ currentPet().isSterilized === true ? 'Stérilisé' : currentPet().isSterilized === false ? 'Non stérilisé' : 'Non renseigné' }}
                </span>
              </div>
            </div>

            <div class="smd-item">
              <div class="smd-item-head">
                <span class="smd-mini-icon">🩺</span>
                <span class="smd-label">Problèmes de santé</span>
              </div>
              <div class="smd-value" [class.muted]="!currentPet().healthConditions">
                {{ currentPet().healthConditions || 'Aucun signalé' }}
              </div>
            </div>

            <div class="smd-item">
              <div class="smd-item-head">
                <span class="smd-mini-icon">⚠️</span>
                <span class="smd-label">Allergies</span>
              </div>
              <div class="smd-value" [class.muted]="!currentPet().allergies">
                {{ currentPet().allergies || 'Aucune connue' }}
              </div>
            </div>

            <div class="smd-item">
              <div class="smd-item-head">
                <span class="smd-mini-icon">💊</span>
                <span class="smd-label">Médicaments actuels</span>
              </div>
              <div class="smd-value" [class.muted]="!currentPet().currentMedications">
                {{ currentPet().currentMedications || 'Aucun traitement' }}
              </div>
            </div>

            <div class="smd-item smd-full">
              <div class="smd-item-head">
                <span class="smd-mini-icon">📝</span>
                <span class="smd-label">Notes supplémentaires</span>
              </div>
              <div class="smd-value" [class.muted]="!(currentPet().additionalNotes || currentPet().description)">
                {{ currentPet().additionalNotes || currentPet().description || 'Aucune note médicale enregistrée.' }}
              </div>
            </div>
          </div>
        </div>
      }

      <!-- ==========================================
           TAB 2: VACCINATIONS (US10 - Backend API)
           TAB 2: VACCINATIONS
           ========================================== -->
      @if (activeTab === 'vaccinations') {
        <div class="feature-tab-container">
          <div class="tab-top-bar">
            <div>
              <h2 class="tab-main-title">Vaccinations et rappels</h2>
              <p class="tab-sub-title">Registre officiel des vaccins administrés avec numéro de lot et date de rappel.</p>
            </div>
            @if (canEditDossier()) {
              <button class="btn-primary-action" (click)="openAddVaccineModal()">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                  <line x1="12" y1="5" x2="12" y2="19"></line>
                  <line x1="5" y1="12" x2="19" y2="12"></line>
                </svg>
                <span>+ Ajouter une vaccination</span>
              </button>
            }
          </div>

          <div class="cards-list-grid">
            @for (vac of vaccinations(); track vac.id) {
              <div class="item-feature-card">
                <div class="card-badge-header">
                  <div class="vaccine-icon-circle">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2">
                      <path d="m18 2 4 4"/><path d="m17 7 3-3"/><path d="M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5"/><path d="m9 11 4 4"/>
                    </svg>
                  </div>
                  <span class="status-tag success">À jour</span>
                </div>
                <h3 class="item-title">{{ vac.vaccineName }}</h3>
                <div class="item-meta-grid">
                  <div class="meta-row">
                    <span class="meta-k">Date d'injection :</span>
                    <span class="meta-v">{{ (vac.injectionDate || vac.administeredDate) | date:'dd/MM/yyyy' }}</span>
                  </div>
                  <div class="meta-row">
                    <span class="meta-k">Prochain rappel :</span>
                    <span class="meta-v text-highlight">{{ (vac.nextDueDate || vac.nextBoosterDate) | date:'dd/MM/yyyy' }}</span>
                  </div>
                  <div class="meta-row">
                    <span class="meta-k">Numéro de lot :</span>
                    <span class="meta-v mono">{{ vac.batchNumber || 'Non renseigné' }}</span>
                  </div>
                  <div class="meta-row">
                    <span class="meta-k">Origine / Praticien :</span>
                    <span class="meta-v">{{ vac.veterinarianName || 'Déclaré par le propriétaire' }}</span>
                  </div>
                </div>
                @if (canEditDossier()) {
                  <div class="card-crud-actions">
                    <button type="button" class="btn-crud-edit" (click)="openEditVaccineModal(vac)">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                      <span>Modifier</span>
                    </button>
                    <button type="button" class="btn-crud-delete" (click)="deleteVaccine(vac.id)">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                      <span>Supprimer</span>
                    </button>
                  </div>
                }
              </div>
            } @empty {
              <div class="empty-state-card" style="grid-column: 1 / -1; padding: 36px 20px; text-align: center; background: #fff; border-radius: 16px; border: 1px dashed #cbd5e1;">
                <p style="color: #64748b; font-size: 14px; margin: 0; font-weight: 500;">Aucun vaccin enregistré pour cet animal.</p>
              </div>
            }
          </div>
        </div>
      }

      <!-- ==========================================
           TAB 3: VISITS HISTORY (US09 - Backend API)
           TAB 3: VISITS HISTORY
           ========================================== -->
      @if (activeTab === 'visits' || activeTab === 'records') {
        <div class="feature-tab-container">
          <div class="tab-top-bar">
            <div>
              <h2 class="tab-main-title">Consultations et actes médicaux</h2>
              <p class="tab-sub-title">Dossier médical complet, actes cliniques et ordonnances archivés.</p>
            </div>
            @if (canEditMedicalRecords()) {
              <button class="btn-primary-action" (click)="openAddConsultationModal()">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                  <line x1="12" y1="5" x2="12" y2="19"></line>
                  <line x1="5" y1="12" x2="19" y2="12"></line>
                </svg>
                <span>+ Add Consultation</span>
              </button>
            }
          </div>

          <div class="records-full-list">
            @for (rec of combinedVisits(); track rec.id) {
              <div class="consultation-card">
                <div class="consultation-top">
                  <div class="consult-meta-left">
                    <span class="consult-date-badge">{{ rec.consultationDate | date:'dd MMMM yyyy - HH:mm' }}</span>
                    <h3 class="consult-diag">{{ rec.diagnosis }}</h3>
                  </div>
                  <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                    @if (rec.visitStatusLabel) {
                      <span class="status-tag success">{{ rec.visitStatusLabel }}</span>
                    }
                    <span class="consult-vet-badge">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
                      </svg>
                      {{ rec.veterinarianName || 'Vétérinaire' }}
                    </span>
                    @if (canEditMedicalRecords() && rec.id > 0) {
                      <button type="button" class="btn-crud-edit" (click)="openEditConsultationModal(rec)">
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                        <span>Modifier</span>
                      </button>
                      <button type="button" class="btn-crud-delete" (click)="deleteConsultationRecord(rec.id)">
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                        <span>Supprimer</span>
                      </button>
                    }
                  </div>
                </div>

                <div class="consult-details">
                  <div class="detail-block">
                    <span class="detail-label">Traitement / Motif</span>
                    <p class="detail-text">{{ rec.treatment || '—' }}</p>
                  </div>
                  @if (rec.notes) {
                    <div class="detail-block">
                      <span class="detail-label">Notes cliniques</span>
                      <p class="detail-text">{{ rec.notes }}</p>
                    </div>
                  }
                </div>
              </div>
            } @empty {
              <div class="empty-state-card" style="padding: 36px 20px; text-align: center; background: #fff; border-radius: 16px; border: 1px dashed #cbd5e1;">
                <p style="color: #64748b; font-size: 14px; margin: 0; font-weight: 500;">Aucune visite confirmée ou consultation enregistrée pour cet animal.</p>
              </div>
            }
          </div>
        </div>
      }

      <!-- ==========================================
           TAB 4: MEDICATIONS TAB
           ========================================== -->
      @if (activeTab === 'medications') {
        <div class="feature-tab-container">
          <div class="tab-top-bar">
            <div>
              <h2 class="tab-main-title">Ordonnances et traitements</h2>
              <p class="tab-sub-title">Médicaments en cours d'administration, posologie et renouvellement.</p>
            </div>
            @if (canEditDossier()) {
              <button class="btn-primary-action" (click)="openAddMedicationModal()">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                  <line x1="12" y1="5" x2="12" y2="19"></line>
                  <line x1="5" y1="12" x2="19" y2="12"></line>
                </svg>
                <span>+ Ajouter un médicament</span>
              </button>
            }
          </div>

          <div class="cards-list-grid">
            @for (med of medications(); track med.id) {
              <div class="item-feature-card">
                <div class="card-badge-header">
                  <img src="assets/images/tab-medications.png" alt="Médicament" style="width: 24px; height: 24px;" />
                  <span class="status-tag success">{{ medicationStatusLabel(med.status) }}</span>
                </div>
                <h3 class="item-title">{{ med.name }}</h3>
                <div class="item-meta-grid">
                  <div class="meta-row">
                    <span class="meta-k">Posologie :</span>
                    <span class="meta-v">{{ med.dosage }}</span>
                  </div>
                  <div class="meta-row">
                    <span class="meta-k">Date de début :</span>
                    <span class="meta-v">{{ med.startDate | date:'dd/MM/yyyy' }}</span>
                  </div>
                  @if (med.nextDoseDate) {
                    <div class="meta-row">
                      <span class="meta-k">Prochaine dose :</span>
                      <span class="meta-v text-highlight">{{ med.nextDoseDate | date:'dd/MM/yyyy' }}</span>
                    </div>
                  }
                  <div class="meta-row">
                    <span class="meta-k">Vétérinaire :</span>
                    <span class="meta-v">{{ med.veterinarianName || 'Vétérinaire' }}</span>
                  </div>
                </div>
                @if (canEditDossier()) {
                  <div class="card-crud-actions">
                    <button type="button" class="btn-crud-edit" (click)="openEditMedicationModal(med)">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                      <span>Modifier</span>
                    </button>
                    <button type="button" class="btn-crud-delete" (click)="deleteMedicationRecord(med.id)">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                      <span>Supprimer</span>
                    </button>
                  </div>
                }
              </div>
            } @empty {
              <div class="empty-state-card" style="grid-column: 1 / -1; padding: 36px 20px; text-align: center; background: #fff; border-radius: 16px; border: 1px dashed #cbd5e1;">
                <p style="color: #64748b; font-size: 14px; margin: 0; font-weight: 500;">Aucun médicament ou prescription en cours pour cet animal.</p>
              </div>
            }
          </div>
        </div>
      }

      <!-- ==========================================
           TAB 5: DOCUMENTS TAB
           ========================================== -->
      @if (activeTab === 'documents') {
        <div class="feature-tab-container">
          <div class="tab-top-bar">
            <div>
              <h2 class="tab-main-title">Documents officiels PetPass</h2>
              <p class="tab-sub-title">Certificats vétérinaires, passeport européen et résultats d'analyses.</p>
            </div>
            <button class="btn-primary-action" (click)="notifyCalendar()">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                <polyline points="7 10 12 15 17 10"/>
                <line x1="12" y1="15" x2="12" y2="3"/>
              </svg>
              <span>Télécharger le carnet de santé (PDF)</span>
            </button>
          </div>

          <div class="cards-list-grid">
            <div class="item-feature-card">
              <div class="card-badge-header">
                <span class="status-tag success">PDF Certifié</span>
              </div>
              <h3 class="item-title">Certificat d'Identification SOAP</h3>
              <p class="meta-v">N° Transpondeur : {{ currentPet().microchipNumber || 'Non renseigné' }}</p>
            </div>
            <div class="item-feature-card">
              <div class="card-badge-header">
                <span class="status-tag success">PDF Certifié</span>
              </div>
              <h3 class="item-title">Passeport Européen de Santé Animale</h3>
              <p class="meta-v">Valide pour les déplacements transfrontaliers</p>
            </div>
          </div>
        </div>

        <!-- Détails médicaux partagés (PostgreSQL : éditables par Propriétaire & Vétérinaire) -->
        <div class="info-card shared-medical-details-card" style="margin-top: 20px;">
          <div class="card-head">
            <div class="head-left">
              <div class="head-icon-circle green-soft">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2">
                  <path d="M12 5v14M5 12h14"/>
                </svg>
              </div>
              <div>
                <h2 class="card-title">Détails médicaux</h2>
                <p style="margin: 2px 0 0; font-size: 12px; color: #64748b;">Renseignés par le propriétaire et modifiables par le propriétaire ou le vétérinaire</p>
              </div>
            </div>
            @if (canEditDossier()) {
              <button type="button" class="btn-edit-medical-pill" (click)="openEditMedicalDetailsModal()">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                <span>Modifier les détails médicaux</span>
              </button>
            }
          </div>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-top: 10px;">
            <div style="padding: 10px 12px; border-radius: 12px; background: #f8fafc; border: 1px solid #e2e8f0;">
              <div style="font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase;">Statut vaccinal</div>
              <div style="font-size: 13.5px; font-weight: 700; color: #0f172a; margin-top: 3px;">{{ formatVaccinationStatusLabel(currentPet().vaccinationStatus) }}</div>
            </div>
            <div style="padding: 10px 12px; border-radius: 12px; background: #f8fafc; border: 1px solid #e2e8f0;">
              <div style="font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase;">Vaccins déclarés</div>
              <div style="font-size: 13.5px; font-weight: 600; color: #0f172a; margin-top: 3px;">{{ currentPet().declaredVaccines || '—' }}</div>
            </div>
            <div style="padding: 10px 12px; border-radius: 12px; background: #f8fafc; border: 1px solid #e2e8f0;">
              <div style="font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase;">Stérilisé</div>
              <div style="font-size: 13.5px; font-weight: 600; color: #0f172a; margin-top: 3px;">{{ currentPet().isSterilized === true ? 'Oui' : currentPet().isSterilized === false ? 'Non' : 'Non renseigné' }}</div>
            </div>
            <div style="padding: 10px 12px; border-radius: 12px; background: #f8fafc; border: 1px solid #e2e8f0;">
              <div style="font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase;">Problèmes de santé</div>
              <div style="font-size: 13.5px; font-weight: 600; color: #0f172a; margin-top: 3px;">{{ currentPet().healthConditions || 'Aucun signalé' }}</div>
            </div>
            <div style="padding: 10px 12px; border-radius: 12px; background: #f8fafc; border: 1px solid #e2e8f0;">
              <div style="font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase;">Allergies</div>
              <div style="font-size: 13.5px; font-weight: 600; color: #0f172a; margin-top: 3px;">{{ currentPet().allergies || 'Aucune connue' }}</div>
            </div>
            <div style="padding: 10px 12px; border-radius: 12px; background: #f8fafc; border: 1px solid #e2e8f0;">
              <div style="font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase;">Médicaments actuels</div>
              <div style="font-size: 13.5px; font-weight: 600; color: #0f172a; margin-top: 3px;">{{ currentPet().currentMedications || 'Aucun traitement' }}</div>
            </div>
            <div style="grid-column: 1 / -1; padding: 10px 12px; border-radius: 12px; background: #f8fafc; border: 1px solid #e2e8f0;">
              <div style="font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase;">Notes supplémentaires</div>
              <div style="font-size: 13.5px; font-weight: 500; color: #0f172a; margin-top: 3px;">{{ currentPet().additionalNotes || currentPet().description || '—' }}</div>
            </div>
          </div>
        </div>
      }

      <!-- ==========================================
           TAB 6: VET AUTHORIZATIONS (US12)
           TAB 6: VET AUTHORIZATIONS
           ========================================== -->
      @if (activeTab === 'authorizations') {
        <div class="feature-tab-container">
          <div class="tab-top-bar">
            <div>
              <h2 class="tab-main-title">Gestion des autorisations d'accès vétérinaire</h2>
              <p class="tab-sub-title">Contrôlez les praticiens habilités à consulter et modifier le carnet de santé.</p>
            </div>
            <button class="btn-primary-action" (click)="openGrantAccessModal()">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                <circle cx="8.5" cy="7" r="4"></circle>
                <line x1="20" y1="8" x2="20" y2="14"></line>
                <line x1="23" y1="11" x2="17" y2="11"></line>
              </svg>
              <span>+ Accorder un accès vétérinaire</span>
            </button>
          </div>

          <div class="auth-table-card">
            <table class="auth-table">
              <thead>
                <tr>
                  <th>Vétérinaire</th>
                  <th>Périmètre accordé</th>
                  <th>Date d'octroi</th>
                  <th>Expiration</th>
                  <th>Statut</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                @for (auth of authorizations(); track auth.id) {
                  <tr>
                    <td class="col-vet">
                      <div class="vet-avatar-small">Dr</div>
                      <div class="vet-text">
                        <span class="vet-name">{{ auth.veterinarianName || 'Vétérinaire' }}</span>
                      </div>
                    </td>
                    <td><span class="scope-pill {{ (auth.accessScope || auth.scope || '').toLowerCase() }}">{{ formatScopeLabel(auth.accessScope || auth.scope) }}</span></td>
                    <td>{{ (auth.grantedAt || auth.expiresAt) | date:'dd/MM/yyyy' }}</td>
                    <td>{{ auth.expiresAt | date:'dd/MM/yyyy' }}</td>
                    <td>
                      <span class="status-indicator" [class.active]="auth.active" [class.pending]="isPendingAuth(auth)">
                        {{ getAuthStatusLabel(auth) }}
                      </span>
                    </td>
                    <td class="auth-actions-cell">
                      @if (isPendingAuth(auth)) {
                        <button class="btn-approve-auth" (click)="approveAccessRequest(auth)">Accepter</button>
                        <button class="btn-revoke" (click)="rejectAccessRequest(auth.id)">Refuser</button>
                      } @else if (auth.active) {
                        <button class="btn-revoke" (click)="revokeAccess(auth.id)">Révoquer</button>
                      } @else {
                        <span class="revoked-label">{{ auth.expired ? 'Expiré' : 'Révoqué' }}</span>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- ==========================================
           TAB 7: ADOPTION ELIGIBILITY (US10)
           TAB 7: ADOPTION ELIGIBILITY
           ========================================== -->
      @if (activeTab === 'eligibility') {
        <div class="feature-tab-container">
          <div class="tab-top-bar">
            <div>
              <h2 class="tab-main-title">Contrôle d'éligibilité à l'adoption</h2>
              <p class="tab-sub-title">Vérification automatique de conformité : puce SOAP, vaccins à jour, stérilisation.</p>
            </div>
            <button class="btn-refresh-eligibility" (click)="refreshEligibility()">
              Actualiser le contrôle
            </button>
          </div>

          <div class="eligibility-content">
            <div class="status-banner" [class.eligible]="isEligible()" [class.not-eligible]="!isEligible()">
              <div class="eligibility-icon-wrap">
                @if (isEligible()) {
                  <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.5">
                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                    <polyline points="22 4 12 14.01 9 11.01"></polyline>
                  </svg>
                } @else {
                  <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2.5">
                    <circle cx="12" cy="12" r="10"></circle>
                    <line x1="15" y1="9" x2="9" y2="15"></line>
                    <line x1="9" y1="9" x2="15" y2="15"></line>
                  </svg>
                }
              </div>
              <div class="status-banner-text">
                @if (isEligible()) {
                  <h3 class="status-banner-heading">Animal éligible à l’adoption</h3>
                  <p class="status-banner-sub">Conditions sanitaires, légales et d’identification validées.</p>
                } @else {
                  <h3 class="status-banner-heading">Animal non éligible : conditions à remplir</h3>
                  <p class="status-banner-sub">Complétez les points ci-dessous pour poursuivre.</p>
                }
              </div>
            </div>

            <div class="checklist-section">
              <h4 class="checklist-title">Critères de conformité sanitaire vérifiés</h4>
              <ul class="criteria-list">
                @for (reason of eligibilityReasons(); track reason) {
                  <li class="criteria-item">
                    <span class="check-bullet">✓</span>
                    <span>{{ reason }}</span>
                  </li>
                }
              </ul>
            </div>
          </div>
        </div>
      }
    </div>

    <!-- Modals -->
    @if (showVaccineModal) {
      <div class="modal-overlay">
        <div class="modal-card">
          <div class="modal-header">
            <h3 class="modal-title">{{ editingVaccineId ? 'Modifier le vaccin' : 'Ajouter un vaccin' }}</h3>
            <button class="btn-modal-close" (click)="showVaccineModal = false">✕</button>
          </div>
          <div class="modal-body">
            <div class="form-group">
              <label class="form-label">Nom du vaccin *</label>
              <input type="text" [(ngModel)]="newVaccine.name" placeholder="ex: Rage, DHPP, FeLV..." class="form-input" />
            </div>
            <div class="form-group">
              <label class="form-label">Numéro de lot</label>
              <input type="text" [(ngModel)]="newVaccine.batch" class="form-input" />
            </div>
            <div class="form-row-2">
              <div class="form-group">
                <label class="form-label">Date d'injection *</label>
                <input type="date" [(ngModel)]="newVaccine.injectionDate" class="form-input" />
              </div>
              <div class="form-group">
                <label class="form-label">Prochain rappel *</label>
                <input type="date" [(ngModel)]="newVaccine.nextDueDate" class="form-input" />
              </div>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn-cancel" (click)="showVaccineModal = false">Annuler</button>
            <button class="btn-submit" (click)="submitVaccination()">{{ editingVaccineId ? 'Mettre à jour' : 'Enregistrer le vaccin' }}</button>
          </div>
        </div>
      </div>
    }

    @if (showConsultationModal) {
      <div class="modal-overlay">
        <div class="modal-card">
          <div class="modal-header">
            <h3 class="modal-title">{{ editingConsultationId ? 'Modifier l’acte médical' : 'Ajouter une consultation médicale' }}</h3>
            <button class="btn-modal-close" (click)="showConsultationModal = false">✕</button>
          </div>
          <div class="modal-body">
            <div class="form-group">
              <label class="form-label">Diagnostic clinique *</label>
              <input type="text" [(ngModel)]="newConsultation.diagnosis" placeholder="ex: Contrôle annuel, Otite externe..." class="form-input" />
            </div>
            <div class="form-group">
              <label class="form-label">Traitement prescrit</label>
              <textarea [(ngModel)]="newConsultation.treatment" rows="2" placeholder="Prescription et posologie..." class="form-textarea"></textarea>
            </div>
            <div class="form-group">
              <label class="form-label">Notes et observations</label>
              <textarea [(ngModel)]="newConsultation.notes" rows="2" placeholder="Remarques complémentaires..." class="form-textarea"></textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn-cancel" (click)="showConsultationModal = false">Annuler</button>
            <button class="btn-submit" (click)="submitConsultation()">{{ editingConsultationId ? 'Mettre à jour' : 'Archiver au dossier' }}</button>
          </div>
        </div>
      </div>
    }

    @if (showAuthModal) {
      <div class="modal-overlay">
        <div class="modal-card">
          <div class="modal-header">
            <h3 class="modal-title">Accorder un accès vétérinaire</h3>
            <button class="btn-modal-close" (click)="showAuthModal = false">✕</button>
          </div>
          <div class="modal-body">
            <div class="form-group">
              <label class="form-label">Sélectionner le praticien *</label>
              <select [(ngModel)]="newAuth.veterinarianId" class="form-select">
                <option [ngValue]="0">— Choisir un vétérinaire —</option>
                @for (vet of vetsForAuth(); track vet.id) {
                  <option [ngValue]="vet.id">Dr. {{ vet.firstName }} {{ vet.lastName }}{{ vet.clinicName ? ' (' + vet.clinicName + ')' : '' }}</option>
                }
                @if (vetsForAuth().length === 0) {
                  <option [ngValue]="0" disabled>Aucun vétérinaire disponible</option>
                }
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Périmètre d'autorisation (Scope) *</label>
              <select [(ngModel)]="newAuth.accessScope" class="form-select">
                <option value="FULL_ACCESS">Accès complet (lecture et ajout d’actes)</option>
                <option value="READ_ONLY">Lecture seule</option>
                <option value="EMERGENCY_ONLY">Urgences uniquement</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Date d'expiration *</label>
              <input type="date" [(ngModel)]="newAuth.expiresAt" [min]="todayIso" class="form-input" />
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn-cancel" (click)="showAuthModal = false">Annuler</button>
            <button class="btn-submit" (click)="submitAuthorization()">Accorder l'accès</button>
          </div>
        </div>
      </div>
    }

    <!-- MODAL: EDIT PET DETAILS (PostgreSQL Sync) -->
    @if (showEditPetModal) {
      <div class="modal-overlay" (click)="showEditPetModal = false">
        <div class="add-pet-modal-card" (click)="$event.stopPropagation()">
          <!-- Left Side Banner with Foreground Typography & Clean Illustration -->
          <div class="add-pet-side-banner">
            <!-- Header with Official Logo -->
            <div class="side-brand-header">
              <div class="side-logo-wrap">
                <img src="assets/images/medivet-logo-icon.png" alt="MediVet" class="brand-heart-icon" />
                <span class="brand-title">MediVet <span class="brand-subtitle">Connect</span></span>
              </div>
            </div>

            <!-- Main Title & Subtitle in FOREGROUND, 100% visible -->
            <div class="side-intro">
              <h2 class="side-main-title">Modifier les informations</h2>
              <p class="side-main-desc">
                Mettez à jour le dossier de<br />{{ currentPet().name }} en toute simplicité !
              </p>
            </div>

            <!-- Illustration below the text -->
            <div class="side-illustration-wrap">
              <img src="assets/images/add-pet-illustration-clean.png" alt="Illustration d'animaux" class="side-illustration-img" />
            </div>
          </div>

          <!-- Right Form Content -->
          <div class="add-pet-form-container">
            <!-- Header with Stepper and Close Button -->
            <div class="form-stepper-header">
              <div class="modal-stepper">
                <div class="step-item" [class.completed]="editModalStep > 1" [class.active]="editModalStep === 1" (click)="goToEditStep(1)">
                  <span class="step-badge" [class.completed-badge]="editModalStep > 1">
                    @if (editModalStep > 1) {
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" width="13" height="13">
                        <polyline points="20 6 9 17 4 12"></polyline>
                      </svg>
                    } @else {
                      1
                    }
                  </span>
                  <span class="step-label">Informations de l'animal</span>
                  @if (editModalStep === 1) {
                    <div class="step-active-bar"></div>
                  }
                </div>

                <div class="step-divider-line" [class.active-divider]="editModalStep > 1"></div>

                <div class="step-item" [class.completed]="editModalStep > 2" [class.active]="editModalStep === 2" (click)="goToEditStep(2)">
                  <span class="step-badge" [class.completed-badge]="editModalStep > 2">
                    @if (editModalStep > 2) {
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" width="13" height="13">
                        <polyline points="20 6 9 17 4 12"></polyline>
                      </svg>
                    } @else {
                      2
                    }
                  </span>
                  <span class="step-label">Détails médicaux</span>
                  @if (editModalStep === 2) {
                    <div class="step-active-bar"></div>
                  }
                </div>

                <div class="step-divider-line" [class.active-divider]="editModalStep > 2"></div>

                <div class="step-item" [class.active]="editModalStep === 3" (click)="goToEditStep(3)">
                  <span class="step-badge">3</span>
                  <span class="step-label">Confirmer</span>
                  @if (editModalStep === 3) {
                    <div class="step-active-bar"></div>
                  }
                </div>
              </div>

              <button class="btn-close-modal" (click)="showEditPetModal = false" aria-label="Fermer">
                ✕
              </button>
            </div>

            <!-- Step 1 Body: Pet Information -->
            @if (editModalStep === 1) {
              @if (isVetUser()) {
                <div style="margin-bottom: 12px; padding: 10px 14px; border-radius: 10px; background: #fef3c7; border: 1px solid #fde68a; color: #92400e; font-size: 12.5px; font-weight: 600;">
                  🔒 Mode vétérinaire : seuls <strong>l’âge</strong>, le <strong>poids (kg)</strong> et les <strong>Détails médicaux</strong> (étape 2) sont modifiables. Les autres informations sont réservées au propriétaire.
                </div>
              }
              <div class="add-pet-form-grid">
                <!-- Row 1: Name & Species -->
                <div class="form-field-wrap">
                  <label class="field-label">
                    <img src="assets/images/green-paw-icon.png" alt="patte" class="field-icon-img" />
                    Nom de votre animal *
                  </label>
                  <div class="input-with-icon">
                    <img src="assets/images/green-paw-icon.png" alt="patte" class="prefix-icon-img" />
                    <input type="text" [(ngModel)]="editPetForm.name" [disabled]="isVetUser()" class="styled-input with-prefix" placeholder="ex. Milo, Bella, Max..." />
                  </div>
                </div>

                <div class="form-field-wrap">
                  <label class="field-label">
                    <span class="field-icon">🐾</span>
                    Espèce *
                  </label>
                  <div class="select-with-icon">
                    <select [(ngModel)]="editPetForm.species" [disabled]="isVetUser()" class="styled-select">
                      <option value="CHIEN">🐶 Chien</option>
                      <option value="CHAT">🐱 Chat</option>
                      <option value="NAC">🐰 Lapin (NAC)</option>
                      <option value="RONGEUR">🐹 Rongeur</option>
                      <option value="OISEAU">🦜 Oiseau</option>
                      <option value="AUTRE">🐾 Autre</option>
                    </select>
                  </div>
                </div>

                <!-- Row 2: Breed & Sex -->
                <div class="form-field-wrap">
                  <label class="field-label">
                    <span class="field-icon">🐕</span>
                    Race
                  </label>
                  <div class="input-with-icon">
                    <span class="prefix-icon">🦴</span>
                    <input type="text" [(ngModel)]="editPetForm.breed" [disabled]="isVetUser()" class="styled-input with-prefix" placeholder="ex. Labrador, Siamois..." />
                  </div>
                </div>

                <div class="form-field-wrap">
                  <label class="field-label">
                    <span class="field-icon">⚧</span>
                    Sexe *
                  </label>
                  <div class="input-with-icon">
                    @if (editPetForm.gender) {
                      <img
                        [src]="getGenderIcon(editPetForm.gender)"
                        [alt]="editPetForm.gender === 'F' ? 'Femelle' : 'Mâle'"
                        class="prefix-icon-img"
                      />
                    }
                    <select [(ngModel)]="editPetForm.gender" [disabled]="isVetUser()" class="styled-select" [class.with-prefix]="!!editPetForm.gender">
                      <option value="M">Mâle</option>
                      <option value="F">Femelle</option>
                    </select>
                  </div>
                </div>

                <!-- Row 3: Age & Weight -->
                <div class="form-field-wrap">
                  <label class="field-label">
                    <span class="field-icon">📅</span>
                    Âge *
                    @if (isVetUser()) {
                      <span class="vet-editable-badge">Modifiable</span>
                    }
                  </label>
                  <div class="input-with-icon">
                    <span class="prefix-icon">🎂</span>
                    <input type="text" [(ngModel)]="editPetForm.ageStr" (ngModelChange)="onEditAgeChange()" class="styled-input with-prefix" [class.vet-editable-input]="isVetUser()" placeholder="ex. 2 ans" />
                  </div>
                </div>

                <div class="form-field-wrap">
                  <label class="field-label">
                    <span class="field-icon">⚖</span>
                    Poids (kg) *
                    @if (isVetUser()) {
                      <span class="vet-editable-badge">Modifiable</span>
                    }
                  </label>
                  <div class="input-with-icon">
                    <span class="prefix-icon">⚖</span>
                    <input type="number" step="0.1" min="0.1" [(ngModel)]="editPetForm.weightKg" class="styled-input with-prefix" [class.vet-editable-input]="isVetUser()" placeholder="ex. 10" />
                  </div>
                </div>

                <!-- Row 4: Date of Birth (Full width) -->
                <div class="form-field-wrap full-col">
                  <label class="field-label">
                    <span class="field-icon">📅</span>
                    Date de naissance *
                  </label>
                  <input type="date" [(ngModel)]="editPetForm.birthDate" [disabled]="isVetUser()" (change)="onEditBirthDateChange()" class="styled-input" />
                </div>

                <!-- Row 5: Microchip Number (Full width) -->
                <div class="form-field-wrap full-col">
                  <label class="field-label">
                    <img src="assets/images/microchip-icon.png" alt="Puce" class="field-icon-img" />
                    Numéro de puce *
                    <span class="chip-counter-pill" [class.valid]="isEditMicrochipValid()">
                      {{ (editPetForm.microchipNumber || '').trim().length }} / 15 chiffres
                    </span>
                  </label>
                  <div class="input-with-icon">
                    <img src="assets/images/microchip-icon.png" alt="Puce" class="prefix-icon-img" />
                    <input
                      type="text"
                      [(ngModel)]="editPetForm.microchipNumber"
                      [disabled]="isVetUser()"
                      (ngModelChange)="onEditMicrochipInput()"
                      (blur)="editMicrochipTouched = true"
                      maxlength="15"
                      required
                      class="styled-input with-prefix"
                      [class.input-error]="editMicrochipTouched && !!editMicrochipError"
                      [class.input-valid]="isEditMicrochipValid()"
                      placeholder="ex. 250268912345678"
                    />
                    <span class="suffix-info" title="15 chiffres requis">ⓘ</span>
                  </div>
                  @if (editMicrochipTouched && editMicrochipError) {
                    <span class="field-error-msg">{{ editMicrochipError }}</span>
                  } @else if (isEditMicrochipValid()) {
                    <span class="field-valid-msg">✓ Numéro de puce valide</span>
                  } @else {
                    <span class="field-hint-msg">15 chiffres requis (ex. 250268912345678)</span>
                  }
                </div>

                <!-- Row 6: Photo of your pet (Full width) -->
                <div class="form-field-wrap full-col">
                  <label class="field-label">
                    <img src="assets/images/pet-photo-icon.png" alt="Photo" class="field-icon-img photo-label-icon" />
                    Photo de votre animal (optionnel)
                  </label>

                  <div class="photo-upload-row">
                    @if (!isVetUser()) {
                      <!-- Dropzone -->
                      <label class="upload-dropzone" [class.has-file]="!!editPetPhotoPreview">
                        <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" class="upload-cloud-icon">
                          <path d="M7 16a4 4 0 0 1-.88-7.9A5 5 0 0 1 15.9 6L16 6a5 5 0 0 1 1 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                        </svg>
                        <span class="upload-primary-text">Cliquez pour télécharger ou glissez-déposez</span>
                        <span class="upload-sub-text">PNG, JPG jusqu'à 5 Mo</span>
                        <input type="file" accept="image/*" (change)="onEditPetPhotoSelected($event)" style="display:none" />
                      </label>
                    }

                    <!-- Preview Thumbnail if selected -->
                    @if (editPetPhotoPreview) {
                      <div class="photo-preview-card">
                        <div class="preview-img-box">
                          <img [src]="editPetPhotoPreview" alt="Aperçu de l'animal" class="preview-thumb" />
                          <span class="preview-check-badge">✓</span>
                        </div>
                        @if (!isVetUser()) {
                          <button type="button" class="btn-remove-photo" (click)="removeEditPhoto()">
                            🗑 Supprimer
                          </button>
                        }
                      </div>
                    }
                  </div>
                </div>
              </div>

              @if (editFormErrorMessage) {
                <div class="modal-error-alert" role="alert">
                  <span class="error-alert-icon">⚠️</span>
                  <span class="error-alert-text">{{ editFormErrorMessage }}</span>
                </div>
              }

              <!-- Step 1 Footer -->
              <div class="add-pet-footer-actions">
                <button type="button" class="btn-step-cancel" (click)="showEditPetModal = false">
                  ← Annuler
                </button>
                <div style="display: flex; align-items: center; gap: 10px;">
                  @if (isVetUser()) {
                    <button type="button" class="btn-step-prev" [disabled]="isSavingPet" (click)="savePetDetails()">
                      {{ isSavingPet ? 'Enregistrement...' : '✓ Enregistrer' }}
                    </button>
                  }
                  <button type="button" class="btn-step-next" (click)="nextEditStepFrom1()">
                    Étape suivante →
                  </button>
                </div>
              </div>
            }

            <!-- Step 2 Body: Medical Details -->
            @if (editModalStep === 2) {
              <div class="medical-step-content">
                <!-- Section Header with Cross Icon -->
                <div class="medical-section-header">
                  <img src="assets/images/step2-cross-icon.png" alt="Détails médicaux" class="section-cross-icon" />
                  <div class="section-title-wrap">
                    <h3 class="section-title">Détails médicaux</h3>
                    <p class="section-subtitle">Mettez à jour les informations médicales de votre animal (optionnel)</p>
                  </div>
                </div>

                <!-- Upper Card: Vaccination Status & Medical Records -->
                <div class="medical-upper-card">
                  <!-- Left: Vaccination Status -->
                  <div class="vaccination-col">
                    <label class="field-label-header">
                      <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.3" width="22" height="22" stroke-linecap="round" stroke-linejoin="round" class="header-icon-inline">
                        <path d="m18 2 4 4"></path>
                        <path d="m17 7 3-3"></path>
                        <path d="M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5"></path>
                        <path d="m9 11 4 4"></path>
                        <path d="m5 19-3 3"></path>
                        <path d="m14 4 6 6"></path>
                      </svg>
                      Statut vaccinal <span class="required-asterisk">*</span>
                    </label>

                    <div class="vaccination-radio-group">
                      <label class="custom-radio-option" (click)="editPetForm.vaccinationStatus = 'UP_TO_DATE'">
                        <span class="custom-radio-dot" [class.checked]="editPetForm.vaccinationStatus === 'UP_TO_DATE'">
                          @if (editPetForm.vaccinationStatus === 'UP_TO_DATE') {
                            <span class="inner-dot"></span>
                          }
                        </span>
                        <span class="radio-option-text">À jour</span>
                      </label>

                      <label class="custom-radio-option" (click)="editPetForm.vaccinationStatus = 'PARTIALLY'">
                        <span class="custom-radio-dot" [class.checked]="editPetForm.vaccinationStatus === 'PARTIALLY'">
                          @if (editPetForm.vaccinationStatus === 'PARTIALLY') {
                            <span class="inner-dot"></span>
                          }
                        </span>
                        <span class="radio-option-text">Partiellement vacciné</span>
                      </label>

                      <label class="custom-radio-option" (click)="editPetForm.vaccinationStatus = 'NOT_VACCINATED'">
                        <span class="custom-radio-dot" [class.checked]="editPetForm.vaccinationStatus === 'NOT_VACCINATED'">
                          @if (editPetForm.vaccinationStatus === 'NOT_VACCINATED') {
                            <span class="inner-dot"></span>
                          }
                        </span>
                        <span class="radio-option-text">Non vacciné</span>
                      </label>
                    </div>
                    <div class="declared-vaccines-box">
                      <label class="declared-vaccines-label">
                        <span>💉</span>
                        <span>Vaccins reçus par l'animal</span>
                      </label>
                      <input
                        type="text"
                        [(ngModel)]="editPetForm.declaredVaccines"
                        class="styled-input declared-vaccines-input"
                        placeholder="ex. Rage, Typhus, Coryza (séparés par des virgules)"
                      />
                    </div>
                  </div>

                  <!-- Right: Medical Records -->
                  <div class="medical-records-col">
                    <label class="field-label-header">
                      <img src="assets/images/step2-folder-icon.png" alt="Dossiers médicaux" class="header-icon-img" />
                      Dossiers médicaux
                    </label>

                    <label class="medical-upload-dropzone" [class.has-file]="!!editPetForm.medicalRecordsFileName">
                      <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" class="medical-cloud-icon">
                        <path d="M7 16a4 4 0 0 1-.88-7.9A5 5 0 0 1 15.9 6L16 6a5 5 0 0 1 1 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                      </svg>
                      <span class="medical-upload-title">
                        {{ editPetForm.medicalRecordsFileName ? editPetForm.medicalRecordsFileName : 'Cliquez pour télécharger les dossiers médicaux' }}
                      </span>
                      <span class="medical-upload-subtitle">PNG, JPG ou PDF (Max 5 Mo)</span>
                      <input type="file" accept=".png,.jpg,.jpeg,.pdf" (change)="onEditMedicalRecordSelected($event)" style="display:none" />
                    </label>
                  </div>
                </div>

                <!-- 2x2 Grid of Medical Fields -->
                <div class="medical-fields-grid">
                  <!-- Row 1 Left: Health Conditions -->
                  <div class="form-field-wrap">
                    <label class="field-label">
                      <img src="assets/images/step2-heart-icon.png" alt="Problèmes de santé" class="field-icon-img heart-icon-img" />
                      Problèmes de santé
                    </label>
                    <div class="input-with-icon-right">
                      <input type="text" [(ngModel)]="editPetForm.healthConditions" class="styled-input with-suffix" placeholder="ex. Allergies, maladies chroniques..." />
                      <span class="suffix-info" title="Information concernant les conditions médicales">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16" stroke-linecap="round" stroke-linejoin="round">
                          <circle cx="12" cy="12" r="10"></circle>
                          <line x1="12" y1="16" x2="12" y2="12"></line>
                          <line x1="12" y1="8" x2="12.01" y2="8"></line>
                        </svg>
                      </span>
                    </div>
                  </div>

                  <!-- Row 1 Right: Current Medications -->
                  <div class="form-field-wrap">
                    <label class="field-label">
                      <img src="assets/images/step2-pills-icon.png" alt="Médicaments actuels" class="field-icon-img pills-icon-img" />
                      Médicaments actuels
                    </label>
                    <input type="text" [(ngModel)]="editPetForm.currentMedications" class="styled-input" placeholder="ex. Antifongique, Insuline..." />
                  </div>

                  <!-- Row 2 Left: Allergies -->
                  <div class="form-field-wrap">
                    <label class="field-label">
                      <img src="assets/images/step2-paw-cross-icon.png" alt="Allergies" class="field-icon-img" />
                      Allergies
                    </label>
                    <input type="text" [(ngModel)]="editPetForm.allergies" class="styled-input" placeholder="ex. Pollen, Poulet..." />
                  </div>

                  <!-- Row 2 Right: Additional Notes -->
                  <div class="form-field-wrap">
                    <label class="field-label">
                      <img src="assets/images/step2-notes-icon.png" alt="Notes supplémentaires" class="field-icon-img notes-icon-img" />
                      Notes supplémentaires
                    </label>
                    <input type="text" [(ngModel)]="editPetForm.additionalNotes" class="styled-input" placeholder="Toute autre information importante..." />
                  </div>
                </div>

                <!-- Bottom Info Banner -->
                <div class="medical-info-banner">
                  <div class="banner-left-info">
                    <span class="info-circle-badge">i</span>
                    <span class="info-text">Ces informations nous aident à prodiguer les meilleurs soins à votre animal.</span>
                  </div>
                  <img src="assets/images/green-paw-icon.png" alt="patte" class="banner-paw-watermark-small" />
                </div>
              </div>

              @if (editFormErrorMessage) {
                <div class="modal-error-alert" role="alert">
                  <span class="error-alert-icon">⚠️</span>
                  <span class="error-alert-text">{{ editFormErrorMessage }}</span>
                </div>
              }

              <!-- Step 2 Footer Actions -->
              <div class="add-pet-footer-actions">
                <button type="button" class="btn-step-prev" (click)="editModalStep = 1">
                  ← Précédent
                </button>
                <button type="button" class="btn-step-next" [disabled]="isSavingPet" (click)="savePetDetails()">
                  {{ isSavingPet ? 'Enregistrement...' : 'Enregistrer les modifications →' }}
                </button>
              </div>
            }
          </div>
        </div>
      </div>
    }

    <!-- MODAL: ADD/EDIT MEDICATION (PostgreSQL Sync) -->
    @if (showAddMedicationModal) {
      <div class="modal-overlay">
        <div class="modal-card">
          <div class="modal-header">
            <h3 class="modal-title">{{ editingMedicationId ? 'Modifier le médicament / ordonnance' : 'Ajouter un médicament / ordonnance' }}</h3>
            <button class="btn-modal-close" (click)="showAddMedicationModal = false">✕</button>
          </div>
          <div class="modal-body">
            <div class="form-group">
              <label class="form-label">Nom du médicament *</label>
              <input type="text" [(ngModel)]="newMedicationForm.name" placeholder="Ex: Amoxicilline 250mg, Nexgard Spectra..." class="form-input" />
            </div>

            <div class="form-group">
              <label class="form-label">Posologie & Fréquence *</label>
              <input type="text" [(ngModel)]="newMedicationForm.dosage" placeholder="Ex: 1 comprimé matin et soir (7 jours)" class="form-input" />
            </div>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px;">
              <div class="form-group">
                <label class="form-label">Date de début *</label>
                <input type="date" [(ngModel)]="newMedicationForm.startDate" class="form-input" />
              </div>
              <div class="form-group">
                <label class="form-label">Prochaine dose / Rappel</label>
                <input type="date" [(ngModel)]="newMedicationForm.nextDoseDate" class="form-input" />
              </div>
            </div>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px;">
              <div class="form-group">
                <label class="form-label">Statut *</label>
                <select [(ngModel)]="newMedicationForm.status" class="form-select">
                  <option value="En cours">En cours</option>
                  <option value="Préventif">Préventif</option>
                  <option value="Terminé">Terminé</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Vétérinaire prescripteur</label>
                <input type="text" [(ngModel)]="newMedicationForm.veterinarianName" placeholder="Dr. Nom Prénom" class="form-input" />
              </div>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn-cancel" (click)="showAddMedicationModal = false">Annuler</button>
            <button class="btn-submit" (click)="submitMedication()">{{ editingMedicationId ? 'Mettre à jour' : 'Enregistrer le traitement' }}</button>
          </div>
        </div>
      </div>
    }

    @if (showDeletePetModal) {
      <div class="modal-overlay">
        <div class="modal-card" style="max-width:440px;">
          <div class="modal-header">
            <h3 class="modal-title" style="color:#b91c1c;">Supprimer cet animal</h3>
            <button class="btn-modal-close" (click)="showDeletePetModal = false">✕</button>
          </div>
          <div class="modal-body">
            <p style="margin:0;font-size:14px;color:#334155;line-height:1.5;">
              Supprimer <strong>{{ currentPet().name }}</strong> et son dossier médical ? Cette action est définitive.
            </p>
          </div>
          <div class="modal-footer">
            <button class="btn-cancel" (click)="showDeletePetModal = false">Annuler</button>
            <button class="btn-submit" style="background:#dc2626;" (click)="confirmDeletePet()">Confirmer la suppression</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    :host {
      display: block;
      width: 100%;
      background: #f4faf6;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #1e293b;
      box-sizing: border-box;
    }

    * { box-sizing: border-box; }

    .pet-detail-page {
      max-width: 1340px;
      margin: 0 auto;
      padding: 24px 28px 48px;
    }

    .back-nav-wrap {
      margin-bottom: 18px;
      position: relative;
      display: flex;
      align-items: center;

      .top-nav-paw {
        position: absolute;
        left: 390px;
        top: -12px;
        pointer-events: none;
        opacity: 0.22;

        .top-paw-img {
          width: 60px;
          height: auto;
          transform: rotate(10deg);
          display: block;
        }
      }
    }

    .btn-back {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: #e6f7ef;
      border: 1px solid rgba(5, 150, 105, 0.15);
      padding: 8px 18px;
      font-size: 14px;
      font-weight: 700;
      color: #059669;
      cursor: pointer;
      border-radius: 9999px;
      transition: all 0.2s ease;
      &:hover {
        background: #d1fae5;
        transform: translateX(-3px);
      }
    }

    /* Hero Banner Profile (Exact Mockup Match) */
    .pet-hero-banner {
      position: relative;
      background: linear-gradient(112deg, #e4f9f0 0%, #d4f5e7 35%, #def7ed 70%, #c4f1dc 100%);
      border-radius: 24px;
      padding: 30px 36px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 32px;
      box-shadow: 0 4px 20px rgba(16, 185, 129, 0.08);
      margin-bottom: 24px;
      overflow: hidden;

      .banner-paw-pattern {
        position: absolute;
        inset: 0;
        pointer-events: none;
        overflow: hidden;

        .bg-paw {
          position: absolute;
          opacity: 0.28;
          object-fit: contain;
          pointer-events: none;

          &.p1 {
            width: 72px;
            height: auto;
            top: 14px;
            left: 380px;
            transform: rotate(-15deg);
          }

          &.p2 {
            width: 68px;
            height: auto;
            top: 16px;
            left: 585px;
            transform: rotate(12deg);
          }

          &.p3 {
            width: 82px;
            height: auto;
            bottom: 6px;
            left: 550px;
            transform: rotate(22deg);
          }
        }
      }

      .hero-left {
        display: flex;
        align-items: center;
        gap: 28px;
        z-index: 1;

        .pet-avatar-wrapper {
          position: relative;
          width: 140px;
          height: 140px;
          border-radius: 24px;
          overflow: visible;
          flex-shrink: 0;

          .hero-avatar-img {
            width: 100%;
            height: 100%;
            border-radius: 24px;
            object-fit: cover;
            display: block;
            box-shadow: 0 8px 24px rgba(16, 185, 129, 0.2);
            background: #a7f3d0;
          }

          .avatar-camera-btn {
            position: absolute;
            bottom: -4px;
            right: -4px;
            width: 36px;
            height: 36px;
            border-radius: 50%;
            background: #059669;
            color: #ffffff;
            border: 3px solid #ffffff;
            box-shadow: 0 4px 10px rgba(5, 150, 105, 0.35);
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: all 0.2s;
            &:hover {
              transform: scale(1.08);
              background: #047857;
            }
          }
        }

        .hero-text-block {
          .hero-name-row {
            display: flex;
            align-items: center;
            gap: 10px;

            .hero-pet-name {
              margin: 0;
              font-size: 34px;
              font-weight: 800;
              color: #0f172a;
              letter-spacing: -0.5px;
            }

            .hero-gender-icon {
              width: 26px;
              height: 26px;
              object-fit: contain;
              vertical-align: middle;
              margin-left: 6px;
              display: inline-block;
              filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.08));
            }
          }

          .hero-subtext {
            margin: 4px 0 10px;
            font-size: 15px;
            font-weight: 600;
            color: #475569;
          }

          .hero-badges-row {
            display: flex;
            align-items: center;
            gap: 10px;
            margin-bottom: 12px;

            .hero-pill {
              display: inline-flex;
              align-items: center;
              gap: 6px;
              background: rgba(255, 255, 255, 0.7);
              backdrop-filter: blur(4px);
              border: 1px solid rgba(5, 150, 105, 0.2);
              border-radius: 9999px;
              padding: 5px 14px;
              font-size: 13.5px;
              font-weight: 700;
              color: #065f46;

              .pill-icon { font-size: 14px; }
              .pill-svg { width: 14px; height: 14px; }

              &.pill-warn {
                background: rgba(254, 243, 199, 0.9);
                border-color: rgba(217, 119, 6, 0.35);
                color: #92400e;
              }
            }
          }

          .hero-quote {
            margin: 0;
            font-size: 14px;
            font-weight: 500;
            color: #1e293b;
          }
        }
      }

      /* Floating Health Status Card Right */
      .health-status-card {
        background: #ffffff;
        border-radius: 20px;
        padding: 20px 24px;
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.06);
        border: 1px solid rgba(226, 232, 240, 0.8);
        min-width: 270px;
        position: relative;
        overflow: hidden;
        z-index: 1;

        .health-card-paw-decor {
          position: absolute;
          top: -8px;
          right: -8px;
          width: 78px;
          pointer-events: none;
          z-index: 0;

          .card-decor-paw {
            width: 100%;
            height: auto;
            opacity: 0.28;
            transform: rotate(16deg);
            display: block;
          }
        }

        .health-card-inner {
          display: flex;
          align-items: center;
          gap: 16px;
          position: relative;
          z-index: 1;

          .heartbeat-badge-icon {
            width: 52px;
            height: 52px;
            border-radius: 50%;
            background: #059669;
            display: flex;
            align-items: center;
            justify-content: center;
            box-shadow: 0 4px 14px rgba(5, 150, 105, 0.3);
            flex-shrink: 0;
          }

          .health-card-text {
            .health-status-label {
              font-size: 12.5px;
              font-weight: 700;
              color: #475569;
            }

            .health-status-title {
              font-size: 26px;
              font-weight: 800;
              color: #059669;
              line-height: 1.1;
              margin: 2px 0 4px;
            }

            .health-status-bottom {
              display: flex;
              align-items: center;
              gap: 8px;

              .health-status-note {
                font-size: 12.5px;
                color: #64748b;
                font-weight: 500;
              }

              .status-check-circle {
                width: 18px;
                height: 18px;
                border-radius: 50%;
                background: #10b981;
                display: inline-flex;
                align-items: center;
                justify-content: center;
              }
            }
          }
        }

        &.status-warn {
          border-color: rgba(245, 158, 11, 0.4);

          .health-card-inner {
            .heartbeat-badge-icon {
              background: #d97706;
              box-shadow: 0 4px 14px rgba(217, 119, 6, 0.3);
            }

            .health-card-text {
              .health-status-title {
                color: #b45309;
              }

              .health-status-bottom .status-check-circle {
                background: #f59e0b;
              }
            }
          }
        }
      }
    }

    /* Navigation Tabs Row */
    .detail-nav-tabs {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 24px;
      overflow: visible;
      position: relative;
      z-index: 60;

      .nav-tab {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 14px;
        padding: 10px 20px;
        font-size: 14px;
        font-weight: 700;
        color: #1e293b;
        cursor: pointer;
        transition: all 0.2s;
        white-space: nowrap;

        .tab-img-icon {
          width: 20px;
          height: 20px;
          object-fit: contain;
          vertical-align: middle;
          transition: filter 0.2s;
        }

        &:hover {
          border-color: #059669;
          color: #059669;
          background: #f0fdf4;
        }

        &.active {
          background: #059669;
          color: #ffffff;
          border-color: #059669;
          box-shadow: 0 4px 14px rgba(5, 150, 105, 0.25);

          .tab-img-icon {
            filter: brightness(0) invert(1);
          }

          svg { stroke: #ffffff; }
        }
      }

      .more-tab-container {
        position: relative;
        display: inline-block;

        .more-dropdown-menu {
          position: absolute;
          top: calc(100% + 10px);
          right: 0;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 18px;
          box-shadow: 0 16px 36px rgba(0, 0, 0, 0.12), 0 2px 8px rgba(0, 0, 0, 0.04);
          padding: 8px;
          z-index: 99999;
          min-width: 250px;
          display: flex;
          flex-direction: column;
          gap: 6px;
          animation: moreDropAnim 0.18s cubic-bezier(0.16, 1, 0.3, 1);

          .dropdown-item {
            width: 100%;
            text-align: left;
            background: #ffffff;
            border: 1px solid transparent;
            border-radius: 12px;
            padding: 12px 16px;
            font-size: 14px;
            font-weight: 700;
            color: #1e293b;
            cursor: pointer;
            display: flex;
            align-items: center;
            gap: 12px;
            transition: all 0.18s ease;

            .item-icon {
              font-size: 18px;
              display: inline-flex;
              align-items: center;
              justify-content: center;
            }

            .item-label {
              flex: 1;
              color: #1e293b;
              font-weight: 700;
            }

            &:hover {
              background: #f0fdf4;
              border-color: #a7f3d0;
              color: #047857;
              transform: translateX(2px);

              .item-label {
                color: #047857;
              }
            }

            &.active-item {
              background: #ecfdf5;
              border-color: #6ee7b7;
              color: #059669;

              .item-label {
                color: #059669;
                font-weight: 800;
              }
            }
          }
        }
      }
    }

    @keyframes moreDropAnim {
      from {
        opacity: 0;
        transform: translateY(-8px) scale(0.96);
      }
      to {
        opacity: 1;
        transform: translateY(0) scale(1);
      }
    }

    /* Middle 3-Column Grid */
    .middle-grid-row {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 22px;
      margin-bottom: 22px;
    }

    .info-card {
      background: #ffffff;
      border-radius: 20px;
      padding: 22px 24px;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.03);
      border: 1px solid #eef2f6;
      position: relative;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      justify-content: space-between;

      .card-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 18px;

        .head-left {
          display: flex;
          align-items: center;
          gap: 10px;

          .head-icon-circle {
            width: 36px;
            height: 36px;
            border-radius: 10px;
            background: #e6f7ef;
            display: flex;
            align-items: center;
            justify-content: center;
          }

          .card-title {
            margin: 0;
            font-size: 17px;
            font-weight: 800;
            color: #0f172a;
            letter-spacing: -0.2px;
          }
        }

        .pet-actions-container {
          position: relative;
          display: inline-block;

          .btn-actions-kebab {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 34px;
            height: 34px;
            background: #f1f5f9;
            border: 1px solid #e2e8f0;
            border-radius: 10px;
            color: #475569;
            cursor: pointer;
            transition: all 0.18s ease;

            &:hover,
            &.active {
              background: #ecfdf5;
              border-color: #a7f3d0;
              color: #059669;
            }
          }

          .pet-actions-dropdown {
            position: absolute;
            top: calc(100% + 8px);
            right: 0;
            background: #ffffff;
            border: 1px solid #e2e8f0;
            border-radius: 14px;
            box-shadow: 0 16px 36px rgba(0, 0, 0, 0.14), 0 2px 8px rgba(0, 0, 0, 0.05);
            padding: 6px;
            z-index: 99999;
            min-width: 170px;
            display: flex;
            flex-direction: column;
            gap: 4px;
            animation: moreDropAnim 0.18s cubic-bezier(0.16, 1, 0.3, 1);

            .pet-action-item {
              width: 100%;
              display: flex;
              align-items: center;
              gap: 10px;
              background: #ffffff;
              border: 1px solid transparent;
              border-radius: 10px;
              padding: 10px 14px;
              font-size: 13.5px;
              font-weight: 700;
              color: #1e293b;
              cursor: pointer;
              transition: all 0.18s ease;

              svg {
                flex-shrink: 0;
              }

              span {
                flex: 1;
                text-align: left;
              }

              &:hover {
                background: #f0fdf4;
                border-color: #a7f3d0;
                color: #047857;
              }

              &.danger {
                color: #dc2626;

                &:hover {
                  background: #fef2f2;
                  border-color: #fecaca;
                  color: #b91c1c;
                }
              }
            }
          }
        }

        .btn-card-link {
          background: none;
          border: none;
          color: #059669;
          font-size: 13.5px;
          font-weight: 700;
          cursor: pointer;
          transition: color 0.2s;
          &:hover {
            color: #047857;
            text-decoration: underline;
          }
        }
      }
    }

    /* Shared Medical Details Card */
    .shared-medical-details-card {
      margin-top: 20px;
      border: 1px solid #e2e8f0;
      box-shadow: 0 6px 24px rgba(15, 23, 42, 0.04);

      .smd-head {
        align-items: center;
        flex-wrap: wrap;
        gap: 12px;
        padding-bottom: 14px;
        border-bottom: 1px solid #f1f5f9;
        margin-bottom: 16px;
      }

      .smd-head-icon {
        width: 40px;
        height: 40px;
        border-radius: 12px;
      }

      .smd-subtitle {
        margin: 3px 0 0;
        font-size: 12.5px;
        color: #64748b;
        font-weight: 500;
      }

      .btn-edit-medical-pill {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 9px 18px;
        border-radius: 9999px;
        border: 1.5px solid #a7f3d0;
        background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%);
        color: #047857;
        font-family: inherit;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
        box-shadow: 0 2px 8px rgba(5, 150, 105, 0.12);
        transition: all 0.2s ease;

        &:hover {
          background: linear-gradient(135deg, #059669 0%, #047857 100%);
          border-color: #059669;
          color: #ffffff;
          transform: translateY(-1px);
          box-shadow: 0 6px 16px rgba(5, 150, 105, 0.24);
        }
      }

      .smd-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 14px;
      }

      @media (max-width: 1024px) {
        .smd-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      @media (max-width: 640px) {
        .smd-grid { grid-template-columns: 1fr; }
      }

      .smd-item {
        padding: 13px 15px;
        border-radius: 14px;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        display: flex;
        flex-direction: column;
        gap: 7px;
        transition: border-color 0.2s, background 0.2s, box-shadow 0.2s;

        &:hover {
          background: #ffffff;
          border-color: #a7f3d0;
          box-shadow: 0 4px 12px rgba(5, 150, 105, 0.07);
        }

        &.smd-full {
          grid-column: 1 / -1;
        }
      }

      .smd-item-head {
        display: flex;
        align-items: center;
        gap: 7px;
      }

      .smd-mini-icon {
        font-size: 14px;
        line-height: 1;
      }

      .smd-label {
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        color: #64748b;
      }

      .smd-value {
        font-size: 13.5px;
        font-weight: 600;
        color: #0f172a;
        line-height: 1.45;
        word-break: break-word;

        &.muted {
          color: #64748b;
          font-weight: 500;
        }
      }

      .smd-value-wrap {
        display: flex;
        align-items: center;
      }

      .smd-status-badge {
        display: inline-flex;
        align-items: center;
        padding: 4px 11px;
        border-radius: 9999px;
        font-size: 12.5px;
        font-weight: 700;
        background: #e2e8f0;
        color: #334155;

        &.up {
          background: #dcfce7;
          color: #15803d;
        }
        &.part {
          background: #fef3c7;
          color: #b45309;
        }
        &.none {
          background: #fee2e2;
          color: #b91c1c;
        }
        &.neutral {
          background: #f1f5f9;
          color: #475569;
        }
      }
    }

    /* 1. Pet Information Card */
    .pet-info-card {
      .info-table {
        display: flex;
        flex-direction: column;
        gap: 10px;

        .info-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding-bottom: 6px;
          border-bottom: 1px solid #f8fafc;
          font-size: 13.5px;

          .info-label {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            font-weight: 600;
            color: #475569;

            .row-icon {
              width: 16px;
              height: 16px;
            }
          }

          .info-val {
            font-weight: 700;
            color: #0f172a;

            .info-gender-icon {
              width: 18px;
              height: 18px;
              object-fit: contain;
              vertical-align: middle;
              margin-left: 6px;
              display: inline-block;
            }
          }
        }
      }
    }

    /* 2. Health Summary Card */
    .health-summary-card {
      .health-summary-body {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        padding: 6px 0;

        .donut-column {
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;

          .donut-chart-wrap {
            position: relative;
            width: 110px;
            height: 110px;

            .donut-svg {
              width: 100%;
              height: 100%;
            }

            .donut-center-heart {
              position: absolute;
              inset: 0;
              display: flex;
              align-items: center;
              justify-content: center;
            }
          }

          .donut-bottom-label {
            margin-top: 10px;
            text-align: center;

            .donut-sub-text {
              display: block;
              font-size: 12px;
              font-weight: 600;
              color: #64748b;
            }

            .donut-main-text {
              display: block;
              font-size: 20px;
              font-weight: 800;
              color: #059669;
              line-height: 1.1;
            }
          }
        }

        .health-checklist {
          display: flex;
          flex-direction: column;
          gap: 14px;
          flex: 1;
          padding-left: 8px;

          .health-check-item {
            display: flex;
            align-items: center;
            gap: 10px;
            font-size: 13.5px;
            font-weight: 600;
            color: #1e293b;

            .green-check-dot {
              width: 20px;
              height: 20px;
              border-radius: 50%;
              background: #059669;
              display: flex;
              align-items: center;
              justify-content: center;
              flex-shrink: 0;

              &.warn-dot {
                background: #d97706;
              }
            }
          }
        }
      }
    }

    /* 3. Next Visit Card */
    .next-visit-card {
      position: relative;

      .watermark-stethoscope {
        position: absolute;
        right: 16px;
        top: 12px;
        width: 80px;
        height: 80px;
        pointer-events: none;
      }

      .visit-content-row {
        display: flex;
        align-items: center;
        gap: 16px;
        margin: 12px 0 20px;

        .visit-date-badge {
          width: 68px;
          height: 68px;
          border-radius: 16px;
          background: #f8fafc;
          border: 1.5px solid #e2e8f0;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;

          .date-month {
            font-size: 12px;
            font-weight: 800;
            color: #059669;
            letter-spacing: 0.5px;
            text-transform: uppercase;
          }

          .date-day {
            font-size: 26px;
            font-weight: 900;
            color: #0f172a;
            line-height: 1;
          }
        }

        .visit-meta {
          flex: 1;

          .visit-type {
            margin: 0 0 4px;
            font-size: 16px;
            font-weight: 800;
            color: #0f172a;
          }

          .visit-time {
            margin: 0 0 4px;
            font-size: 13px;
            font-weight: 600;
            color: #64748b;
            display: flex;
            align-items: center;
            gap: 5px;
          }

          .visit-doctor {
            margin: 0;
            font-size: 13px;
            font-weight: 600;
            color: #64748b;
            display: flex;
            align-items: center;
            gap: 5px;
          }
        }
      }

      .btn-add-calendar {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        background: #059669;
        color: #ffffff;
        border: none;
        border-radius: 12px;
        padding: 12px;
        font-size: 14px;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.2s;
        &:hover {
          background: #047857;
        }
      }
    }

    /* Bottom 2-Column Grid (50% / 50% split) */
    .bottom-grid-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 22px;
    }

    /* 4. Vaccination History Card */
    .vaccination-history-card {
      .vac-history-table {
        display: flex;
        flex-direction: column;
        gap: 12px;

        .vac-history-row {
          display: grid;
          grid-template-columns: 2fr 1.2fr 1.2fr;
          align-items: center;
          padding: 11px 14px;
          background: #f8fafc;
          border-radius: 12px;
          font-size: 13.5px;

          .vac-col-name {
            display: flex;
            align-items: center;
            gap: 10px;
            font-weight: 700;
            color: #0f172a;

            .vac-check-circle {
              width: 18px;
              height: 18px;
              border-radius: 50%;
              background: #059669;
              display: flex;
              align-items: center;
              justify-content: center;
              flex-shrink: 0;
            }
          }

          .vac-col-date {
            color: #475569;
            font-weight: 500;
          }

          .vac-col-valid {
            color: #64748b;
            font-weight: 500;
            text-align: right;
          }
        }
      }
    }

    /* 5. Medical History Card */
    .medical-history-card {
      position: relative;

      .watermark-paw {
        position: absolute;
        right: 18px;
        top: 8px;
        width: 68px;
        pointer-events: none;

        .card-watermark-paw {
          width: 100%;
          height: auto;
          opacity: 0.22;
          transform: rotate(16deg);
          display: block;
        }
      }

      .med-history-list {
        display: flex;
        flex-direction: column;
        gap: 12px;

        .med-history-row {
          display: flex;
          align-items: center;
          gap: 14px;
          padding: 10px 14px;
          background: #f8fafc;
          border-radius: 12px;
          cursor: pointer;
          transition: all 0.2s;
          &:hover {
            background: #f1f5f9;
          }

          .med-date-badge {
            width: 48px;
            height: 48px;
            border-radius: 12px;
            background: #ffffff;
            border: 1px solid #e2e8f0;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;

            .med-date-month {
              font-size: 11px;
              font-weight: 800;
              color: #64748b;
              text-transform: uppercase;
            }

            .med-date-day {
              font-size: 17px;
              font-weight: 900;
              color: #0f172a;
              line-height: 1;
            }
          }

          .med-info-content {
            flex: 1;

            .med-title {
              margin: 0 0 2px;
              font-size: 14.5px;
              font-weight: 700;
              color: #0f172a;
            }

            .med-subtitle {
              margin: 0;
              font-size: 12.5px;
              color: #64748b;
            }
          }

          .med-chevron {
            color: #94a3b8;
            display: flex;
            align-items: center;
          }
        }
      }
    }

    /* Backend Feature Containers (Vaccinations, Consultations, Authorizations, Eligibility) */
    .feature-tab-container {
      background: #ffffff;
      border-radius: 20px;
      padding: 24px;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.03);
      border: 1px solid #eef2f6;

      .tab-top-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 24px;

        .tab-main-title {
          margin: 0 0 4px;
          font-size: 20px;
          font-weight: 800;
          color: #0f172a;
        }

        .tab-sub-title {
          margin: 0;
          font-size: 13.5px;
          color: #64748b;
        }

        .btn-primary-action {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          background: #059669;
          color: #ffffff;
          border: none;
          border-radius: 12px;
          padding: 10px 18px;
          font-size: 14px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.2s;
          &:hover { background: #047857; }
        }

        .btn-refresh-eligibility {
          background: #e6f7ef;
          color: #059669;
          border: 1px solid rgba(5, 150, 105, 0.2);
          border-radius: 12px;
          padding: 10px 18px;
          font-size: 14px;
          font-weight: 700;
          cursor: pointer;
          &:hover { background: #d1fae5; }
        }
      }

      .cards-list-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
        gap: 16px;

        .item-feature-card {
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 16px;
          padding: 18px;

          .card-badge-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            margin-bottom: 12px;

            .vaccine-icon-circle {
              width: 34px;
              height: 34px;
              border-radius: 8px;
              background: #e6f7ef;
              display: flex;
              align-items: center;
              justify-content: center;
            }

            .status-tag {
              font-size: 12px;
              font-weight: 700;
              padding: 4px 10px;
              border-radius: 9999px;
              &.success { background: #dcfce7; color: #15803d; }
            }
          }

          .item-title {
            margin: 0 0 12px;
            font-size: 16px;
            font-weight: 800;
            color: #0f172a;
          }

          .item-meta-grid {
            display: flex;
            flex-direction: column;
            gap: 6px;
            font-size: 13px;

            .meta-row {
              display: flex;
              justify-content: space-between;
              .meta-k { color: #64748b; }
              .meta-v { font-weight: 600; color: #0f172a; }
              .text-highlight { color: #059669; font-weight: 700; }
              .mono { font-family: monospace; }
            }
          }
        }
      }

      .records-full-list {
        display: flex;
        flex-direction: column;
        gap: 16px;

        .consultation-card {
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 16px;
          padding: 20px;

          .consultation-top {
            display: flex;
            align-items: center;
            justify-content: space-between;
            margin-bottom: 14px;

            .consult-date-badge {
              font-size: 12px;
              font-weight: 700;
              color: #059669;
              background: #e6f7ef;
              padding: 3px 10px;
              border-radius: 9999px;
            }

            .consult-diag {
              margin: 6px 0 0;
              font-size: 17px;
              font-weight: 800;
              color: #0f172a;
            }

            .consult-vet-badge {
              display: inline-flex;
              align-items: center;
              gap: 6px;
              font-size: 13px;
              font-weight: 600;
              color: #475569;
            }
          }

          .consult-details {
            display: flex;
            flex-direction: column;
            gap: 10px;

            .detail-block {
              .detail-label { font-size: 12px; font-weight: 700; color: #64748b; text-transform: uppercase; }
              .detail-text { margin: 2px 0 0; font-size: 14px; color: #1e293b; }
            }
          }
        }
      }

      .auth-table-card {
        overflow-x: auto;

        .auth-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 13.5px;

          th {
            text-align: left;
            padding: 12px 14px;
            color: #64748b;
            font-weight: 700;
            border-bottom: 1px solid #e2e8f0;
          }

          td {
            padding: 14px;
            border-bottom: 1px solid #f1f5f9;
            color: #1e293b;

            &.col-vet {
              display: flex;
              align-items: center;
              gap: 10px;

              .vet-avatar-small {
                width: 32px;
                height: 32px;
                border-radius: 50%;
                background: #e6f7ef;
                color: #059669;
                display: flex;
                align-items: center;
                justify-content: center;
                font-weight: 800;
                font-size: 12px;
              }

              .vet-text {
                display: flex;
                flex-direction: column;
                .vet-name { font-weight: 700; color: #0f172a; }
                .vet-clinic { font-size: 12px; color: #64748b; }
              }
            }

            .scope-pill {
              font-size: 12px;
              font-weight: 700;
              padding: 4px 10px;
              border-radius: 9999px;
              background: #f1f5f9;
              color: #475569;
              &.full_access { background: #dcfce7; color: #15803d; }
              &.read_only { background: #e0f2fe; color: #0369a1; }
            }

            .status-indicator {
              font-weight: 700;
              color: #64748b;
              &.active { color: #059669; }
            }

            .btn-revoke {
              background: #fee2e2;
              color: #b91c1c;
              border: none;
              padding: 6px 12px;
              border-radius: 8px;
              font-weight: 700;
              font-size: 12px;
              cursor: pointer;
            }

            .revoked-label { color: #94a3b8; font-size: 12px; }
          }
        }
      }

      .eligibility-content {
        .status-banner {
          display: flex;
          align-items: center;
          gap: 18px;
          padding: 20px 24px;
          border-radius: 16px;
          margin-bottom: 24px;
          &.eligible { background: #ecfdf5; border: 1.5px solid #a7f3d0; }
          &.not-eligible { background: #fef2f2; border: 1.5px solid #fecaca; }

          .status-banner-heading { margin: 0 0 4px; font-size: 18px; font-weight: 800; color: #0f172a; }
          .status-banner-sub { margin: 0; font-size: 13.5px; color: #475569; }
        }

        .checklist-section {
          background: #f8fafc;
          border-radius: 16px;
          padding: 20px;

          .checklist-title { margin: 0 0 14px; font-size: 15px; font-weight: 800; color: #0f172a; }
          .criteria-list {
            list-style: none;
            padding: 0;
            margin: 0;
            display: flex;
            flex-direction: column;
            gap: 10px;

            .criteria-item {
              display: flex;
              align-items: center;
              gap: 10px;
              font-size: 14px;
              font-weight: 600;
              color: #1e293b;

              .check-bullet {
                width: 22px;
                height: 22px;
                border-radius: 50%;
                background: #059669;
                color: white;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 12px;
                font-weight: 800;
              }
            }
          }
        }
      }
    }

    /* Modals */
    .modal-overlay {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.5);
      backdrop-filter: blur(4px);
      z-index: 1000;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }

    .modal-card {
      background: #ffffff;
      border-radius: 20px;
      width: 100%;
      max-width: 520px;
      box-shadow: 0 20px 40px rgba(0, 0, 0, 0.15);
      overflow: hidden;

      .modal-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 20px 24px;
        border-bottom: 1px solid #f1f5f9;

        .modal-title { margin: 0; font-size: 18px; font-weight: 800; color: #0f172a; }
        .btn-modal-close { background: none; border: none; font-size: 18px; cursor: pointer; color: #64748b; }
      }

      .modal-body {
        padding: 24px;
        display: flex;
        flex-direction: column;
        gap: 16px;

        .form-group {
          display: flex;
          flex-direction: column;
          gap: 6px;

          .form-label { font-size: 13px; font-weight: 700; color: #334155; }
          .form-input, .form-select, .form-textarea {
            padding: 10px 14px;
            border: 1px solid #cbd5e1;
            border-radius: 10px;
            font-size: 14px;
            outline: none;
            font-family: inherit;
            &:focus { border-color: #059669; box-shadow: 0 0 0 3px rgba(5, 150, 105, 0.12); }
          }
        }

        .form-row-2 {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 14px;
        }
      }

      .modal-footer {
        display: flex;
        justify-content: flex-end;
        gap: 12px;
        padding: 16px 24px;
        background: #f8fafc;
        border-top: 1px solid #f1f5f9;

        .btn-cancel {
          background: #ffffff;
          border: 1px solid #cbd5e1;
          border-radius: 10px;
          padding: 8px 16px;
          font-size: 13.5px;
          font-weight: 600;
          color: #475569;
          cursor: pointer;
        }

        .btn-submit {
          background: #059669;
          border: none;
          border-radius: 10px;
          padding: 8px 18px;
          font-size: 13.5px;
          font-weight: 700;
          color: white;
          cursor: pointer;
          &:hover { background: #047857; }
        }
      }
    }

    .chip-verdict-badge {
      display: inline-flex;
      align-items: center;
      padding: 2px 9px;
      border-radius: 9999px;
      font-size: 11px;
      font-weight: 700;
      background: #fef3c7;
      color: #92400e;
      &.verified { background: #dcfce7; color: #166534; }
      &.pending { background: #e0f2fe; color: #075985; }
    }

    /* ==========================
       MODAL : ÉDITION ANIMAL (design identique à « Ajouter un animal »)
       ========================== */
    .add-pet-modal-card {
      background: #ffffff;
      border-radius: 28px;
      width: 100%;
      max-width: 1040px;
      max-height: 94vh;
      box-shadow: 0 25px 60px -15px rgba(0, 0, 0, 0.3);
      display: flex;
      overflow: hidden;
      animation: modalFadeIn 0.25s cubic-bezier(0.16, 1, 0.3, 1);
    }

    @keyframes modalFadeIn {
      from { opacity: 0; transform: scale(0.96) translateY(12px); }
      to { opacity: 1; transform: scale(1) translateY(0); }
    }

    /* Left Side Banner */
    .add-pet-side-banner {
      width: 370px;
      flex-shrink: 0;
      position: relative;
      background: #e8fcf6;
      padding: 30px 24px 0;
      display: flex;
      flex-direction: column;
      border-right: 1px solid #d1fae5;
      overflow: hidden;

      .side-brand-header {
        position: relative;
        z-index: 10;
        margin-bottom: 14px;

        .side-logo-wrap {
          display: flex;
          align-items: center;
          gap: 12px;

          .brand-heart-icon {
            width: 44px;
            height: 44px;
            flex-shrink: 0;
            object-fit: contain;
          }

          .brand-title {
            font-size: 26px;
            font-weight: 800;
            color: #064e3b;
            letter-spacing: -0.4px;
            line-height: 1;

            .brand-subtitle {
              color: #059669;
              font-weight: 600;
            }
          }
        }
      }

      .side-intro {
        position: relative;
        z-index: 10;
        text-align: center;
        margin-top: 18px;
        margin-bottom: 8px;

        .side-main-title {
          font-size: 36px;
          font-weight: 800;
          color: #064e3b;
          letter-spacing: -0.6px;
          margin: 0 0 8px;
          line-height: 1.1;
          text-align: center;
        }

        .side-main-desc {
          font-size: 15px;
          color: #047857;
          line-height: 1.45;
          margin: 0 auto;
          font-weight: 500;
          letter-spacing: -0.1px;
          text-align: center;
        }
      }

      .side-illustration-wrap {
        margin-top: auto;
        margin-left: 0;
        margin-right: 0;
        margin-bottom: 8px;
        width: 100%;
        display: flex;
        justify-content: center;
        align-items: flex-end;
        border: none;
        background: transparent;
        box-shadow: none;
        padding: 0 8px;
        overflow: hidden;

        .side-illustration-img {
          width: 100%;
          max-height: 440px;
          height: auto;
          display: block;
          object-fit: contain;
          border: none;
          box-shadow: none;
          border-radius: 0;
        }
      }
    }

    /* Right Form Content */
    .add-pet-form-container {
      flex: 1;
      padding: 28px 36px 24px 32px;
      display: flex;
      flex-direction: column;
      overflow-y: auto;
      max-height: 94vh;
      background: #ffffff;

      .form-stepper-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 22px;
        padding-bottom: 14px;
        border-bottom: 1px solid #f1f5f9;

        .modal-stepper {
          display: flex;
          align-items: center;
          gap: 12px;

          .step-item {
            display: flex;
            align-items: center;
            gap: 8px;
            position: relative;
            padding-bottom: 6px;

            .step-badge {
              width: 26px;
              height: 26px;
              border-radius: 50%;
              background: #f1f5f9;
              border: 1.5px solid #cbd5e1;
              color: #64748b;
              font-size: 12px;
              font-weight: 700;
              display: flex;
              align-items: center;
              justify-content: center;
            }

            .step-label {
              font-size: 13.5px;
              font-weight: 600;
              color: #64748b;
            }

            &.completed {
              cursor: pointer;
              .step-badge {
                background: #059669;
                border-color: #059669;
                color: #ffffff;
              }
              .step-label {
                color: #064e3b;
                font-weight: 600;
              }
            }

            &.active {
              .step-badge {
                background: #059669;
                border-color: #059669;
                color: #ffffff;
                box-shadow: 0 2px 6px rgba(5, 150, 105, 0.35);
              }
              .step-label {
                color: #0f172a;
                font-weight: 700;
              }
              .step-active-bar {
                position: absolute;
                bottom: 0;
                left: 0;
                right: 0;
                height: 2.5px;
                background: #059669;
                border-radius: 9999px;
              }
            }
          }

          .step-divider-line {
            width: 32px;
            height: 2px;
            background: #e2e8f0;

            &.active-divider {
              background: #059669;
            }
          }
        }

        .btn-close-modal {
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 50%;
          width: 32px;
          height: 32px;
          font-size: 15px;
          color: #64748b;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.15s;
          &:hover {
            background: #fee2e2;
            color: #ef4444;
            border-color: #fca5a5;
          }
        }
      }

      /* Form Grid */
      .add-pet-form-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 14px 18px;

        .form-field-wrap {
          display: flex;
          flex-direction: column;
          gap: 6px;

          &.full-col {
            grid-column: 1 / -1;
          }

          .field-label {
            font-size: 12.5px;
            font-weight: 700;
            color: #064e3b;
            display: flex;
            align-items: center;
            gap: 6px;

            .field-icon {
              font-size: 14px;
            }

            .field-icon-img {
              width: 17px;
              height: 17px;
              object-fit: contain;
              display: inline-block;
              vertical-align: middle;

              &.photo-label-icon {
                width: 48px;
                height: 48px;
                object-fit: contain;
                filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.08));
              }
            }
          }

          .styled-input, .styled-select {
            width: 100%;
            height: 42px;
            padding: 0 14px;
            border: 1.5px solid #e2e8f0;
            border-radius: 12px;
            font-size: 13.5px;
            font-family: inherit;
            color: #0f172a;
            background: #ffffff;
            outline: none;
            transition: all 0.15s;
            box-sizing: border-box;

            &::placeholder {
              color: #94a3b8;
            }

            &:focus {
              border-color: #059669;
              box-shadow: 0 0 0 3px rgba(5, 150, 105, 0.12);
            }

            &:disabled {
              background: #f1f5f9;
              color: #64748b;
              border-color: #e2e8f0;
              cursor: not-allowed;
              opacity: 0.85;
            }

            &.vet-editable-input {
              border-color: #6ee7b7;
              background: #ffffff;
            }
          }

          .vet-editable-badge {
            margin-left: auto;
            font-size: 10.5px;
            font-weight: 700;
            color: #047857;
            background: #ecfdf5;
            border: 1px solid #a7f3d0;
            padding: 1px 7px;
            border-radius: 9999px;
          }

          .input-with-icon {
            position: relative;
            display: flex;
            align-items: center;

            .prefix-icon {
              position: absolute;
              left: 12px;
              font-size: 14px;
              color: #059669;
              pointer-events: none;
            }

            .prefix-icon-img {
              position: absolute;
              left: 11px;
              width: 17px;
              height: 17px;
              object-fit: contain;
              pointer-events: none;
              z-index: 2;
            }

            .styled-input.with-prefix,
            .styled-select.with-prefix {
              padding-left: 36px;
            }

            .suffix-info {
              position: absolute;
              right: 12px;
              font-size: 14px;
              color: #94a3b8;
              cursor: help;
            }
          }

          /* Photo upload zone */
          .photo-upload-row {
            display: flex;
            gap: 16px;
            align-items: center;

            .upload-dropzone {
              flex: 1;
              border: 1.5px dashed #cbd5e1;
              background: #f8fafc;
              border-radius: 14px;
              padding: 14px 20px;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              cursor: pointer;
              transition: all 0.15s;

              &:hover {
                border-color: #059669;
                background: #f0fdf4;
              }

              .upload-cloud-icon {
                width: 28px;
                height: 28px;
                margin-bottom: 4px;
              }

              .upload-primary-text {
                font-size: 12.5px;
                font-weight: 700;
                color: #334155;
              }

              .upload-sub-text {
                font-size: 11px;
                color: #94a3b8;
                font-weight: 500;
              }
            }

            .photo-preview-card {
              display: flex;
              flex-direction: column;
              align-items: center;
              gap: 6px;

              .preview-img-box {
                position: relative;
                width: 72px;
                height: 72px;
                border-radius: 14px;
                overflow: hidden;
                border: 2px solid #bbf7d0;
                box-shadow: 0 4px 10px rgba(5, 150, 105, 0.15);

                .preview-thumb {
                  width: 100%;
                  height: 100%;
                  object-fit: cover;
                }

                .preview-check-badge {
                  position: absolute;
                  top: 4px;
                  right: 4px;
                  width: 18px;
                  height: 18px;
                  border-radius: 50%;
                  background: #059669;
                  color: #ffffff;
                  font-size: 11px;
                  font-weight: 800;
                  display: flex;
                  align-items: center;
                  justify-content: center;
                  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
                }
              }

              .btn-remove-photo {
                background: none;
                border: none;
                color: #64748b;
                font-size: 11.5px;
                font-weight: 600;
                cursor: pointer;
                padding: 2px 6px;
                border-radius: 6px;
                display: flex;
                align-items: center;
                gap: 4px;

                &:hover {
                  color: #ef4444;
                  background: #fee2e2;
                }
              }
            }
          }
        }
      }

      /* Step 2: Medical Details Content */
      .medical-step-content {
        display: flex;
        flex-direction: column;
        flex: 1;

        .medical-section-header {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-bottom: 14px;

          .section-cross-icon {
            width: 38px;
            height: 38px;
            object-fit: contain;
            flex-shrink: 0;
          }

          .section-title-wrap {
            display: flex;
            flex-direction: column;
            gap: 2px;

            .section-title {
              font-size: 17px;
              font-weight: 800;
              color: #064e3b;
              margin: 0;
              line-height: 1.2;
            }

            .section-subtitle {
              font-size: 12px;
              color: #64748b;
              margin: 0;
            }
          }
        }

        /* Upper card: Vaccination Status & Medical Records */
        .medical-upper-card {
          border: 1.5px solid #eef2f6;
          background: #fbfdfc;
          border-radius: 16px;
          padding: 16px 20px;
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 24px;
          align-items: start;

          .field-label-header {
            font-size: 13px;
            font-weight: 700;
            color: #064e3b;
            display: flex;
            align-items: center;
            gap: 6px;
            margin-bottom: 12px;

            .header-icon-inline {
              width: 22px;
              height: 22px;
              flex-shrink: 0;
            }

            .header-icon-img {
              width: 24px;
              height: 24px;
              object-fit: contain;
              flex-shrink: 0;
            }

            .required-asterisk {
              color: #ef4444;
            }
          }

          .vaccination-radio-group {
            display: flex;
            flex-direction: column;
            gap: 10px;

            .custom-radio-option {
              display: flex;
              align-items: center;
              gap: 10px;
              cursor: pointer;
              user-select: none;

              .custom-radio-dot {
                width: 17px;
                height: 17px;
                border-radius: 50%;
                border: 2px solid #cbd5e1;
                background: #ffffff;
                display: flex;
                align-items: center;
                justify-content: center;
                transition: all 0.15s;

                &.checked {
                  border-color: #059669;

                  .inner-dot {
                    width: 8px;
                    height: 8px;
                    border-radius: 50%;
                    background: #059669;
                  }
                }
              }

              .radio-option-text {
                font-size: 13px;
                font-weight: 600;
                color: #1e293b;
              }
            }
          }

          .declared-vaccines-box {
            margin-top: 14px;
            display: flex;
            flex-direction: column;
            gap: 6px;

            .declared-vaccines-label {
              display: flex;
              align-items: center;
              gap: 6px;
              font-size: 12.5px;
              font-weight: 700;
              color: #064e3b;
            }

            .declared-vaccines-input {
              width: 100%;
              height: 42px;
              padding: 0 14px;
              border: 1.5px solid #cbd5e1;
              border-radius: 12px;
              background: #ffffff;
              font-family: inherit;
              font-size: 13px;
              color: #0f172a;
              box-sizing: border-box;
              outline: none;
              transition: border-color 0.2s, box-shadow 0.2s;

              &::placeholder {
                color: #94a3b8;
              }

              &:hover {
                border-color: #94a3b8;
              }

              &:focus {
                border-color: #059669;
                box-shadow: 0 0 0 3px rgba(5, 150, 105, 0.14);
              }
            }
          }

          .medical-records-col {
            .medical-upload-dropzone {
              border: 1.5px dashed #cbd5e1;
              background: #ffffff;
              border-radius: 12px;
              padding: 14px 10px;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              text-align: center;
              cursor: pointer;
              transition: all 0.15s;

              &:hover {
                border-color: #059669;
                background: #f0fdf4;
              }

              &.has-file {
                border-color: #059669;
                background: #f0fdf4;
              }

              .medical-cloud-icon {
                width: 24px;
                height: 24px;
                margin-bottom: 4px;
              }

              .medical-upload-title {
                font-size: 12.5px;
                font-weight: 700;
                color: #0f172a;
                margin-bottom: 2px;
                max-width: 180px;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
              }

              .medical-upload-subtitle {
                font-size: 11px;
                color: #64748b;
              }
            }
          }
        }

        /* 2x2 Grid of medical fields */
        .medical-fields-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 16px 18px;
          margin-top: 16px;

          .form-field-wrap {
            display: flex;
            flex-direction: column;
            gap: 7px;

            .field-label {
              font-size: 13.5px;
              font-weight: 700;
              color: #064e3b;
              display: flex;
              align-items: center;
              gap: 10px;

              .field-icon-img {
                width: 30px;
                height: 30px;
                object-fit: contain;
                flex-shrink: 0;
                filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.08));

                &.heart-icon-img {
                  width: 44px;
                  height: 44px;
                }

                &.pills-icon-img {
                  width: 26px;
                  height: 26px;
                }

                &.notes-icon-img {
                  width: 26px;
                  height: 26px;
                }
              }
            }

            .styled-input {
              width: 100%;
              height: 44px;
              padding: 0 16px;
              border: 1.5px solid #e2e8f0;
              border-radius: 12px;
              font-size: 13.5px;
              font-family: inherit;
              color: #0f172a;
              background: #ffffff;
              outline: none;
              transition: all 0.15s ease-in-out;
              box-sizing: border-box;

              &::placeholder {
                color: #94a3b8;
                font-size: 13px;
              }

              &:focus {
                border-color: #059669;
                box-shadow: 0 0 0 3px rgba(5, 150, 105, 0.12);
              }
            }

            .input-with-icon-right {
              position: relative;
              display: flex;
              align-items: center;
              width: 100%;

              .styled-input.with-suffix {
                padding-right: 42px;
              }

              .suffix-info {
                position: absolute;
                right: 14px;
                display: flex;
                align-items: center;
                justify-content: center;
                color: #94a3b8;
                cursor: pointer;
                transition: color 0.15s;

                &:hover {
                  color: #059669;
                }
              }
            }
          }
        }

        /* Bottom info banner */
        .medical-info-banner {
          margin-top: 18px;
          background: #e6f7ef;
          border-radius: 12px;
          padding: 12px 18px;
          display: flex;
          align-items: center;
          justify-content: space-between;

          .banner-left-info {
            display: flex;
            align-items: center;
            gap: 12px;

            .info-circle-badge {
              width: 20px;
              height: 20px;
              border-radius: 50%;
              background: #059669;
              color: #ffffff;
              display: flex;
              align-items: center;
              justify-content: center;
              font-size: 12px;
              font-weight: 700;
              font-style: normal;
              font-family: inherit;
              flex-shrink: 0;
            }

            .info-text {
              font-size: 13px;
              font-weight: 600;
              color: #064e3b;
            }
          }

          .banner-paw-watermark-small {
            width: 42px;
            height: 42px;
            object-fit: contain;
            opacity: 0.75;
            flex-shrink: 0;
          }
        }
      }

      /* Modal Footer Actions */
      .modal-error-alert {
        margin-top: 14px;
        padding: 11px 14px;
        border-radius: 12px;
        background: #fef2f2;
        border: 1.5px solid #fecaca;
        color: #b91c1c;
        font-size: 13px;
        font-weight: 600;
        display: flex;
        align-items: center;
        gap: 9px;
      }

      .chip-counter-pill {
        margin-left: auto;
        font-size: 11.5px;
        font-weight: 700;
        padding: 2px 8px;
        border-radius: 9999px;
        background: #f1f5f9;
        color: #64748b;

        &.valid {
          background: #dcfce7;
          color: #15803d;
        }
      }

      .styled-input.input-error {
        border-color: #ef4444 !important;
        background: #fef2f2 !important;
      }

      .styled-input.input-valid {
        border-color: #10b981 !important;
      }

      .field-error-msg {
        font-size: 12px;
        font-weight: 600;
        color: #dc2626;
      }

      .field-valid-msg {
        font-size: 12px;
        font-weight: 600;
        color: #059669;
      }

      .field-hint-msg {
        font-size: 12px;
        color: #64748b;
      }

      .add-pet-footer-actions {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-top: 22px;
        padding-top: 16px;
        border-top: 1px solid #f1f5f9;

        .btn-step-prev {
          background: #ffffff;
          border: 1.5px solid #059669;
          border-radius: 9999px;
          padding: 10px 24px;
          font-size: 13.5px;
          font-weight: 700;
          color: #059669;
          cursor: pointer;
          transition: all 0.15s;

          &:hover {
            background: #f0fdf4;
          }
        }

        .btn-step-cancel {
          background: #ffffff;
          border: 1.5px solid #cbd5e1;
          border-radius: 9999px;
          padding: 10px 24px;
          font-size: 13.5px;
          font-weight: 600;
          color: #475569;
          cursor: pointer;
          transition: all 0.15s;

          &:hover {
            background: #f8fafc;
            border-color: #94a3b8;
          }
        }

        .btn-step-next {
          background: #059669;
          border: none;
          border-radius: 9999px;
          padding: 11px 30px;
          font-size: 14px;
          font-weight: 700;
          color: #ffffff;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 6px;
          box-shadow: 0 4px 14px rgba(5, 150, 105, 0.3);
          transition: all 0.15s;

          &:hover {
            background: #047857;
            transform: translateY(-1px);
            box-shadow: 0 6px 18px rgba(5, 150, 105, 0.4);
          }

          &:active {
            transform: translateY(0);
          }
        }
      }
    }

    .card-crud-actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 14px;
      padding-top: 12px;
      border-top: 1px solid #f1f5f9;
    }

    .btn-crud-edit {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      background: #ecfdf5;
      color: #047857;
      border: 1px solid #a7f3d0;
      border-radius: 9999px;
      padding: 5px 12px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.18s ease;
      &:hover {
        background: #d1fae5;
        border-color: #6ee7b7;
        transform: translateY(-1px);
      }
    }

    .btn-crud-delete {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      background: #fef2f2;
      color: #dc2626;
      border: 1px solid #fecaca;
      border-radius: 9999px;
      padding: 5px 12px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.18s ease;
      &:hover {
        background: #fee2e2;
        border-color: #fca5a5;
        transform: translateY(-1px);
      }
    }
  `]
})
export class PetPassViewComponent implements OnInit {
  private readonly petPassService = inject(PetPassService);
  private readonly vetService = inject(VetService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  readonly searchService = inject(SearchService);
  readonly images = DETAIL_IMAGES;

  // Rendez-vous depuis PostgreSQL (vetbooking-service)
  readonly appointments = signal<AppointmentResponse[]>([]);

  // Liste des vétérinaires depuis PostgreSQL (vetbooking-service + auth-service)
  readonly vetsForAuth = signal<Vet[]>([]);
  readonly todayIso = new Date().toISOString().slice(0, 10);
  private lastLoadedOwnerId: number | null = null;

  constructor() {
    effect(() => {
      const pet = this.currentPet();
      const targetOwnerId = pet?.ownerId || this.auth.currentUser()?.id;
      if (targetOwnerId && targetOwnerId !== this.lastLoadedOwnerId) {
        this.lastLoadedOwnerId = targetOwnerId;
        this.vetService.getAppointmentsByOwner(targetOwnerId).subscribe({
          next: (list) => this.appointments.set(list || []),
          error: (err) => console.warn('Impossible de charger les rendez-vous:', err)
        });
      }
    });
  }

  ngOnInit(): void {
    // Recharger l'animal depuis PostgreSQL afin d'afficher les derniers Détails médicaux
    const initialPet = this.petPassService.selectedAnimal();
    if (initialPet?.id && initialPet.id > 0) {
      this.petPassService.refreshAnimalById(initialPet.id).pipe(catchError(() => of(null))).subscribe();
    }

    // Charger tous les vétérinaires réels depuis PostgreSQL pour le formulaire d'autorisation
    this.vetService.getAllAvailableVets().subscribe({
      next: (vets) => this.vetsForAuth.set(vets || []),
      error: (err) => console.warn('Impossible de charger les vétérinaires:', err)
    });

    // Ouverture directe du formulaire d'édition lorsqu'on arrive depuis le menu d'une carte d'accueil
    if (this.petPassService.pendingEdit()) {
      this.petPassService.pendingEdit.set(false);
      this.openEditPetModal();
    }
  }

  readonly isVetUser = computed(() => {
    return (this.auth.userRole() || '').toUpperCase() === 'VETERINAIRE';
  });

  readonly currentVetAuthorization = computed(() => {
    if (!this.isVetUser()) return null;
    const user = this.auth.currentUser();
    const userEmail = (this.auth.userEmail() || '').trim().toLowerCase();
    const matchedVet = this.vetsForAuth().find(v => (v.email || '').trim().toLowerCase() === userEmail);
    const ids = new Set<number>();
    if (user?.id) ids.add(Number(user.id));
    if (matchedVet?.id) ids.add(Number(matchedVet.id));

    return this.authorizations().find(a => {
      const idMatch = ids.has(Number(a.veterinarianId));
      const emailMatch = !!userEmail && !!a.veterinarianEmail && a.veterinarianEmail.trim().toLowerCase() === userEmail;
      return idMatch || emailMatch;
    }) || null;
  });

  readonly canEditDossier = computed(() => {
    if (!this.isVetUser()) return true;
    const auth = this.currentVetAuthorization();
    if (!auth || !auth.active || auth.expired || auth.isRevoked) return false;
    const scope = (auth.accessScope || auth.scope || 'FULL_ACCESS').toUpperCase();
    return scope === 'FULL_ACCESS';
  });

  /**
   * P04 : les actes médicaux (consultations) sont réservés à la responsabilité du vétérinaire.
   * Seul un vétérinaire disposant d'une autorisation FULL_ACCESS active peut les créer/modifier/supprimer ;
   * le propriétaire reste en lecture seule.
   */
  readonly canEditMedicalRecords = computed(() => {
    if (!this.isVetUser()) return false;
    const auth = this.currentVetAuthorization();
    if (!auth || !auth.active || auth.expired || auth.isRevoked) return false;
    const scope = (auth.accessScope || auth.scope || 'FULL_ACCESS').toUpperCase();
    return scope === 'FULL_ACCESS';
  });

  formatScopeLabel(scope?: string): string {
    switch ((scope || 'FULL_ACCESS').toUpperCase()) {
      case 'READ_ONLY': return 'Lecture Seule';
      case 'EMERGENCY_ONLY': return 'Urgence Uniquement';
      default: return 'Accès Complet';
    }
  }

  back = output<void>();

  // Current active tab (default to medical_record as in mockup)
  activeTab: 'medical_record' | 'vaccinations' | 'visits' | 'medications' | 'documents' | 'more' | 'authorizations' | 'eligibility' | 'records' | 'overview' = 'medical_record';
  showMoreMenu = false;

  // Modals visibility state
  showVaccineModal = false;
  showConsultationModal = false;
  showAuthModal = false;
  showAddMedicationModal = false;
  showDeletePetModal = false;
  editingVaccineId: number | null = null;
  editingConsultationId: number | null = null;
  editingMedicationId: number | null = null;

  newMedicationForm = {
    name: '',
    dosage: '',
    startDate: new Date().toISOString().slice(0, 10),
    nextDoseDate: '',
    status: 'En cours',
    veterinarianName: ''
  };

  // Form Models
  newVaccine = {
    name: '',
    batch: '',
    injectionDate: '',
    nextDueDate: ''
  };

  newConsultation = {
    diagnosis: '',
    treatment: '',
    notes: ''
  };

  newAuth: {
    veterinarianId: number;
    accessScope: AccessScope;
    expiresAt: string;
  } = {
      veterinarianId: 0,
      accessScope: 'FULL_ACCESS',
      expiresAt: ''
    };

  readonly currentPet = computed<Animal>(() => {
    const selected = this.petPassService.selectedAnimal();
    if (selected) return selected;
    const list = this.petPassService.animals();
    if (list.length > 0) return list[0];
    return {
      id: 0,
      name: 'Animal',
      species: 'CHAT',
      breed: '',
      birthDate: '',
      microchipNumber: '',
      microchipStatus: 'UNDETERMINED',
      ownerId: 0,
      weightKg: 0,
      gender: 'M',
      isEligibleForAdoption: false
    };
  });

  readonly currentPetAvatar = computed(() => {
    const pet = this.currentPet();
    if (pet.photoUrl && pet.photoUrl.trim().length > 0) {
      const clean = pet.photoUrl.split('#')[0].trim();
      if (clean.length > 0) return clean;
    }
    if (pet.species === 'CHAT') {
      return 'assets/images/luna-pet-avatar.png';
    }
    return this.images.buddyAvatar;
  });

  onAvatarError(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (img) {
      img.src = (this.currentPet().species === 'CHAT')
        ? 'assets/images/luna-pet-avatar.png'
        : this.images.buddyAvatar;
    }
  }

  readonly heroSubtitle = computed(() => {
    const pet = this.currentPet();
    const species = this.displaySpecies(pet.species);
    const age = this.petAgeText();
    const gender = pet.gender === 'F' ? 'Femelle' : 'Mâle';
    return `${species}${pet.breed ? ' • ' + pet.breed : ''} • ${age} • ${gender}`;
  });

  readonly petAgeText = computed(() => {
    const pet = this.currentPet();
    if (!pet.birthDate) return '1 an';
    const birth = new Date(pet.birthDate);
    const diffYears = Math.max(1, new Date().getFullYear() - birth.getFullYear());
    return `${diffYears} ${diffYears > 1 ? 'ans' : 'an'}`;
  });

  readonly vaccinations = computed(() => {
    return this.petPassService.currentHistory()?.vaccinations || [];
  });

  readonly consultations = computed(() => {
    return this.petPassService.currentHistory()?.consultations || [];
  });

  readonly medications = computed(() => {
    return this.petPassService.currentMedications();
  });

  displaySpecies(species: string): string {
    if (!species) return 'Chat';
    const s = species.toUpperCase();
    if (s === 'CHIEN') return 'Chien';
    if (s === 'CHAT') return 'Chat';
    if (s === 'NAC') return 'NAC';
    if (s === 'RONGEUR') return 'Rongeur';
    return species;
  }

  microchipStatusLabel(status: string | null | undefined): string {
    const labels: Record<string, string> = {
      VERIFIED: 'Vérifiée',
      PENDING: 'En attente',
      NOT_FOUND: 'Non vérifiée',
      INCONSISTENT: 'À vérifier',
      UNDETERMINED: 'Vérification en attente'
    };
    return labels[(status || '').toUpperCase()] || status || '';
  }

  medicationStatusLabel(status: string | null | undefined): string {
    const labels: Record<string, string> = {
      ACTIVE: 'En cours',
      IN_PROGRESS: 'En cours',
      COMPLETED: 'Terminé',
      DISCONTINUED: 'Arrêté',
      CANCELLED: 'Arrêté',
      PREVENTIVE: 'Préventif',
      PREVENTIF: 'Préventif'
    };
    return labels[(status || '').toUpperCase()] || status || '—';
  }

  readonly nextVisitRecord = computed<{ date: Date | null; title: string; time: string; doctor: string }>(() => {
    // RDV CONFIRMED ou PENDING pour cet animal depuis PostgreSQL (vetbooking-service)
    const pet = this.currentPet();
    const appts = this.appointments();
    const upcomingAppt = appts.find(a =>
      (!a.petId || a.petId === pet.id) &&
      (a.status === 'CONFIRMED' || a.status === 'PENDING')
    );
    if (upcomingAppt) {
      const d = new Date(upcomingAppt.slotStartTime);
      const rawName = upcomingAppt.vetFullName?.trim() || '';
      const doctor = rawName ? (/^dr\.?\s/i.test(rawName) ? rawName : `Dr. ${rawName}`) : '—';
      const typeLabels: Record<string, string> = {
        GENERAL: 'Contrôle général',
        SURGERY: 'Chirurgie',
        DERMATOLOGY: 'Dermatologie',
        CARDIOLOGY: 'Cardiologie',
        ORTHOPEDICS: 'Orthopédie',
        OPHTHALMOLOGY: 'Ophtalmologie',
        DENTISTRY: 'Dentisterie',
        EMERGENCY: 'Urgence'
      };
      const title = typeLabels[upcomingAppt.consultationType] || '—';
      const hh = d.getHours().toString().padStart(2, '0');
      const mm = d.getMinutes().toString().padStart(2, '0');
      return { date: d, title, time: `${hh}:${mm}`, doctor };
    }

    return { date: null, title: 'Aucun rendez-vous à venir', time: '—', doctor: '—' };
  });

  readonly nextVisitMonth = computed(() => {
    const d = this.nextVisitRecord().date;
    return d ? d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase() : '—';
  });

  readonly nextVisitDay = computed(() => {
    const d = this.nextVisitRecord().date;
    return d ? d.getDate().toString() : '—';
  });

  readonly nextVisitTitle = computed(() => {
    return this.nextVisitRecord().title;
  });

  readonly nextVisitTime = computed(() => {
    return this.nextVisitRecord().time;
  });

  readonly nextVisitDoctor = computed(() => {
    return this.nextVisitRecord().doctor;
  });

  readonly vaccinationState = computed<'UP_TO_DATE' | 'PARTIALLY' | 'NOT_VACCINATED' | 'UNKNOWN'>(() => {
    const pet = this.currentPet();
    const vac = (pet.vaccinationStatus || '').toUpperCase();
    if (vac === 'UP_TO_DATE' || vac === 'PARTIALLY' || vac === 'NOT_VACCINATED') {
      return vac as any;
    }
    if (this.vaccinations().length > 0) {
      return 'UP_TO_DATE';
    }
    return 'UNKNOWN';
  });

  readonly vaccinationBadgeLabel = computed(() => {
    switch (this.vaccinationState()) {
      case 'UP_TO_DATE': return 'Vaccins à jour';
      case 'PARTIALLY': return 'Vaccins partiels';
      case 'NOT_VACCINATED': return 'Non vacciné';
      default: return 'Statut vaccinal non renseigné';
    }
  });

  readonly isHealthyStatus = computed(() => {
    const pet = this.currentPet();
    if (pet.healthConditions && pet.healthConditions.trim() !== '') return false;
    if ((pet.currentMedications && pet.currentMedications.trim() !== '') || this.medications().length > 0) return false;
    if (pet.allergies && pet.allergies.trim() !== '') return false;
    const vacState = this.vaccinationState();
    return vacState === 'UP_TO_DATE' || this.consultations().length > 0;
  });

  readonly overallHealthStatus = computed(() => {
    const pet = this.currentPet();
    if (pet.healthConditions && pet.healthConditions.trim() !== '') {
      return 'Suivi médical';
    }
    if ((pet.currentMedications && pet.currentMedications.trim() !== '') || this.medications().length > 0) {
      return 'Sous traitement';
    }
    if (pet.allergies && pet.allergies.trim() !== '') {
      return 'Vigilance allergies';
    }
    const vacState = this.vaccinationState();
    if (vacState === 'NOT_VACCINATED') return 'Vaccins à prévoir';
    if (vacState === 'PARTIALLY') return 'Vaccins partiels';
    if (vacState === 'UP_TO_DATE' || this.consultations().length > 0) return 'Bonne santé';
    return pet.healthStatus || 'À compléter';
  });

  readonly healthStatusNote = computed(() => {
    const pet = this.currentPet();
    if (pet.healthConditions && pet.healthConditions.trim() !== '') {
      return `Condition : ${pet.healthConditions}`;
    }
    if (pet.currentMedications && pet.currentMedications.trim() !== '') {
      return `Médicaments : ${pet.currentMedications}`;
    }
    if (this.medications().length > 0) {
      return `Traitement actif : ${this.medications()[0].name}`;
    }
    if (pet.allergies && pet.allergies.trim() !== '') {
      return `Allergies : ${pet.allergies}`;
    }
    const vacState = this.vaccinationState();
    if (vacState === 'NOT_VACCINATED') return 'Aucune vaccination déclarée';
    if (vacState === 'PARTIALLY') return 'Rappel vaccinal à compléter';
    if (vacState === 'UP_TO_DATE') return 'Vaccins à jour, aucun problème signalé';
    if (this.consultations().length > 0) return `Dernier diagnostic : ${this.consultations()[0].diagnosis}`;
    return 'Complétez le dossier médical si besoin';
  });

  readonly healthScoreOffset = computed(() => {
    const pet = this.currentPet();
    if (pet.healthConditions && pet.healthConditions.trim() !== '') return 145;
    if ((pet.currentMedications && pet.currentMedications.trim() !== '') || this.medications().length > 0) return 115;
    if (pet.allergies && pet.allergies.trim() !== '') return 85;
    const vacState = this.vaccinationState();
    if (vacState === 'NOT_VACCINATED') return 145;
    if (vacState === 'PARTIALLY') return 85;
    if (vacState === 'UP_TO_DATE') return 25;
    return 115;
  });

  readonly petHeroSummary = computed(() => {
    const pet = this.currentPet();
    const customNote = (pet.additionalNotes || pet.description || '').trim();
    if (customNote) {
      return customNote;
    }
    const parts: string[] = [];
    if (pet.healthConditions) parts.push(`Condition : ${pet.healthConditions}`);
    if (pet.allergies) parts.push(`Allergies : ${pet.allergies}`);
    if (pet.currentMedications) parts.push(`Traitement : ${pet.currentMedications}`);
    if (parts.length > 0) {
      return parts.join(' • ');
    }
    return 'Aucune note médicale supplémentaire renseignée dans le dossier.';
  });

  readonly healthChecklist = computed<Array<{ label: string; ok: boolean }>>(() => {
    const pet = this.currentPet();
    const vacState = this.vaccinationState();
    const vacLabel = vacState === 'UP_TO_DATE'
      ? `Vaccins à jour${this.vaccinations().length ? ` (${this.vaccinations().length})` : ''}`
      : vacState === 'PARTIALLY'
        ? 'Vaccination partielle'
        : vacState === 'NOT_VACCINATED'
          ? 'Non vacciné'
          : 'Statut vaccinal non renseigné';

    const issueParts: string[] = [];
    if (pet.healthConditions) issueParts.push(pet.healthConditions);
    if (pet.allergies) issueParts.push(`Allergies : ${pet.allergies}`);
    const issuesOk = issueParts.length === 0;
    const issuesLabel = issuesOk ? 'Aucun problème ni allergie signalé' : issueParts.join(' • ');

    const hasMeds = Boolean((pet.currentMedications && pet.currentMedications.trim()) || this.medications().length > 0);
    const medsLabel = hasMeds
      ? `Traitement : ${pet.currentMedications || this.medications().map(m => m.name).join(', ')}`
      : 'Aucun traitement en cours';

    const consultCount = this.consultations().length;
    const consultLabel = consultCount > 0
      ? `${consultCount} consultation(s) enregistrée(s)`
      : 'Aucune consultation enregistrée';

    return [
      { label: vacLabel, ok: vacState === 'UP_TO_DATE' },
      { label: issuesLabel, ok: issuesOk },
      { label: medsLabel, ok: !hasMeds },
      { label: consultLabel, ok: consultCount > 0 }
    ];
  });

  readonly displayVaccines = computed(() => {
    const q = this.searchService.query().trim().toLowerCase();
    const list = this.vaccinations();
    if (list && list.length > 0) {
      const filtered = q ? list.filter(v => v.vaccineName?.toLowerCase().includes(q)) : list;
      return filtered.slice(0, 3).map(v => {
        const d = v.injectionDate || v.administeredDate;
        let formattedDate = '—';
        if (d) {
          const parts = String(d).split('-');
          if (parts.length === 3) {
            const yr = parts[0];
            const mo = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][parseInt(parts[1], 10) - 1];
            const da = parseInt(parts[2], 10);
            formattedDate = `${mo} ${da}, ${yr}`;
          } else {
            formattedDate = new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
          }
        }
        const next = v.nextDueDate || v.nextBoosterDate;
        const validYear = next ? new Date(next).getFullYear() : null;
        return {
          name: v.vaccineName,
          date: formattedDate,
          validUntil: validYear ? `Valid until ${validYear}` : '—'
        };
      });
    }
    return [];
  });

  readonly combinedVisits = computed<Array<{
    id: number;
    consultationDate: string;
    diagnosis: string;
    treatment: string;
    notes: string;
    veterinarianName: string;
    visitStatusLabel?: string;
  }>>(() => {
    const pet = this.currentPet();
    const consults = (this.consultations() || []).map(c => ({
      id: c.id,
      consultationDate: String(c.consultationDate || ''),
      diagnosis: c.diagnosis || 'Consultation',
      treatment: c.treatment || '—',
      notes: c.notes || '',
      veterinarianName: c.veterinarianName || 'Vétérinaire',
      visitStatusLabel: 'Compte-rendu médical'
    }));

    const appts = (this.appointments() || []).filter(a => {
      const samePet = !a.petId || a.petId === pet.id;
      const st = (a.status || '').toUpperCase();
      return samePet && (st === 'CONFIRMED' || st === 'COMPLETED');
    });

    const typeLabels: Record<string, string> = {
      GENERAL: 'Contrôle général',
      SURGERY: 'Chirurgie',
      DERMATOLOGY: 'Dermatologie',
      CARDIOLOGY: 'Cardiologie',
      ORTHOPEDICS: 'Orthopédie',
      OPHTHALMOLOGY: 'Ophtalmologie',
      DENTISTRY: 'Dentisterie',
      EMERGENCY: 'Urgence'
    };

    const visitsFromAppts = appts
      .filter(a => !consults.some(c => (c.notes || '').includes(`Rendez-vous #${a.id}`)))
      .map(a => {
        const rawVet = (a.vetFullName || '').trim();
        const vetName = rawVet ? (/^dr\.?\s/i.test(rawVet) ? rawVet : `Dr. ${rawVet}`) : 'Vétérinaire';
        const st = (a.status || '').toUpperCase();
        return {
          id: -a.id,
          consultationDate: String(a.slotStartTime || ''),
          diagnosis: `Visite — ${typeLabels[a.consultationType] || a.consultationType || 'Consultation'}`,
          treatment: a.vetClinicName ? `Clinique : ${a.vetClinicName}` : 'Rendez-vous vétérinaire',
          notes: a.notes || (st === 'COMPLETED' ? 'Visite vétérinaire terminée' : 'Date de visite confirmée par le vétérinaire'),
          veterinarianName: vetName,
          visitStatusLabel: st === 'COMPLETED' ? 'Visite effectuée' : 'Visite confirmée'
        };
      });

    return [...consults, ...visitsFromAppts].sort((a, b) => {
      const ta = a.consultationDate ? new Date(a.consultationDate).getTime() : 0;
      const tb = b.consultationDate ? new Date(b.consultationDate).getTime() : 0;
      return tb - ta;
    });
  });

  readonly displayMedicalHistory = computed(() => {
    const q = this.searchService.query().trim().toLowerCase();
    const list = this.combinedVisits();
    if (list && list.length > 0) {
      let pastList = list.filter(c => !c.diagnosis || !c.diagnosis.toLowerCase().includes('annual checkup'));
      if (q) {
        pastList = pastList.filter(c =>
          c.diagnosis?.toLowerCase().includes(q) ||
          c.notes?.toLowerCase().includes(q) ||
          c.treatment?.toLowerCase().includes(q)
        );
      }
      const toShow = pastList.length > 0 ? pastList : (q ? [] : list);
      return toShow.slice(0, 2).map(c => {
        const hasDate = !!c.consultationDate && !isNaN(new Date(c.consultationDate).getTime());
        const d = hasDate ? new Date(c.consultationDate) : null;
        const month = d ? d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase() : '—';
        const day = d ? d.getDate() : '—';
        let title = c.diagnosis || '—';
        let subtitle = c.notes || c.treatment || '—';
        if (title.includes(':')) {
          const parts = title.split(':');
          title = parts[0].trim();
          subtitle = parts.slice(1).join(':').trim();
        }
        return {
          month,
          day,
          title,
          subtitle
        };
      });
    }
    return [];
  });

  readonly authorizations = computed(() => {
    return this.petPassService.currentAuthorizations();
  });

  readonly eligibility = computed(() => {
    return this.petPassService.currentEligibility();
  });

  readonly isEligible = computed(() => {
    const el = this.eligibility();
    return el ? (el.status === 'ELIGIBLE' || Boolean(el.eligible)) : false;
  });

  readonly eligibilityReasons = computed(() => {
    const el = this.eligibility();
    if (el && el.reasons && el.reasons.length > 0) {
      return el.reasons;
    }
    return ['Données d\'éligibilité indisponibles'];
  });

  setTab(tab: any): void {
    this.activeTab = tab;
    this.showMoreMenu = false;
    const petId = this.currentPet().id;
    if (tab === 'authorizations') {
      this.petPassService.loadAuthorizations(petId);
    } else if (tab === 'eligibility') {
      this.petPassService.loadEligibility(petId);
    }
  }

  showPetActionsMenu = false;

  togglePetActionsMenu(event?: MouseEvent): void {
    if (event) {
      event.stopPropagation();
    }
    this.showPetActionsMenu = !this.showPetActionsMenu;
  }

  toggleMoreMenu(event?: MouseEvent): void {
    if (event) {
      event.stopPropagation();
    }
    this.showMoreMenu = !this.showMoreMenu;
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (this.showMoreMenu && target && !target.closest('.more-tab-container')) {
      this.showMoreMenu = false;
    }
    if (this.showPetActionsMenu && target && !target.closest('.pet-actions-container')) {
      this.showPetActionsMenu = false;
    }
  }

  goBack(): void {
    this.back.emit();
  }

  notifyCalendar(): void {
    const v = this.nextVisitRecord();
    if (!v.date) {
      this.toast.show('Aucun rendez-vous à synchroniser', 'info');
      return;
    }
    this.toast.show('Rendez-vous synchronisé.', 'success');
  }

  showEditPetModal = false;
  editModalStep = 1;
  editFormErrorMessage = '';
  editMicrochipTouched = false;
  editPetPhotoPreview = '';
  isSavingPet = false;

  editPetForm: {
    name: string;
    species: string;
    breed: string;
    birthDate: string;
    ageStr: string;
    microchipNumber: string;
    gender: string;
    weightKg: number | null;
    photoUrl: string;
    vaccinationStatus: string;
    declaredVaccines: string;
    medicalRecordsFileName: string;
    isSterilized: boolean;
    healthConditions: string;
    allergies: string;
    currentMedications: string;
    additionalNotes: string;
  } = {
    name: '',
    species: 'CHAT',
    breed: '',
    birthDate: '',
    ageStr: '',
    microchipNumber: '',
    gender: 'F',
    weightKg: null,
    photoUrl: '',
    vaccinationStatus: 'UP_TO_DATE',
    declaredVaccines: '',
    medicalRecordsFileName: '',
    isSterilized: false,
    healthConditions: '',
    allergies: '',
    currentMedications: '',
    additionalNotes: ''
  };

  getGenderIcon(gender: string | undefined | null): string {
    return gender === 'F' ? 'assets/images/gender-female.png' : 'assets/images/gender-male.png';
  }

  get editMicrochipError(): string {
    const chip = (this.editPetForm.microchipNumber || '').trim();
    if (!chip) {
      return 'Veuillez saisir le numéro de puce (15 chiffres).';
    }
    if (/\D/.test(chip)) {
      return 'Le numéro de puce doit contenir uniquement des chiffres.';
    }
    if (chip.length !== 15) {
      return 'Le numéro de puce doit contenir exactement 15 chiffres.';
    }
    return '';
  }

  isEditMicrochipValid(): boolean {
    return !this.editMicrochipError;
  }

  onEditMicrochipInput(): void {
    this.editMicrochipTouched = true;
    this.editFormErrorMessage = '';
  }

  openEditMedicalDetailsModal(): void {
    this.openEditPetModal(2);
  }

  formatVaccinationStatusLabel(status?: string): string {
    switch ((status || '').toUpperCase()) {
      case 'UP_TO_DATE': return 'À jour';
      case 'PARTIALLY': return 'Partiellement vacciné';
      case 'NOT_VACCINATED': return 'Non vacciné';
      default: return status || 'Non renseigné';
    }
  }

  openEditPetModal(startStep: number = 1): void {
    const pet = this.currentPet();
    const fillFromPet = (source: Animal) => {
      this.editPetForm = {
        name: source.name || '',
        species: source.species || 'CHAT',
        breed: source.breed || '',
        birthDate: source.birthDate || '',
        ageStr: this.computeAgeLabel(source.birthDate),
        microchipNumber: source.microchipNumber || '',
        gender: source.gender || 'F',
        weightKg: source.weightKg ?? null,
        photoUrl: source.photoUrl || '',
        vaccinationStatus: source.vaccinationStatus || 'UP_TO_DATE',
        declaredVaccines: source.declaredVaccines || '',
        medicalRecordsFileName: '',
        isSterilized: Boolean(source.isSterilized),
        healthConditions: source.healthConditions || '',
        allergies: source.allergies || '',
        currentMedications: source.currentMedications || '',
        additionalNotes: source.additionalNotes || source.description || ''
      };
      this.editModalStep = startStep;
      this.editFormErrorMessage = '';
      this.editMicrochipTouched = false;
      this.isSavingPet = false;
      this.editPetPhotoPreview = (source.photoUrl || '').split('#')[0].trim();
      this.showEditPetModal = true;
    };

    if (pet.id > 0) {
      this.petPassService.refreshAnimalById(pet.id).subscribe({
        next: (fresh) => fillFromPet(fresh),
        error: () => fillFromPet(pet)
      });
    } else {
      fillFromPet(pet);
    }
  }

  private computeAgeLabel(birthDate?: string): string {
    if (!birthDate) return '';
    const birth = new Date(birthDate);
    if (isNaN(birth.getTime())) return '';
    const age = Math.max(0, new Date().getFullYear() - birth.getFullYear());
    return age <= 1 ? `${age} an` : `${age} ans`;
  }

  onEditBirthDateChange(): void {
    this.editPetForm.ageStr = this.computeAgeLabel(this.editPetForm.birthDate);
  }

  onEditAgeChange(): void {
    const computed = this.parseAgeToBirthDate(this.editPetForm.ageStr, this.editPetForm.birthDate);
    if (computed) {
      this.editPetForm.birthDate = computed;
    }
  }

  private parseAgeToBirthDate(ageStr: string, fallbackBirthDate?: string): string {
    const raw = (ageStr || '').trim().toLowerCase();
    const match = raw.match(/(\d+(?:[.,]\d+)?)/);
    if (!match) return fallbackBirthDate || '';
    const num = Number(match[1].replace(',', '.'));
    if (!Number.isFinite(num) || num < 0) return fallbackBirthDate || '';

    const now = new Date();
    if (raw.includes('mois')) {
      const months = Math.round(num);
      const d = new Date(now.getFullYear(), now.getMonth() - months, Math.min(now.getDate(), 28));
      return d.toISOString().slice(0, 10);
    }

    const years = Math.floor(num);
    const extraMonths = Math.round((num - years) * 12);
    let monthDay = '01-01';
    if (fallbackBirthDate && /^\d{4}-\d{2}-\d{2}$/.test(fallbackBirthDate)) {
      monthDay = fallbackBirthDate.slice(5, 10);
    }
    const targetYear = Math.max(1990, now.getFullYear() - years);
    if (extraMonths > 0) {
      const d = new Date(targetYear, now.getMonth() - extraMonths, Math.min(now.getDate(), 28));
      return d.toISOString().slice(0, 10);
    }
    const candidate = `${targetYear}-${monthDay}`;
    return new Date(candidate) > now ? `${targetYear - 1}-${monthDay}` : candidate;
  }

  goToEditStep(step: number): void {
    if (step > 1 && !this.validateEditStep1()) {
      return;
    }
    if (step >= 3) {
      this.savePetDetails();
      return;
    }
    this.editFormErrorMessage = '';
    this.editModalStep = step;
  }

  nextEditStepFrom1(): void {
    if (!this.validateEditStep1()) {
      return;
    }
    this.editFormErrorMessage = '';
    this.editModalStep = 2;
  }

  private validateEditStep1(): boolean {
    if (this.isVetUser()) {
      if (this.editPetForm.weightKg != null && Number(this.editPetForm.weightKg) <= 0) {
        this.editFormErrorMessage = 'Le poids de l\'animal doit être supérieur à 0 kg.';
        return false;
      }
      this.editFormErrorMessage = '';
      return true;
    }
    this.editMicrochipTouched = true;
    const fail = (msg: string): false => {
      this.editFormErrorMessage = msg;
      return false;
    };

    if (!this.editPetForm.name.trim()) {
      return fail('Veuillez saisir le nom de votre animal.');
    }
    if (!this.editPetForm.species) {
      return fail('Veuillez sélectionner l\'espèce de votre animal.');
    }
    if (this.editPetForm.weightKg != null && this.editPetForm.weightKg <= 0) {
      return fail('Le poids de l\'animal doit être supérieur à 0 kg.');
    }
    if (this.editPetForm.birthDate && new Date(this.editPetForm.birthDate) > new Date()) {
      return fail('La date de naissance ne peut pas être dans le futur.');
    }
    if (this.editMicrochipError) {
      this.editFormErrorMessage = '';
      return false;
    }
    this.editFormErrorMessage = '';
    return true;
  }

  onEditMedicalRecordSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      this.editPetForm.medicalRecordsFileName = input.files[0].name;
      this.toast.show('Document médical ajouté.', 'success');
    }
  }

  removeEditPhoto(): void {
    this.editPetForm.photoUrl = '';
    this.editPetPhotoPreview = '';
  }

  onEditPetPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;
    const file = input.files[0];

    const reader = new FileReader();
    reader.onload = (e) => {
      const rawUrl = e.target?.result as string;
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 320;
        let width = img.width;
        let height = img.height;
        if (width > height) {
          if (width > maxDim) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          }
        } else {
          if (height > maxDim) {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL('image/jpeg', 0.85);
          this.editPetForm.photoUrl = compressed;
          this.editPetPhotoPreview = compressed;
        } else {
          this.editPetForm.photoUrl = rawUrl;
          this.editPetPhotoPreview = rawUrl;
        }
      };
      img.onerror = () => {
        this.editPetForm.photoUrl = rawUrl;
        this.editPetPhotoPreview = rawUrl;
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  }

  openDeletePetModal(): void {
    this.showDeletePetModal = true;
  }

  confirmDeletePet(): void {
    const pet = this.currentPet();
    if (!pet.id) return;
    this.petPassService.deleteAnimal(pet.id).subscribe({
      next: () => {
        this.showDeletePetModal = false;
        this.toast.show(`${pet.name} a été supprimé du carnet.`, 'success');
        this.back.emit();
      },
      error: (err: any) => {
        this.toast.show('Suppression impossible. Réessayez.', 'error');
      }
    });
  }

  savePetDetails(): void {
    if (this.isSavingPet) return;
    const isVet = this.isVetUser();
    if (!this.validateEditStep1()) {
      this.editModalStep = 1;
      return;
    }
    const pet = this.currentPet();
    const chip = isVet ? (pet.microchipNumber || '') : this.editPetForm.microchipNumber.trim();
    this.isSavingPet = true;
    const photoUrl = isVet ? pet.photoUrl : (this.editPetForm.photoUrl || pet.photoUrl);
    const resolvedBirthDate = isVet
      ? this.parseAgeToBirthDate(this.editPetForm.ageStr, pet.birthDate)
      : this.editPetForm.birthDate;
    const resolvedWeight = this.editPetForm.weightKg != null && String(this.editPetForm.weightKg) !== ''
      ? Number(this.editPetForm.weightKg)
      : (isVet ? (pet.weightKg ?? null) : null);

    this.petPassService.updateAnimalDetails(pet.id, {
      ownerId: pet.ownerId,
      name: isVet ? pet.name : this.editPetForm.name.trim(),
      species: isVet ? pet.species : (this.editPetForm.species as Species),
      breed: isVet ? (pet.breed || '') : this.editPetForm.breed.trim(),
      birthDate: resolvedBirthDate,
      microchipNumber: chip,
      gender: isVet ? pet.gender : (this.editPetForm.gender as 'M' | 'F'),
      weightKg: resolvedWeight,
      photoUrl,
      vaccinationStatus: this.editPetForm.vaccinationStatus,
      declaredVaccines: this.editPetForm.declaredVaccines.trim(),
      isSterilized: this.editPetForm.isSterilized,
      healthConditions: this.editPetForm.healthConditions.trim(),
      allergies: this.editPetForm.allergies.trim(),
      currentMedications: this.editPetForm.currentMedications.trim(),
      additionalNotes: this.editPetForm.additionalNotes.trim(),
      description: this.editPetForm.additionalNotes.trim()
    }).subscribe({
      next: () => {
        this.isSavingPet = false;
        this.showEditPetModal = false;
        this.toast.show(
          isVet ? 'Détails médicaux enregistrés.' : 'Informations mises à jour.',
          'success'
        );
      },
      error: (err: any) => {
        this.isSavingPet = false;
        const msg = 'Mise à jour impossible. Réessayez.';
        this.editFormErrorMessage = msg;
        this.toast.show(msg, 'error');
      }
    });
  }

  // --- Modal actions ---
  openAddVaccineModal(): void {
    this.editingVaccineId = null;
    this.newVaccine = { name: '', batch: '', injectionDate: '', nextDueDate: '' };
    this.showVaccineModal = true;
  }

  openEditVaccineModal(vac: any): void {
    this.editingVaccineId = vac.id;
    this.newVaccine = {
      name: vac.vaccineName || '',
      batch: vac.batchNumber || '',
      injectionDate: (vac.injectionDate || vac.administeredDate || '').slice(0, 10),
      nextDueDate: (vac.nextDueDate || vac.nextBoosterDate || '').slice(0, 10)
    };
    this.showVaccineModal = true;
  }

  deleteVaccine(vacId: number): void {
    const petId = this.currentPet().id;
    this.petPassService.deleteVaccination(petId, vacId).subscribe({
      next: () => this.toast.show('Vaccin supprimé.', 'info'),
      error: () => this.toast.show('Suppression du vaccin impossible.', 'error')
    });
  }

  submitVaccination(): void {
    if (!this.newVaccine.name.trim()) {
      this.toast.show('Le nom du vaccin est obligatoire', 'error');
      return;
    }
    if (!this.newVaccine.injectionDate) {
      this.toast.show('La date d\'injection est obligatoire', 'error');
      return;
    }
    if (!this.newVaccine.nextDueDate) {
      this.toast.show('La date du prochain rappel est obligatoire', 'error');
      return;
    }

    const petId = this.currentPet().id;
    const payload = {
      vaccineName: this.newVaccine.name,
      batchNumber: this.newVaccine.batch,
      injectionDate: this.newVaccine.injectionDate,
      nextDueDate: this.newVaccine.nextDueDate
    };
    const req$ = this.editingVaccineId
      ? this.petPassService.updateVaccination(petId, this.editingVaccineId, payload)
      : this.petPassService.addVaccination(petId, payload);

    req$.subscribe({
      next: () => {
        this.toast.show(this.editingVaccineId ? 'Vaccination mise à jour.' : 'Vaccination enregistrée.', 'success');
        this.editingVaccineId = null;
        this.showVaccineModal = false;
      },
      error: (err: any) => {
        this.toast.show('Enregistrement du vaccin impossible.', 'error');
      }
    });
  }

  openAddConsultationModal(): void {
    this.editingConsultationId = null;
    this.newConsultation.diagnosis = '';
    this.newConsultation.treatment = '';
    this.newConsultation.notes = '';
    this.showConsultationModal = true;
  }

  openEditConsultationModal(rec: any): void {
    this.editingConsultationId = rec.id;
    this.newConsultation = {
      diagnosis: rec.diagnosis || '',
      treatment: rec.treatment === '—' ? '' : (rec.treatment || ''),
      notes: rec.notes || ''
    };
    this.showConsultationModal = true;
  }

  deleteConsultationRecord(recordId: number): void {
    const petId = this.currentPet().id;
    this.petPassService.deleteConsultation(petId, recordId).subscribe({
      next: () => this.toast.show('Consultation supprimée.', 'info'),
      error: () => this.toast.show('Suppression de la consultation impossible.', 'error')
    });
  }

  submitConsultation(): void {
    if (!this.newConsultation.diagnosis.trim()) {
      this.toast.show('Le diagnostic médical est obligatoire', 'error');
      return;
    }

    const petId = this.currentPet().id;
    const payload = {
      diagnosis: this.newConsultation.diagnosis,
      treatment: this.newConsultation.treatment,
      notes: this.newConsultation.notes,
      consultationDate: new Date().toISOString()
    };
    const req$ = this.editingConsultationId
      ? this.petPassService.updateConsultation(petId, this.editingConsultationId, payload)
      : this.petPassService.addConsultation(petId, payload);

    req$.subscribe({
      next: () => {
        this.toast.show(
          this.editingConsultationId ? 'Consultation mise à jour !' : 'Consultation enregistrée et archivée au dossier !',
          'success'
        );
        this.editingConsultationId = null;
        this.showConsultationModal = false;
      },
      error: (err: any) => {
        this.toast.show('Enregistrement de la consultation impossible.', 'error');
      }
    });
  }

  openAddMedicationModal(): void {
    this.editingMedicationId = null;
    const current = this.auth.currentUser();
    const isVet = this.isVetUser();
    const firstVet = this.vetsForAuth()[0];
    const vetName = isVet && current
      ? `Dr. ${current.prenom} ${current.nom}`.trim()
      : (firstVet ? `Dr. ${firstVet.firstName} ${firstVet.lastName}` : '');
    this.newMedicationForm = {
      name: '',
      dosage: '',
      startDate: new Date().toISOString().slice(0, 10),
      nextDoseDate: '',
      status: 'En cours',
      veterinarianName: vetName
    };
    this.showAddMedicationModal = true;
  }

  openEditMedicationModal(med: any): void {
    this.editingMedicationId = med.id;
    this.newMedicationForm = {
      name: med.name || med.medicationName || '',
      dosage: med.dosage || '',
      startDate: (med.startDate || '').slice(0, 10),
      nextDoseDate: med.nextDoseDate ? String(med.nextDoseDate).slice(0, 10) : '',
      status: med.status || 'En cours',
      veterinarianName: med.veterinarianName || ''
    };
    this.showAddMedicationModal = true;
  }

  deleteMedicationRecord(medicationId: number): void {
    const petId = this.currentPet().id;
    this.petPassService.deleteMedication(petId, medicationId).subscribe({
      next: () => this.toast.show('Médicament supprimé.', 'info'),
      error: () => this.toast.show('Suppression du médicament impossible.', 'error')
    });
  }

  submitMedication(): void {
    if (!this.newMedicationForm.name.trim()) {
      this.toast.show('Le nom du médicament est obligatoire', 'error');
      return;
    }
    const petId = this.currentPet().id;
    const payload = {
      animalId: petId,
      name: this.newMedicationForm.name.trim(),
      dosage: this.newMedicationForm.dosage.trim(),
      startDate: this.newMedicationForm.startDate,
      nextDoseDate: this.newMedicationForm.nextDoseDate || null,
      status: this.newMedicationForm.status,
      veterinarianName: this.newMedicationForm.veterinarianName.trim()
    };
    const req$ = this.editingMedicationId
      ? this.petPassService.updateMedication(petId, this.editingMedicationId, payload)
      : this.petPassService.addMedication(petId, payload);

    req$.subscribe({
      next: () => {
        this.toast.show(this.editingMedicationId ? 'Médicament mis à jour.' : 'Médicament enregistré.', 'success');
        this.editingMedicationId = null;
        this.showAddMedicationModal = false;
      },
      error: (err: any) => {
        this.toast.show('Enregistrement du médicament impossible.', 'error');
      }
    });
  }

  openGrantAccessModal(): void {
    this.newAuth = { veterinarianId: 0, accessScope: 'FULL_ACCESS', expiresAt: '' };
    this.showAuthModal = true;
  }

  submitAuthorization(): void {
    if (!this.newAuth.veterinarianId) {
      this.toast.show('Veuillez sélectionner un vétérinaire', 'error');
      return;
    }
    if (!this.newAuth.expiresAt) {
      this.toast.show('La date d\'expiration est obligatoire', 'error');
      return;
    }
    if (this.newAuth.expiresAt < this.todayIso) {
      this.toast.show('La date d\'expiration doit être aujourd\'hui ou dans le futur.', 'error');
      return;
    }
    const petId = this.currentPet().id;
    const expiresDateTime = this.newAuth.expiresAt ? `${this.newAuth.expiresAt}T23:59:59` : '';
    const vet = this.vetsForAuth().find(v => v.id === Number(this.newAuth.veterinarianId));
    const veterinarianName = vet ? `Dr. ${vet.firstName} ${vet.lastName}`.trim() : '';

    this.petPassService.grantAccess(petId, {
      veterinarianId: Number(this.newAuth.veterinarianId),
      accessScope: this.newAuth.accessScope,
      expiresAt: expiresDateTime,
      veterinarianName,
      veterinarianEmail: vet?.email || '',
      status: 'Actif'
    }).subscribe({
      next: () => {
        this.toast.show('Autorisation accordée.', 'success');
        this.showAuthModal = false;
      },
      error: (err: any) => {
        this.toast.show('Octroi de l’autorisation impossible.', 'error');
      }
    });
  }

    revokeAccess(authId: number): void {
    const petId = this.currentPet().id;
    this.petPassService.revokeAccess(petId, authId).subscribe({
      next: () => {
        this.toast.show('Autorisation révoquée.', 'info');
      }
    });
  }

  isPendingAuth(auth: any): boolean {
    const s = String(auth?.status || '').toUpperCase();
    return (s === 'PENDING' || s === 'EN_ATTENTE') && !auth?.isRevoked && !auth?.expired;
  }

  getAuthStatusLabel(auth: any): string {
    if (this.isPendingAuth(auth)) return 'EN ATTENTE';
    if (auth?.isRevoked) return 'RÉVOQUÉ';
    if (auth?.expired) return 'EXPIRÉ';
    if (auth?.active) return 'ACTIF';
    const status = String(auth?.status || '').toUpperCase();
    if (status === 'REVOKED' || status === 'RÉVOQUÉ') return 'RÉVOQUÉ';
    if (status === 'EXPIRED' || status === 'EXPIRÉ') return 'EXPIRÉ';
    if (status === 'PENDING' || status === 'EN_ATTENTE') return 'EN ATTENTE';
    if (status === 'GRANTED' || status === 'APPROVED') return 'ACTIF';
    return 'INACTIF';
  }

  approveAccessRequest(auth: any): void {
    const petId = this.currentPet().id;
    const today = new Date();
    const expiry = new Date(today); expiry.setDate(expiry.getDate() + 30);
    this.petPassService.grantAccess(petId, {
      veterinarianId: Number(auth.veterinarianId),
      veterinarianName: auth.veterinarianName || '',
      veterinarianEmail: auth.veterinarianEmail || '',
      accessScope: (auth.accessScope || auth.scope || 'FULL_ACCESS') as any,
      expiresAt: expiry.toISOString().slice(0, 19),
      grantedDate: today.toISOString().slice(0, 10),
      status: 'Actif'
    }).subscribe({
      next: () => {
        // Met à jour l'ancienne demande si elle existe encore.
        if (auth?.id) this.petPassService.revokeAccess(petId, Number(auth.id)).subscribe({ next: () => {}, error: () => {} });
        this.toast.show('Demande acceptée. Accès accordé.', 'success');
        this.petPassService.loadAuthorizations(petId);
      },
      error: () => this.toast.show('Acceptation impossible. Réessayez.', 'error')
    });
  }

  rejectAccessRequest(authId: number): void {
    const petId = this.currentPet().id;
    this.petPassService.revokeAccess(petId, authId).subscribe({
      next: () => {
        this.toast.show('Demande refusée.', 'info');
        this.petPassService.loadAuthorizations(petId);
      },
      error: () => this.toast.show('Impossible de refuser cette demande.', 'error')
    });
  }
  refreshEligibility(): void {
    const petId = this.currentPet().id;
    this.petPassService.loadEligibility(petId);
    this.toast.show('Contrôle d\'éligibilité actualisé', 'info');
  }

  isUpdatingPhoto = signal<boolean>(false);

  onPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;
    const file = input.files[0];

    if (file.size > 5 * 1024 * 1024) {
      this.toast.show('Image trop volumineuse (5 Mo max).', 'error');
      return;
    }

    this.isUpdatingPhoto.set(true);
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = reader.result as string;
      const pet = this.currentPet();

      const saveImageData = (imageData: string) => {
        this.petPassService.selectedAnimal.update(p => p ? { ...p, photoUrl: imageData } : p);
        this.petPassService.animals.update(list => list.map(a => a.id === pet.id ? { ...a, photoUrl: imageData } : a));

        this.petPassService.updateAnimalPhoto(pet.id, imageData, pet.gender).subscribe({
          next: () => {
            this.isUpdatingPhoto.set(false);
            this.toast.show(`Photo de ${pet.name} enregistrée.`, 'success');
          },
          error: (err) => {
            this.isUpdatingPhoto.set(false);
            console.error('Erreur mise à jour photo:', err);
            this.toast.show('Erreur lors de l\'enregistrement de l\'image.', 'error');
          }
        });
      };

      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 480;
        let width = img.width;
        let height = img.height;
        if (width > height && width > maxDim) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else if (height >= width && height > maxDim) {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          saveImageData(canvas.toDataURL('image/jpeg', 0.85));
        } else {
          saveImageData(rawUrl);
        }
      };
      img.onerror = () => saveImageData(rawUrl);
      img.src = rawUrl;
    };
    reader.onerror = () => {
      this.isUpdatingPhoto.set(false);
      this.toast.show('Lecture de l’image impossible.', 'error');
    };
    reader.readAsDataURL(file);
    input.value = '';
  }
}
