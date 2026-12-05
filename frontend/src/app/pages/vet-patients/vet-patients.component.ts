import { Component, inject, OnInit, signal, computed, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { catchError, forkJoin, of } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { PetPassService } from '../../services/petpass.service';
import { Animal } from '../../models/animal.model';

@Component({
  selector: 'app-vet-patients',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="patients-page">

      <!-- ══════════ 1. HEADER ══════════ -->
      <section class="patients-panel">
                <div class="panel-header">
          <div class="panel-title-wrap">
            <div class="panel-icon">
              <img src="assets/images/green-paw-3d.png" alt="Paw" class="panel-icon-img" />
            </div>
            <div>
              <h1>{{ activeSection() === 'demandes' ? "Demandes d'acc?s" : 'Mes patients' }}</h1>
              <p class="panel-subtitle">{{ activeSection() === 'demandes' ? "Suivez vos demandes d'autorisation PetPass (en attente / accept?es / refus?es)." : "Animaux dont vous avez l'acc?s au dossier m?dical" }}</p>
            </div>
          </div>
          <div class="header-actions">
            <div class="section-tabs">
              <button type="button" class="section-tab" [class.active]="activeSection() === 'patients'" (click)="activeSection.set('patients')">Patients</button>
              <button type="button" class="section-tab" [class.active]="activeSection() === 'demandes'" (click)="activeSection.set('demandes')">Demandes d'acc?s</button>
            </div>
            @if (activeSection() === 'patients') {
              <div class="search-wrap">
                <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
                  <circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                </svg>
                <input type="text" class="search-input" placeholder="Rechercher un patient..." [(ngModel)]="searchQuery" />
              </div>
            }
          </div>
        </div>

                <!-- Patient Cards Row -->
        @if (activeSection() === 'patients') {
        <div class="patients-scroll-row">
          @if (loading()) {
            <div class="loading-state"><div class="spinner"></div><span>Chargement des patients...</span></div>
          } @else if (filteredPatients().length === 0) {
            <div class="empty-patients">
              <p>Aucun patient autoris? pour le moment</p>
              <span>Envoyez une demande d'acc?s ; apr?s acceptation par le propri?taire, le dossier appara?tra ici.</span>
            </div>
          } @else {
            @for (p of filteredPatients(); track p.id) {
              <div class="patient-card" (click)="openMedicalRecord(p)">
                <div class="card-top-row"><span class="check-badge">?</span></div>
                <div class="avatar-wrap">
                  <img [src]="p.photoUrl || 'assets/images/buddy-avatar.png'" [alt]="p.name" class="pet-avatar-img" (error)="onAvatarErr($event)" />
                </div>
                <div class="pet-name-line">
                  <span class="pet-name">{{ p.name }}</span>
                  <span class="gender-sym" [class.female]="p.gender === 'F' || p.gender === 'Femelle'" [class.male]="p.gender === 'M' || p.gender === 'Male'">{{ (p.gender === 'F' || p.gender === 'Femelle') ? '?' : '?' }}</span>
                </div>
                <div class="pet-species-age">{{ p.species }} ? {{ getAge(p) }} ans</div>
                <div class="pet-owner">Propri?taire : {{ p.ownerName || 'N/A' }}</div>
                <span class="badge-autorised">Acc?s autoris?</span>
              </div>
            }
          }
        </div>
        } @else {
        <div class="requests-panel">
          <p class="requests-note">Les demandes sont enregistr?es dans PetPass (PostgreSQL). Tant que le propri?taire n'a pas autoris? l'acc?s, le dossier m?dical reste inaccessible.</p>
          @if (pendingRequests().length === 0 && decidedRequests().length === 0) {
            <div class="empty-history"><p>Aucune demande d'acc?s.</p></div>
          } @else {
            @if (pendingRequests().length > 0) {
              <h3 class="requests-title">En attente</h3>
              <div class="history-rows">
                @for (h of pendingRequests(); track h.id) {
                  <div class="history-row">
                    <div class="history-pet"><div class="history-info"><span class="history-pet-name">{{ h.petName }}</span><span class="history-types">{{ h.infoTypes }}</span></div></div>
                    <div class="history-right"><span class="history-date">{{ formatDate(h.createdAt) }}</span><span class="history-status status-pending">En attente</span></div>
                  </div>
                }
              </div>
            }
            @if (decidedRequests().length > 0) {
              <h3 class="requests-title">Trait?es</h3>
              <div class="history-rows">
                @for (h of decidedRequests(); track h.id) {
                  <div class="history-row">
                    <div class="history-pet"><div class="history-info"><span class="history-pet-name">{{ h.petName }}</span><span class="history-types">{{ h.infoTypes }}</span></div></div>
                    <div class="history-right"><span class="history-date">{{ formatDate(h.createdAt) }}</span><span class="history-status" [class]="getStatusClass(h.status)">{{ getStatusLabel(h.status) }}</span></div>
                  </div>
                }
              </div>
            }
          }
        </div>
        }
      </section>

      <!-- ══════════ 2. BOTTOM GRID: Form + History ══════════ -->
      <div class="bottom-grid">

        <!-- Left: Access Request Form -->
        <div class="access-form-card">
          <!-- Form Header -->
          <div class="form-header">
            <div class="form-title-wrap">
              <div class="form-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="18" height="18">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                  <polyline points="14 2 14 8 20 8"/>
                  <line x1="16" y1="13" x2="8" y2="13"/>
                  <line x1="16" y1="17" x2="8" y2="17"/>
                  <polyline points="10 9 9 9 8 9"/>
                </svg>
              </div>
              <div>
                <h2>Demande d'accès au carnet médical</h2>
                <p class="form-subtitle">Remplissez le formulaire pour accéder au dossier</p>
              </div>
            </div>
            <button class="btn-info">ℹ En savoir plus</button>
          </div>

          <!-- Form + Illustration row -->
          <div class="form-illustration-row">
            <!-- Illustration -->
            <div class="illustration-wrap">
              <img
                src="assets/images/vet-medical-clipboard.webp"
                alt="Dossier médical vétérinaire"
                class="clipboard-img"
                (error)="onClipboardErr($event)"
              />
            </div>

            <!-- Form Fields -->
            <div class="form-fields">
              <!-- Row 1: Animal + Owner -->
              <div class="fields-row">
                <div class="field-group">
                  <label class="field-label">
                    <svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14" style="color:#059669">
                      <path d="M12 11c-1.8 0-3.3 1.5-3.3 3.8 0 2.3 1.5 4.2 3.3 4.2s3.3-1.9 3.3-4.2c0-2.3-1.5-3.8-3.3-3.8zM7 9.5C5.9 9.5 5 10.4 5 11.5S5.9 13.5 7 13.5s2-.9 2-2S8.1 9.5 7 9.5zm10 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zM4.5 14C3.7 14 3 14.7 3 15.5S3.7 17 4.5 17 6 16.3 6 15.5 5.3 14 4.5 14zm15 0c-.8 0-1.5.7-1.5 1.5s.7 1.5 1.5 1.5 1.5-.7 1.5-1.5-.7-1.5-1.5-1.5z"/>
                    </svg>
                    Sélectionner un animal *
                  </label>
                  <div class="animal-select" [class.open]="animalDropdownOpen()">
                    <button type="button" class="animal-select-trigger" (click)="toggleAnimalDropdown()">
                      @if (selectedAnimal) {
                        <img
                          class="animal-opt-avatar"
                          [src]="selectedAnimal.photoUrl || 'assets/images/buddy-avatar.png'"
                          [alt]="selectedAnimal.name"
                          (error)="onAvatarErr($event)"
                        />
                        <span class="animal-opt-name">{{ selectedAnimal.name }}</span>
                        <span class="animal-opt-meta">{{ selectedAnimal.species }} – {{ getAge(selectedAnimal) }} ans</span>
                      } @else {
                        <span class="animal-select-placeholder">— Choisir un animal —</span>
                      }
                      <svg class="animal-select-chevron" [class.rotated]="animalDropdownOpen()" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
                        <polyline points="6 9 12 15 18 9"/>
                      </svg>
                    </button>
                    @if (animalDropdownOpen()) {
                      <div class="animal-select-menu">
                        @for (a of allAnimals(); track a.id) {
                          <button
                            type="button"
                            class="animal-opt"
                            [class.selected]="Number(a.id) === Number(selectedAnimalId)"
                            (click)="selectAnimal(a)"
                          >
                            <img
                              class="animal-opt-avatar"
                              [src]="a.photoUrl || 'assets/images/buddy-avatar.png'"
                              [alt]="a.name"
                              (error)="onAvatarErr($event)"
                            />
                            <span class="animal-opt-name">{{ a.name }}</span>
                            <span class="animal-opt-meta">{{ a.species }} – {{ getAge(a) }} ans</span>
                          </button>
                        }
                        @if (allAnimals().length === 0) {
                          <div class="animal-select-empty">Aucun animal disponible</div>
                        }
                      </div>
                    }
                  </div>
                </div>
                <div class="field-group">
                  <label class="field-label">
                    <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="14" height="14">
                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
                    </svg>
                    Propriétaire *
                  </label>
                  <div class="owner-display">
                    <div class="owner-avatar">
                      <svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18" style="color:#94a3b8">
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
                      </svg>
                    </div>
                    <span class="owner-name">{{ selectedOwnerName }}</span>
                  </div>
                </div>
              </div>

              <!-- Row 2: Duration + Medical Info -->
              <div class="fields-row">
                <div class="field-group">
                  <label class="field-label">
                    <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="14" height="14">
                      <circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/>
                    </svg>
                    Durée d'accès *
                  </label>
                  <select class="field-select" [(ngModel)]="accessDuration">
                    <option value="7">7 jours</option>
                    <option value="14">14 jours</option>
                    <option value="30">30 jours</option>
                    <option value="90">90 jours</option>
                  </select>
                </div>
                <div class="field-group">
                  <label class="field-label">
                    <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="14" height="14">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                      <polyline points="14 2 14 8 20 8"/>
                    </svg>
                    Périmètre d'accès souhaité *
                  </label>
                  <select class="field-select" [(ngModel)]="accessScope">
                    <option value="FULL_ACCESS">Accès complet (lecture + écriture)</option>
                    <option value="READ_ONLY">Lecture seule</option>
                    <option value="EMERGENCY_ONLY">Urgence uniquement</option>
                  </select>
                </div>
              </div>

              <!-- Row 3: Motif textarea -->
              <div class="field-group full-width">
                <label class="field-label">
                  <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="14" height="14">
                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                  </svg>
                  Motif de la demande *
                </label>
                <textarea
                  class="field-textarea"
                  placeholder="Ex: Suivi du traitement en cours, contrôle vaccination..."
                  [(ngModel)]="motif"
                  rows="3"
                ></textarea>
              </div>
            </div>
          </div>

          <!-- Form Actions -->
          <div class="form-actions">
            <button class="btn-reset" (click)="resetForm()">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14">
                <polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-3.1"/>
              </svg>
              Réinitialiser
            </button>
            <button class="btn-submit" (click)="submitRequest()" [disabled]="submitting()">
              @if (submitting()) {
                <span class="spinner-sm"></span>
                Envoi en cours...
              } @else {
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14">
                  <line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>
                </svg>
                Envoyer la demande
              }
            </button>
          </div>
        </div>

        <!-- Right: History Panel -->
        <div class="history-panel">
          <div class="history-header">
            <div class="history-title-wrap">
              <div class="history-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="18" height="18">
                  <circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/>
                </svg>
              </div>
              <h2>Historique des demandes</h2>
            </div>
            <button class="btn-voir-tout">Voir tout →</button>
          </div>

          <div class="history-rows">
            @if (authHistory().length === 0) {
              <div class="empty-history">
                <svg viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="1.5" width="32" height="32">
                  <circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/>
                </svg>
                <p>Aucune demande envoyée</p>
              </div>
            } @else {
              @for (h of authHistory(); track h.id) {
                <div class="history-row">
                  <div class="history-pet">
                    <div class="history-avatar">
                      <img
                        [src]="h.petPhotoUrl || 'assets/images/buddy-avatar.png'"
                        [alt]="h.petName"
                        (error)="onAvatarErr($event)"
                      />
                    </div>
                    <div class="history-info">
                      <span class="history-pet-name">{{ h.petName }}</span>
                      <span class="history-types">{{ h.infoTypes }}</span>
                    </div>
                  </div>
                  <div class="history-right">
                    <span class="history-date">{{ formatDate(h.createdAt) }}</span>
                    <span class="history-status" [class]="getStatusClass(h.status)">
                      {{ getStatusLabel(h.status) }}
                    </span>
                  </div>
                </div>
              }
            }
          </div>
        </div>

      </div>

      <!-- Success Toast -->
      @if (toastMsg()) {
        <div class="toast" [class.toast-success]="toastType() === 'success'" [class.toast-error]="toastType() === 'error'">
          {{ toastMsg() }}
        </div>
      }

    </div>
  `,
  styles: [`
    .patients-page {
      display: flex;
      flex-direction: column;
      gap: 20px;
      font-family: 'Plus Jakarta Sans', 'Inter', 'Segoe UI', sans-serif;
      color: #0f2942;
      padding-bottom: 24px;
    }

    /* ══════════ PATIENTS PANEL ══════════ */
    .patients-panel {
      background: #ffffff;
      border-radius: 20px;
      padding: 24px 26px;
      box-shadow: 0 4px 18px rgba(15,23,42,0.05);
      border: 1px solid #f0f4f8;
    }

    .panel-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 20px;
      flex-wrap: wrap;
      gap: 12px;
    }

    .panel-title-wrap {
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .panel-icon {
      width: 44px;
      height: 44px;
      border-radius: 12px;
      background: linear-gradient(135deg, #059669, #0d9468);
      display: flex;
      align-items: center;
      justify-content: center;
      color: #fff;
      flex-shrink: 0;
    }

    .panel-icon-img {
      width: 28px;
      height: 28px;
      object-fit: contain;
    }

    h1 {
      font-size: 1.3rem;
      font-weight: 800;
      color: #091e3a;
      margin: 0 0 2px 0;
    }

    .panel-subtitle {
      font-size: 0.82rem;
      color: #64748b;
      margin: 0;
    }

    .header-actions {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      justify-content: flex-end;
    }

    .section-tabs { display:flex; gap:8px; }
    .section-tab {
      padding: 8px 14px; border-radius: 9999px; border: 1px solid #dbe5ee; background:#fff;
      color:#475569; font-size:.82rem; font-weight:700; cursor:pointer;
    }
    .section-tab.active { background:#059669; color:#fff; border-color:#059669; }
    .requests-panel { padding: 8px 4px; }
    .requests-note { margin: 0 0 14px; color:#64748b; font-size:.84rem; }
    .requests-title { margin: 10px 0 8px; font-size:.9rem; color:#0f2942; }

    .search-wrap {
      position: relative;
      display: flex;
      align-items: center;
    }

    .search-icon {
      position: absolute;
      left: 12px;
      color: #94a3b8;
      pointer-events: none;
    }

    .search-input {
      padding: 9px 14px 9px 36px;
      border: 1.5px solid #e2e8f0;
      border-radius: 9999px;
      font-size: 0.85rem;
      color: #0f172a;
      background: #f8fafc;
      outline: none;
      width: 220px;
      transition: border-color 0.2s;
      &:focus { border-color: #059669; background: #fff; }
    }

    .btn-add-patient {
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 9px 18px;
      background: linear-gradient(135deg, #059669, #0d9468);
      color: #fff;
      border: none;
      border-radius: 9999px;
      font-size: 0.85rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s ease;
      white-space: nowrap;
      &:hover { transform: translateY(-1px); box-shadow: 0 4px 14px rgba(5,150,105,0.35); }
    }

    /* ══ Patient Cards ══ */
    .patients-scroll-row {
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
      min-height: 180px;
    }

    .loading-state, .empty-patients {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 10px;
      flex: 1;
      padding: 32px;
      color: #94a3b8;
      font-size: 0.88rem;
      text-align: center;
      span { font-size: 0.78rem; }
    }

    .spinner {
      width: 28px;
      height: 28px;
      border: 3px solid #e2e8f0;
      border-top-color: #059669;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }

    @keyframes spin { to { transform: rotate(360deg); } }

    .patient-card {
      display: flex;
      flex-direction: column;
      align-items: center;
      background: #ffffff;
      border: 1.5px solid #e8f8f0;
      border-radius: 18px;
      padding: 14px 16px 16px 16px;
      width: 155px;
      flex-shrink: 0;
      box-shadow: 0 2px 10px rgba(15,23,42,0.04);
      transition: all 0.22s ease;
      position: relative;
      cursor: pointer;
      &:hover { transform: translateY(-3px); box-shadow: 0 8px 22px rgba(5,150,105,0.12); border-color: #059669; }
    }

    .card-top-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: 100%;
      margin-bottom: 10px;
    }

    .check-badge {
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: #059669;
      color: #fff;
      font-size: 0.72rem;
      font-weight: 800;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .menu-btn {
      background: none;
      border: none;
      color: #94a3b8;
      font-size: 1.1rem;
      cursor: pointer;
      padding: 0 2px;
      line-height: 1;
      &:hover { color: #475569; }
    }

    .avatar-wrap {
      width: 72px;
      height: 72px;
      border-radius: 50%;
      border: 3px solid #e8f8f0;
      overflow: hidden;
      margin-bottom: 10px;
      flex-shrink: 0;
    }

    .pet-avatar-img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .pet-name-line {
      display: flex;
      align-items: center;
      gap: 4px;
      margin-bottom: 3px;
    }

    .pet-name {
      font-size: 0.95rem;
      font-weight: 800;
      color: #091e3a;
    }

    .gender-sym {
      font-size: 0.88rem;
      font-weight: 800;
      &.female { color: #ec4899; }
      &.male { color: #3b82f6; }
    }

    .pet-species-age {
      font-size: 0.75rem;
      color: #64748b;
      margin-bottom: 4px;
    }

    .pet-owner {
      font-size: 0.72rem;
      color: #94a3b8;
      text-align: center;
      margin-bottom: 10px;
    }

    .badge-autorised {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px 10px;
      background: #dcfce7;
      color: #15803d;
      border-radius: 9999px;
      font-size: 0.72rem;
      font-weight: 700;
    }

    /* ══════════ BOTTOM GRID ══════════ */
    .bottom-grid {
      display: grid;
      grid-template-columns: 1fr 380px;
      gap: 18px;
      align-items: start;
    }

    /* ══ Access Form Card ══ */
    .access-form-card {
      background: #ffffff;
      border-radius: 20px;
      padding: 24px 26px;
      box-shadow: 0 4px 18px rgba(15,23,42,0.05);
      border: 1px solid #f0f4f8;
    }

    .form-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      margin-bottom: 20px;
      gap: 12px;
    }

    .form-title-wrap {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .form-icon {
      width: 40px;
      height: 40px;
      border-radius: 11px;
      background: #e8f8f0;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    h2 {
      font-size: 1rem;
      font-weight: 800;
      color: #091e3a;
      margin: 0 0 2px 0;
    }

    .form-subtitle {
      font-size: 0.78rem;
      color: #64748b;
      margin: 0;
    }

    .btn-info {
      display: flex;
      align-items: center;
      gap: 5px;
      padding: 7px 14px;
      border: 1.5px solid #e2e8f0;
      border-radius: 9999px;
      background: #f8fafc;
      color: #475569;
      font-size: 0.8rem;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
      &:hover { border-color: #059669; color: #059669; background: #f0fdf4; }
    }

    /* Form illustration row */
    .form-illustration-row {
      display: flex;
      gap: 20px;
      align-items: flex-start;
    }

    .illustration-wrap {
      flex-shrink: 0;
      width: 130px;
      display: flex;
      align-items: center;
      justify-content: center;
      padding-top: 8px;
    }

    .clipboard-img {
      width: 120px;
      height: auto;
      object-fit: contain;
      filter: drop-shadow(0 4px 12px rgba(5,150,105,0.15));
    }

    .form-fields {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .fields-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
    }

    .field-group {
      display: flex;
      flex-direction: column;
      gap: 6px;
      &.full-width { grid-column: 1 / -1; }
    }

    .field-label {
      display: flex;
      align-items: center;
      gap: 5px;
      font-size: 0.8rem;
      font-weight: 700;
      color: #374151;
    }

    .field-select {
      padding: 9px 12px;
      border: 1.5px solid #e2e8f0;
      border-radius: 10px;
      font-size: 0.84rem;
      color: #0f172a;
      background: #f8fafc;
      outline: none;
      cursor: pointer;
      transition: border-color 0.2s;
      &:focus { border-color: #059669; background: #fff; }
    }

    .animal-select {
      position: relative;
      width: 100%;
    }

    .animal-select-trigger {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      padding: 6px 12px;
      border: 1.5px solid #e2e8f0;
      border-radius: 10px;
      background: #f8fafc;
      cursor: pointer;
      text-align: left;
      min-height: 42px;
      font-family: inherit;
      transition: border-color 0.2s, background 0.2s;
      &:focus { outline: none; border-color: #059669; background: #fff; }
    }

    .animal-select.open .animal-select-trigger { border-color: #059669; background: #fff; }

    .animal-select-placeholder {
      font-size: 0.84rem;
      color: #94a3b8;
    }

    .animal-select-chevron {
      margin-left: auto;
      flex-shrink: 0;
      color: #94a3b8;
      transition: transform 0.2s;
      &.rotated { transform: rotate(180deg); }
    }

    .animal-select-menu {
      position: absolute;
      top: calc(100% + 6px);
      left: 0;
      right: 0;
      z-index: 50;
      background: #fff;
      border: 1.5px solid #e2e8f0;
      border-radius: 12px;
      box-shadow: 0 12px 32px rgba(15, 23, 42, 0.14);
      padding: 6px;
      max-height: 260px;
      overflow-y: auto;
      animation: animalMenuIn 0.16s ease;
    }

    @keyframes animalMenuIn {
      from { opacity: 0; transform: translateY(-6px); }
      to { opacity: 1; transform: translateY(0); }
    }

    .animal-opt {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      padding: 8px 10px;
      border: none;
      background: transparent;
      border-radius: 8px;
      cursor: pointer;
      text-align: left;
      font-family: inherit;
      transition: background 0.15s;
      &:hover { background: #f0fdf4; }
      &.selected { background: #ecfdf5; }
    }

    .animal-opt-avatar {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      object-fit: cover;
      flex-shrink: 0;
      background: #e2e8f0;
    }

    .animal-opt-name {
      font-size: 0.86rem;
      font-weight: 600;
      color: #0f172a;
    }

    .animal-opt-meta {
      font-size: 0.76rem;
      color: #64748b;
      margin-left: auto;
      white-space: nowrap;
    }

    .animal-select-empty {
      padding: 12px;
      text-align: center;
      font-size: 0.82rem;
      color: #94a3b8;
    }

    .owner-display {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 12px;
      border: 1.5px solid #e2e8f0;
      border-radius: 10px;
      background: #f8fafc;
      min-height: 40px;
    }

    .owner-avatar {
      width: 28px;
      height: 28px;
      border-radius: 50%;
      background: #e2e8f0;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .owner-name {
      font-size: 0.84rem;
      color: #374151;
      font-weight: 500;
    }

    .field-textarea {
      padding: 10px 12px;
      border: 1.5px solid #e2e8f0;
      border-radius: 10px;
      font-size: 0.84rem;
      color: #0f172a;
      background: #f8fafc;
      outline: none;
      resize: vertical;
      font-family: inherit;
      transition: border-color 0.2s;
      &:focus { border-color: #059669; background: #fff; }
      &::placeholder { color: #94a3b8; }
    }

    .form-actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 12px;
      margin-top: 18px;
      padding-top: 16px;
      border-top: 1.5px solid #f0f4f8;
    }

    .btn-reset {
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 10px 20px;
      border: 1.5px solid #e2e8f0;
      border-radius: 9999px;
      background: #fff;
      color: #64748b;
      font-size: 0.84rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s;
      &:hover { border-color: #94a3b8; color: #374151; }
    }

    .btn-submit {
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 10px 22px;
      background: linear-gradient(135deg, #059669, #0d9468);
      color: #fff;
      border: none;
      border-radius: 9999px;
      font-size: 0.84rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s ease;
      &:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 4px 14px rgba(5,150,105,0.35); }
      &:disabled { opacity: 0.65; cursor: not-allowed; }
    }

    .spinner-sm {
      width: 14px;
      height: 14px;
      border: 2px solid rgba(255,255,255,0.4);
      border-top-color: #fff;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }

    /* ══ History Panel ══ */
    .history-panel {
      background: #ffffff;
      border-radius: 20px;
      padding: 22px 22px;
      box-shadow: 0 4px 18px rgba(15,23,42,0.05);
      border: 1px solid #f0f4f8;
    }

    .history-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 16px;
    }

    .history-title-wrap {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .history-icon {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      background: #e8f8f0;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .btn-voir-tout {
      background: none;
      border: none;
      color: #059669;
      font-size: 0.8rem;
      font-weight: 700;
      cursor: pointer;
      &:hover { text-decoration: underline; }
    }

    .history-rows {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .empty-history {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 24px;
      color: #94a3b8;
      font-size: 0.84rem;
    }

    .history-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 10px 12px;
      border-radius: 12px;
      border: 1.5px solid #f0f4f8;
      background: #fafcff;
      gap: 8px;
      transition: border-color 0.2s;
      &:hover { border-color: #e8f8f0; }
    }

    .history-pet {
      display: flex;
      align-items: center;
      gap: 10px;
      flex: 1;
      min-width: 0;
    }

    .history-avatar {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      overflow: hidden;
      flex-shrink: 0;
      border: 2px solid #e8f8f0;
      img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
    }

    .history-info {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    .history-pet-name {
      font-size: 0.88rem;
      font-weight: 800;
      color: #091e3a;
    }

    .history-types {
      font-size: 0.74rem;
      color: #64748b;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .history-right {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 4px;
      flex-shrink: 0;
    }

    .history-date {
      font-size: 0.72rem;
      color: #94a3b8;
      white-space: nowrap;
    }

    .history-status {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 3px 9px;
      border-radius: 9999px;
      font-size: 0.72rem;
      font-weight: 700;
      white-space: nowrap;
      &.status-approved { background: #dcfce7; color: #15803d; }
      &.status-pending { background: #fef3c7; color: #b45309; }
      &.status-rejected { background: #fee2e2; color: #b91c1c; }
    }

    /* ══ Toast ══ */
    .toast {
      position: fixed;
      bottom: 28px;
      right: 28px;
      padding: 12px 22px;
      border-radius: 12px;
      font-size: 0.88rem;
      font-weight: 600;
      z-index: 9999;
      animation: slideUp 0.3s ease;
      &.toast-success { background: #059669; color: #fff; }
      &.toast-error { background: #dc2626; color: #fff; }
    }

    @keyframes slideUp {
      from { transform: translateY(20px); opacity: 0; }
      to { transform: translateY(0); opacity: 1; }
    }

    /* ══ Responsive ══ */
    @media (max-width: 1100px) {
      .bottom-grid { grid-template-columns: 1fr; }
    }
    @media (max-width: 700px) {
      .fields-row { grid-template-columns: 1fr; }
      .form-illustration-row { flex-direction: column; }
      .illustration-wrap { width: 100%; }
    }
  `]
})
export class VetPatientsComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly http = inject(HttpClient);
  private readonly petPassService = inject(PetPassService);

  readonly activeSection = signal<'patients' | 'demandes'>('patients');

  // State
  loading = signal(true);
  allAnimals = signal<any[]>([]);
  authorizedAnimals = signal<any[]>([]);
  authHistory = signal<any[]>([]);
  currentVetId = signal<number | null>(null);
  currentVetName = signal<string>('');

  // Form state
  searchQuery = '';
  selectedAnimalId: number | null = null;
  animalDropdownOpen = signal(false);
  accessDuration = '7';
  accessScope = 'FULL_ACCESS';
  motif = '';
  submitting = signal(false);

  // Toast
  toastMsg = signal<string>('');
  toastType = signal<'success' | 'error'>('success');

  // Computed
  readonly filteredPatients = computed(() => {
    const q = this.searchQuery.toLowerCase().trim();
    const all = this.authorizedAnimals();
    if (!q) return all;
    return all.filter(p =>
      (p.name || '').toLowerCase().includes(q) ||
      (p.species || '').toLowerCase().includes(q) ||
      (p.ownerName || '').toLowerCase().includes(q)
    );
  });

  readonly pendingRequests = computed(() => this.authHistory().filter(h => this.isPendingStatus(h.status)));
  readonly decidedRequests = computed(() => this.authHistory().filter(h => !this.isPendingStatus(h.status)));

  // Getter (et non computed) : dépend de selectedAnimalId qui est une propriété simple
  // et non un signal — un computed ne se recalculerait jamais lors du changement d'animal.
  get selectedOwnerName(): string {
    if (!this.selectedAnimalId) return '—';
    const a = this.allAnimals().find(x => Number(x.id) === Number(this.selectedAnimalId));
    return a?.ownerName || '—';
  }

  // Getter (et non computed) : dépend de selectedAnimalId (propriété simple).
  get selectedAnimal(): any | null {
    if (!this.selectedAnimalId) return null;
    return this.allAnimals().find(x => Number(x.id) === Number(this.selectedAnimalId)) || null;
  }

  toggleAnimalDropdown(): void {
    this.animalDropdownOpen.update(v => !v);
  }

  selectAnimal(a: any): void {
    this.selectedAnimalId = a.id;
    this.animalDropdownOpen.set(false);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.animalDropdownOpen()) return;
    const target = event.target as HTMLElement | null;
    if (!target || !target.closest('.animal-select')) {
      this.animalDropdownOpen.set(false);
    }
  }

  private authHeaders(): HttpHeaders {
    const token = this.authService.token();
    return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
  }

  ngOnInit(): void {
    this.route.queryParamMap.subscribe(params => {
      this.activeSection.set(params.get('tab') === 'demandes' ? 'demandes' : 'patients');
    });

    const user = this.authService.currentUser();
    const userEmail = (this.authService.userEmail() || '').toLowerCase();
    const firstName = user?.prenom || '';
    const lastName = user?.nom || '';
    const fullName = `Dr. ${firstName} ${lastName}`.trim();
    const headers = this.authHeaders();

    forkJoin({
      vets: this.http.get<any[]>('/api/v1/vets', { headers }).pipe(catchError(() => of([]))),
      authVets: this.http.get<any[]>('/api/utilisateurs/veterinaires', { headers }).pipe(catchError(() => of([]))),
      animals: this.http.get<any[]>('/api/v1/animals', { headers }).pipe(catchError(() => of([]))),
    }).subscribe(({ vets, authVets, animals }) => {
      this.allAnimals.set(animals);

      const matchedVet = (vets as any[]).find(v =>
        (v.email || '').toLowerCase() === userEmail
      ) || null;
      const matchedAuthVet = (authVets as any[]).find(v =>
        (v.email || '').toLowerCase() === userEmail
      ) || null;

      const vetIds: number[] = [];
      if (matchedVet?.id) vetIds.push(Number(matchedVet.id));
      if (user?.id && !vetIds.includes(Number(user.id))) vetIds.push(Number(user.id));
      if (matchedAuthVet?.id && !vetIds.includes(Number(matchedAuthVet.id))) vetIds.push(Number(matchedAuthVet.id));

      const effectiveId = matchedVet?.id || user?.id || matchedAuthVet?.id || null;
      if (effectiveId) {
        this.currentVetId.set(Number(effectiveId));
        this.currentVetName.set(
          matchedVet
            ? `Dr. ${matchedVet.firstName || ''} ${matchedVet.lastName || ''}`.trim()
            : fullName
        );
        this.loadAuthorizedAnimals(animals, vetIds, userEmail);
      } else {
        this.loading.set(false);
      }
    });
  }

  private loadAuthorizedAnimals(animals: any[], vetIds: number[], vetEmail: string): void {
    if (animals.length === 0) {
      this.loading.set(false);
      return;
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const headers = this.authHeaders();
    const checks$ = animals.map(animal =>
      this.http.get<any[]>(`/api/v1/animals/${animal.id}/authorizations`, { headers }).pipe(
        catchError(() => of([]))
      )
    );

    forkJoin(checks$).subscribe((authsPerAnimal: any[][]) => {
      const authorized: any[] = [];
      const history: any[] = [];

      authsPerAnimal.forEach((auths, idx) => {
        const animal = animals[idx];
        const vetAuths = (auths as any[]).filter(a => {
          const idMatch = vetIds.includes(Number(a.veterinarianId));
          const emailMatch = !!vetEmail && !!a.veterinarianEmail && a.veterinarianEmail.trim().toLowerCase() === vetEmail;
          return idMatch || emailMatch;
        });

        let hasActiveValidAuth = false;

        vetAuths.forEach(auth => {
          const st = String(auth.status || '').toUpperCase();
          const expiryRaw = auth.expiryDate || auth.expiresAt || '';
          const expiryDatePart = expiryRaw ? String(expiryRaw).split('T')[0] : '';
          const isExpired = auth.expired === true || (expiryDatePart !== '' && expiryDatePart < todayIso);
          const isRevoked = st.includes('VOQU') || st === 'REVOKED';
          const isPending = st === 'PENDING' || st === 'EN_ATTENTE';
          const isActive = !isRevoked && !isExpired && !isPending && (auth.active !== false);

          if (isActive) {
            hasActiveValidAuth = true;
          }

          const scope = auth.accessScope || auth.scope || 'FULL_ACCESS';
          history.push({
            id: auth.id,
            petName: animal.name,
            petPhotoUrl: animal.photoUrl,
            infoTypes: expiryDatePart
              ? `${scope} • Valide jusqu'au ${new Date(expiryDatePart).toLocaleDateString('fr-FR')}`
              : `${scope}`,
            createdAt: auth.createdAt || auth.grantedDate,
            status: isRevoked ? 'REVOKED' : (isExpired ? 'EXPIRED' : auth.status),
          });
        });

        if (hasActiveValidAuth) {
          authorized.push(animal);
        }
      });

      // Sort history by date desc
      history.sort((a, b) => {
        const da = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const db = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return db - da;
      });

      this.authorizedAnimals.set(authorized);
      this.authHistory.set(history.slice(0, 10));
      this.loading.set(false);
    });
  }

  getAge(animal: any): string {
    if (animal.age != null) return String(animal.age);
    if (animal.birthDate) {
      const born = new Date(animal.birthDate);
      const years = Math.floor((Date.now() - born.getTime()) / (365.25 * 24 * 3600 * 1000));
      return String(years);
    }
    return '?';
  }

  formatDate(iso: string): string {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      return `${d.toLocaleDateString('fr-FR')} • ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
    } catch {
      return iso;
    }
  }

  getStatusLabel(status: string): string {
    const s = (status || '').toUpperCase();
    if (s === 'EXPIRED' || s === 'EXPIRÉ' || s === 'EXPIRE') return '✕ Expirée';
    if (s === 'APPROVED' || s === 'ACTIVE' || s === 'ACTIF') return '✓ Approuvée';
    if (s === 'PENDING' || s === 'EN_ATTENTE') return '🕒 En attente';
    if (s === 'REVOKED' || s === 'REVOQUE' || s === 'RÉVOQUÉ') return '✕ Révoquée';
    return status || '—';
  }

  getStatusClass(status: string): string {
    const s = (status || '').toUpperCase();
    if (s === 'EXPIRED' || s === 'EXPIRE') return 'status-rejected';
    if (s === 'APPROVED' || s === 'ACTIVE' || s === 'ACTIF') return 'status-approved';
    if (s === 'PENDING' || s === 'EN_ATTENTE') return 'status-pending';
    return 'status-rejected';
  }

  isPendingStatus(status: string): boolean {
    const s = (status || '').toUpperCase();
    return s === 'PENDING' || s === 'EN_ATTENTE';
  }

  showAddModal(): void {
    this.showToast('Fonctionnalité bientôt disponible', 'success');
  }

  /**
   * Ouvre le dossier médical (PetPass) d'un patient autorisé.
   * Vérifie d'abord l'autorisation côté serveur, puis mappe l'animal vers la vue carnet.
   */
  openMedicalRecord(patient: any): void {
    const vetId = this.currentVetId();
    if (!vetId) {
      this.showToast('Profil vétérinaire introuvable', 'error');
      return;
    }
    const headers = this.authHeaders();
    const vetEmail = this.authService.userEmail() || '';
    this.http.get<{ authorized: boolean; accessScope?: string }>(
      `/api/v1/animals/${patient.id}/authorizations/check`,
      { headers, params: { vetId: String(vetId), vetEmail } }
    ).pipe(
      catchError(() => of({ authorized: false } as { authorized: boolean; accessScope?: string }))
    ).subscribe(check => {
      if (!check?.authorized) {
        this.showToast('Accès non autorisé : une demande d\'accès est requise', 'error');
        return;
      }
      this.navigateToMedicalRecord(patient);
    });
  }

  private navigateToMedicalRecord(patient: any): void {
    const cleanPhoto = (patient.photoUrl || '').split('#')[0].trim();
    const mappedAnimal: Animal = {
      id: patient.id,
      ownerId: patient.ownerId || 0,
      name: patient.name,
      species: (patient.species || 'CHIEN') as Animal['species'],
      breed: patient.breed || '',
      birthDate: patient.birthDate || new Date().toISOString().slice(0, 10),
      microchipNumber: patient.microchipNumber || patient.microchipId || '',
      microchipStatus: (patient.microchipStatus || 'VERIFIED') as Animal['microchipStatus'],
      photoUrl: cleanPhoto || 'assets/images/buddy-avatar.png',
      weightKg: patient.weightKg || patient.weight,
      gender: (patient.gender === 'F' || patient.gender === 'Femelle') ? 'F' : 'M',
      isEligibleForAdoption: patient.isEligibleForAdoption ?? true,
      description: patient.description || '',
      isSterilized: patient.isSterilized ?? undefined,
      vaccinationStatus: patient.vaccinationStatus || '',
      declaredVaccines: patient.declaredVaccines || '',
      healthStatus: patient.healthStatus || '',
      healthConditions: patient.healthConditions || '',
      allergies: patient.allergies || '',
      currentMedications: patient.currentMedications || '',
      additionalNotes: patient.additionalNotes || ''
    };
    this.petPassService.selectAnimal(mappedAnimal);
    this.router.navigate(['/pets'], { queryParams: { view: 'carnet' } });
  }

  resetForm(): void {
    this.selectedAnimalId = null;
    this.accessDuration = '7';
    this.accessScope = 'FULL_ACCESS';
    this.motif = '';
  }

  submitRequest(): void {
    if (!this.selectedAnimalId) {
      this.showToast('Veuillez sélectionner un animal', 'error');
      return;
    }
    if (!this.motif.trim()) {
      this.showToast('Veuillez saisir le motif de la demande', 'error');
      return;
    }

    const vetId = this.currentVetId();
    if (!vetId) {
      this.showToast('Profil vétérinaire introuvable', 'error');
      return;
    }

    this.submitting.set(true);
    const today = new Date();
    const expiry = new Date(today);
    expiry.setDate(expiry.getDate() + parseInt(this.accessDuration, 10));

    const body = {
      veterinarianId: vetId,
      veterinarianName: this.currentVetName(),
      veterinarianEmail: this.authService.userEmail(),
      accessScope: this.accessScope,
      grantedDate: today.toISOString().split('T')[0],
      expiryDate: expiry.toISOString().split('T')[0],
      status: 'PENDING',
      // motif conserv? c?t? UI; le backend PetPass actuel ne stocke pas de colonne motif.
    };

    this.http.post(`/api/v1/animals/${this.selectedAnimalId}/authorizations`, body, { headers: this.authHeaders() }).pipe(
      catchError(err => {
        this.submitting.set(false);
        this.showToast('Erreur lors de l\'envoi de la demande', 'error');
        return of(null);
      })
    ).subscribe(res => {
      this.submitting.set(false);
      if (res !== null) {
        this.showToast('Demande envoyée avec succès !', 'success');
        this.resetForm();
        // Reload history
        setTimeout(() => this.ngOnInit(), 500);
      }
    });
  }

  private showToast(msg: string, type: 'success' | 'error'): void {
    this.toastMsg.set(msg);
    this.toastType.set(type);
    setTimeout(() => this.toastMsg.set(''), 3500);
  }

  onAvatarErr(event: Event): void {
    (event.target as HTMLImageElement).src = 'assets/images/buddy-avatar.png';
  }

  onClipboardErr(event: Event): void {
    (event.target as HTMLImageElement).style.display = 'none';
  }
}
