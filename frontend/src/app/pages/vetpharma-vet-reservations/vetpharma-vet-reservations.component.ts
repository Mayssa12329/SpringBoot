import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { catchError, forkJoin, of } from 'rxjs';
import { SearchService } from '../../services/search.service';
import { AuthService } from '../../services/auth.service';

interface ReservationItem {
  reservationId: number;
  produitId: number;
  produitNom: string;
  produitCategorie: string;
  produitUnite: string;
  produitImageUrl?: string | null;
  pharmacieId: number;
  pharmacieNom: string;
  quantite: number;
  patientId: string;
  statut: string;
  createdAt?: string;
  expirationAt: string;
}

interface VetItem {
  id: number | string;
  firstName: string;
  lastName: string;
  email: string;
  clinicName: string;
  city: string;
  photoUrl?: string;
}

interface ProfilItem {
  id: number | string;
  email: string;
  nom: string;
  prenom: string;
  nomComplet?: string;
  avatarUrl?: string | null;
  role?: string;
}

interface VetReservationRow {
  key: string;
  reservationId: number | null;
  produitId: number;
  pharmacieId: number;
  vetName: string;
  vetPhotoUrl: string;
  clinicName: string;
  medName: string;
  medImageUrl: string;
  quantite: number;
  unite: string;
  dateIso: string;
  dateFormatted: string;
  timeFormatted: string;
  statut: string;
  busy: boolean;
}

@Component({
  selector: 'app-vetpharma-vet-reservations',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="vet-res-page">

      <!-- ══════════════ 1. HERO BANNER ══════════════ -->
      <section class="vet-meds-banner">
        <div class="banner-left">
          <div class="capsule-circle-outline">
            <svg viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" width="28" height="28">
              <line x1="8.5" y1="15.5" x2="15.5" y2="8.5"/>
              <path d="M10.5 4.5l-6 6a5 5 0 0 0 7.07 7.07l6-6a5 5 0 0 0-7.07-7.07z"/>
            </svg>
          </div>
          <div class="banner-text">
            <h1 class="banner-title">Réservations de médicaments</h1>
            <p class="banner-subtitle">Gérez les réservations de médicaments des vétérinaires</p>
          </div>
        </div>

        <div class="banner-right">
          <img
            src="assets/images/vetpharma-bottles-hero.png"
            alt="Médicaments vétérinaires"
            class="bottles-hero-img"
            (error)="hideOnErr($event)"
          />
          <div class="banner-plus-deco" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="#059669" width="38" height="38">
              <path d="M19 10h-5V5a1 1 0 0 0-1-1h-2a1 1 0 0 0-1 1v5H5a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h5v5a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-5h5a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1z"/>
            </svg>
          </div>
        </div>
      </section>

      <!-- ══════════════ 2. MAIN WHITE CONTAINER ══════════════ -->
      <section class="main-container">

        <!-- Dynamic Filter Bar -->
        <div class="filters-bar">
          <div class="filters-label">
            <svg viewBox="0 0 24 24" fill="none" stroke="#0b3b2c" stroke-width="2" width="18" height="18">
              <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>
            </svg>
            <span>Filtres</span>
          </div>

          <div class="filter-controls">
            <!-- Tous les vétérinaires -->
            <select class="filter-select" [(ngModel)]="draftVet" (ngModelChange)="applyFilters()">
              <option value="">Tous les vétérinaires</option>
              @for (v of vetOptions(); track v) {
                <option [value]="v">{{ v }}</option>
              }
            </select>

            <!-- Tous les médicaments -->
            <select class="filter-select" [(ngModel)]="draftMed" (ngModelChange)="applyFilters()">
              <option value="">Tous les médicaments</option>
              @for (m of medOptions(); track m) {
                <option [value]="m">{{ m }}</option>
              }
            </select>

            <!-- Toutes les cliniques -->
            <select class="filter-select" [(ngModel)]="draftClinic" (ngModelChange)="applyFilters()">
              <option value="">Toutes les cliniques</option>
              @for (c of clinicOptions(); track c) {
                <option [value]="c">{{ c }}</option>
              }
            </select>

            <!-- Date -->
            <div class="date-input-wrap">
              <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="15" height="15">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                <line x1="16" y1="2" x2="16" y2="6"/>
                <line x1="8" y1="2" x2="8" y2="6"/>
                <line x1="3" y1="10" x2="21" y2="10"/>
              </svg>
              <input
                type="date"
                class="filter-date"
                [(ngModel)]="draftDate"
                (ngModelChange)="applyFilters()"
              />
            </div>
          </div>

          <div class="filter-buttons">
            <button type="button" class="btn-reset" (click)="resetFilters()">
              ⇄ Réinitialiser
            </button>
            <button type="button" class="btn-apply" (click)="applyFilters()">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" width="14" height="14">
                <circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
              </svg>
              Appliquer
            </button>
          </div>
        </div>

        <!-- View Switcher & Count -->
        <div class="toolbar-row">
          <div class="view-toggle">
            <button
              type="button"
              class="toggle-btn"
              [class.active]="viewMode() === 'list'"
              (click)="viewMode.set('list')"
            >
              ☰ Liste
            </button>
            <button
              type="button"
              class="toggle-btn"
              [class.active]="viewMode() === 'cards'"
              (click)="viewMode.set('cards')"
            >
              ⊞ Cartes
            </button>
          </div>

          <div class="count-pill">
            <span>☰ {{ filteredRows().length }} réservations trouvées</span>
          </div>
        </div>

        <!-- Reservations List / Grid -->
        @if (loading()) {
          <div class="state-box">
            <div class="spinner"></div>
            <span>Chargement des réservations...</span>
          </div>
        } @else if (loadError()) {
          <div class="state-box">
            <p>{{ loadError() }}</p>
          </div>
        } @else if (filteredRows().length === 0) {
          <div class="state-box">
            <p>Aucune réservation trouvée pour ces filtres.</p>
          </div>
        } @else {
          <div [class.rows-list]="viewMode() === 'list'" [class.cards-grid]="viewMode() === 'cards'">
            @for (row of filteredRows(); track row.key) {
              <div class="reservation-card" [class.grid-card]="viewMode() === 'cards'">

                <!-- Left: Vet Avatar + Name + Clinic -->
                <div class="vet-col">
                  <div class="vet-avatar-wrap">
                    @if (row.vetPhotoUrl) {
                      <img
                        [src]="row.vetPhotoUrl"
                        [alt]="row.vetName"
                        class="vet-avatar-img"
                        (error)="onVetErr($event)"
                      />
                    }
                    <span class="paw-badge">
                      <svg viewBox="0 0 24 24" fill="#ffffff" width="12" height="12">
                        <path d="M12 11c-1.8 0-3.3 1.5-3.3 3.8 0 2.3 1.5 4.2 3.3 4.2s3.3-1.9 3.3-4.2c0-2.3-1.5-3.8-3.3-3.8zM7 9.5C5.9 9.5 5 10.4 5 11.5S5.9 13.5 7 13.5s2-.9 2-2S8.1 9.5 7 9.5zm10 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/>
                      </svg>
                    </span>
                  </div>

                  <div class="vet-meta">
                    <div class="vet-name-row">
                      <span class="vet-name">{{ row.vetName }}</span>
                      <span class="verified-dot" title="Vétérinaire vérifié">✓</span>
                    </div>
                    <div class="vet-clinic">
                      <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="14" height="14">
                        <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                        <line x1="16" y1="2" x2="16" y2="6"/>
                        <line x1="8" y1="2" x2="8" y2="6"/>
                        <line x1="3" y1="10" x2="21" y2="10"/>
                      </svg>
                      <span>{{ row.clinicName }}</span>
                    </div>
                  </div>
                </div>

                @if (viewMode() === 'list') {
                  <div class="col-divider"></div>
                }

                <!-- Middle: Med Image + Name + Qty + Date + Time -->
                <div class="med-col">
                  <div class="med-thumb-wrap">
                    <img
                      [src]="row.medImageUrl"
                      [alt]="row.medName"
                      class="med-thumb-img"
                      (error)="onMedErr($event)"
                    />
                  </div>
                  <div class="med-meta">
                    <div class="med-name">{{ row.medName }}</div>
                    <div class="med-detail">
                      <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="13" height="13">
                        <line x1="8.5" y1="15.5" x2="15.5" y2="8.5"/>
                        <path d="M10.5 4.5l-6 6a5 5 0 0 0 7.07 7.07l6-6a5 5 0 0 0-7.07-7.07z"/>
                      </svg>
                      <span>Quantité : {{ row.quantite }} {{ row.unite }}</span>
                    </div>
                    <div class="med-detail">
                      <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="13" height="13">
                        <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                        <line x1="16" y1="2" x2="16" y2="6"/>
                        <line x1="8" y1="2" x2="8" y2="6"/>
                        <line x1="3" y1="10" x2="21" y2="10"/>
                      </svg>
                      <span>Demande le : {{ row.dateFormatted }}</span>
                    </div>
                    <div class="med-detail">
                      <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="13" height="13">
                        <circle cx="12" cy="12" r="9"/>
                        <polyline points="12 7 12 12 15 14"/>
                      </svg>
                      <span>{{ row.timeFormatted }}</span>
                    </div>
                  </div>
                </div>

                <!-- Right: Accepter / Refuser / Annuler -->
                <div class="actions-col">
                  <button
                    type="button"
                    class="btn-accept"
                    [disabled]="row.busy || row.statut !== 'EN_ATTENTE'"
                    (click)="accept(row)"
                  >
                    ✓ {{ row.statut === 'CONFIRMEE' ? 'Acceptée' : 'Accepter' }}
                  </button>
                  <button
                    type="button"
                    class="btn-refuse"
                    [disabled]="row.busy || row.statut !== 'EN_ATTENTE'"
                    (click)="refuse(row)"
                  >
                    ⛔ {{ row.statut === 'REFUSEE' ? 'Refusée' : 'Refuser' }}
                  </button>
                  <button
                    type="button"
                    class="btn-cancel"
                    [disabled]="row.busy || row.statut === 'ANNULEE' || row.statut === 'EXPIREE' || row.statut === 'REFUSEE'"
                    (click)="cancel(row)"
                  >
                    ✕ {{ row.statut === 'ANNULEE' ? 'Annulée' : 'Annuler' }}
                  </button>
                </div>

              </div>
            }
          </div>
        }

      </section>

      <!-- Toast -->
      @if (toastMsg()) {
        <div class="toast" [class.toast-error]="toastError()">
          {{ toastMsg() }}
        </div>
      }

    </div>
  `,
  styles: [`
    .vet-res-page {
      display: flex;
      flex-direction: column;
      gap: 18px;
      font-family: 'Plus Jakarta Sans', 'Inter', 'Segoe UI', sans-serif;
      color: #091e3a;
      padding-bottom: 24px;
    }

    /* ══════════ 1. HERO BANNER ══════════ */
    .vet-meds-banner {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-radius: 20px;
      min-height: 126px;
      padding: 18px 28px;
      background: linear-gradient(90deg, #059669 0%, #10b981 48%, #d1fae5 82%, #ecfdf5 100%);
      overflow: hidden;
      box-shadow: 0 4px 18px rgba(5, 150, 105, 0.12);
    }

    .banner-left {
      display: flex;
      align-items: center;
      gap: 18px;
      z-index: 2;
    }

    .capsule-circle-outline {
      width: 58px;
      height: 58px;
      border-radius: 50%;
      border: 2.5px solid rgba(255, 255, 255, 0.85);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .banner-title {
      font-size: 1.8rem;
      font-weight: 800;
      color: #ffffff;
      margin: 0 0 4px 0;
      letter-spacing: -0.3px;
    }

    .banner-subtitle {
      font-size: 0.92rem;
      color: rgba(255, 255, 255, 0.92);
      margin: 0;
      font-weight: 500;
    }

    .banner-right {
      display: flex;
      align-items: center;
      gap: 16px;
      z-index: 2;
    }

    .bottles-hero-img {
      height: 102px;
      width: auto;
      object-fit: contain;
    }

    .banner-plus-deco {
      opacity: 0.9;
    }

    /* ══════════ 2. MAIN CONTAINER ══════════ */
    .main-container {
      background: #ffffff;
      border-radius: 20px;
      padding: 18px 22px 22px 22px;
      box-shadow: 0 4px 20px rgba(15, 23, 42, 0.05);
      border: 1px solid #edf2f7;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    /* ── Filters Bar ── */
    .filters-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding-bottom: 14px;
      border-bottom: 1px solid #f1f5f9;
      flex-wrap: wrap;
    }

    .filters-label {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      font-size: 0.95rem;
      font-weight: 800;
      color: #0b3b2c;
    }

    .filter-controls {
      display: flex;
      align-items: center;
      gap: 10px;
      flex: 1;
      flex-wrap: wrap;
    }

    .filter-select {
      padding: 8px 14px;
      border: 1.5px solid #e2e8f0;
      border-radius: 9999px;
      background: #ffffff;
      font-size: 0.83rem;
      font-weight: 600;
      color: #334155;
      outline: none;
      cursor: pointer;
      min-width: 155px;
      &:focus { border-color: #059669; }
    }

    .date-input-wrap {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border: 1.5px solid #e2e8f0;
      border-radius: 9999px;
      background: #ffffff;
    }

    .filter-date {
      border: none;
      outline: none;
      font-size: 0.82rem;
      font-weight: 600;
      color: #334155;
      background: transparent;
      cursor: pointer;
    }

    .filter-buttons {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }

    .btn-reset {
      padding: 8px 16px;
      border-radius: 9999px;
      border: none;
      background: #064e3b;
      color: #ffffff;
      font-size: 0.82rem;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      &:hover { background: #047857; }
    }

    .btn-apply {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 8px 18px;
      border-radius: 9999px;
      border: none;
      background: #10b981;
      color: #ffffff;
      font-size: 0.82rem;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      &:hover { background: #059669; }
    }

    /* ── Toolbar Row ── */
    .toolbar-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }

    .view-toggle {
      display: inline-flex;
      background: #f1f5f9;
      border-radius: 9999px;
      padding: 3px;
      gap: 4px;
    }

    .toggle-btn {
      padding: 7px 16px;
      border-radius: 9999px;
      border: none;
      background: transparent;
      color: #475569;
      font-size: 0.84rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s;
      &.active {
        background: #059669;
        color: #ffffff;
      }
    }

    .count-pill {
      padding: 7px 16px;
      border-radius: 9999px;
      background: #e8f8f0;
      color: #065f46;
      font-size: 0.84rem;
      font-weight: 700;
    }

    /* ── Rows List & Cards Grid ── */
    .rows-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .cards-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
      gap: 14px;
    }

    .reservation-card {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 18px;
      padding: 16px 22px;
      border: 1px solid #eef2f7;
      border-radius: 16px;
      background: #ffffff;
      box-shadow: 0 2px 10px rgba(15, 23, 42, 0.03);
      transition: border-color 0.2s;
      &:hover { border-color: #bbf7d0; }

      &.grid-card {
        flex-direction: column;
        align-items: stretch;
      }
    }

    .vet-col {
      display: flex;
      align-items: center;
      gap: 14px;
      min-width: 240px;
    }

    .vet-avatar-wrap {
      position: relative;
      width: 68px;
      height: 68px;
      border-radius: 50%;
      background: #e8f8f0;
      border: 2px solid #d1fae5;
      flex-shrink: 0;
    }

    .vet-avatar-img {
      width: 100%;
      height: 100%;
      border-radius: 50%;
      object-fit: cover;
    }

    .paw-badge {
      position: absolute;
      right: -2px;
      bottom: -2px;
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: #059669;
      border: 2px solid #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .vet-meta {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .vet-name-row {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .vet-name {
      font-size: 1rem;
      font-weight: 800;
      color: #091e3a;
    }

    .verified-dot {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: #2563eb;
      color: #ffffff;
      font-size: 0.65rem;
      font-weight: 800;
    }

    .vet-clinic {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 0.82rem;
      color: #64748b;
    }

    .col-divider {
      width: 1px;
      height: 58px;
      background: #eef2f7;
    }

    .med-col {
      display: flex;
      align-items: center;
      gap: 16px;
      flex: 1;
      min-width: 240px;
    }

    .med-thumb-wrap {
      width: 68px;
      height: 52px;
      background: #f8fafc;
      border-radius: 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 4px;
      flex-shrink: 0;
    }

    .med-thumb-img {
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
    }

    .med-meta {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }

    .med-name {
      font-size: 1rem;
      font-weight: 800;
      color: #091e3a;
    }

    .med-detail {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 0.8rem;
      color: #475569;
    }

    .actions-col {
      display: flex;
      flex-direction: column;
      gap: 8px;
      flex-shrink: 0;
    }

    .btn-accept {
      width: 142px;
      padding: 8px 18px;
      border-radius: 9999px;
      border: none;
      background: linear-gradient(135deg, #059669, #047857);
      color: #ffffff;
      font-size: 0.86rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s;
      &:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(5, 150, 105, 0.28); }
      &:disabled { opacity: 0.55; cursor: not-allowed; }
    }

    .btn-cancel {
      width: 142px;
      padding: 8px 18px;
      border-radius: 9999px;
      border: 1.5px solid #fca5a5;
      background: #ffffff;
      color: #dc2626;
      font-size: 0.86rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s;
      &:hover:not(:disabled) { background: #fef2f2; }
      &:disabled { opacity: 0.55; cursor: not-allowed; }
    }

    .state-box {
      padding: 44px 20px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
      color: #64748b;
      font-size: 0.9rem;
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

    .toast {
      position: fixed;
      bottom: 24px;
      right: 24px;
      background: #059669;
      color: #ffffff;
      padding: 12px 20px;
      border-radius: 12px;
      font-size: 0.88rem;
      font-weight: 600;
      box-shadow: 0 10px 25px rgba(5, 150, 105, 0.25);
      z-index: 9999;
      &.toast-error { background: #dc2626; }
    }

    @media (max-width: 960px) {
      .banner-right { display: none; }
      .reservation-card { flex-wrap: wrap; }
      .col-divider { display: none; }
    }
  `]
})
export class VetPharmaVetReservationsComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly searchService = inject(SearchService);
  private readonly authService = inject(AuthService);

  loading = signal(true);
  loadError = signal('');
  allRows = signal<VetReservationRow[]>([]);
  viewMode = signal<'list' | 'cards'>('list');

  // Dynamic filter inputs & applied values
  draftVet = '';
  draftMed = '';
  draftClinic = '';
  draftDate = '';

  appliedVet = signal('');
  appliedMed = signal('');
  appliedClinic = signal('');
  appliedDate = signal('');

  toastMsg = signal('');
  toastError = signal(false);

  readonly vetOptions = computed(() => {
    const set = new Set<string>();
    this.allRows().forEach(r => { if (r.vetName) set.add(r.vetName); });
    return Array.from(set).sort();
  });

  readonly medOptions = computed(() => {
    const set = new Set<string>();
    this.allRows().forEach(r => { if (r.medName) set.add(r.medName); });
    return Array.from(set).sort();
  });

  readonly clinicOptions = computed(() => {
    const set = new Set<string>();
    this.allRows().forEach(r => { if (r.clinicName) set.add(r.clinicName); });
    return Array.from(set).sort();
  });

  readonly filteredRows = computed(() => {
    const q = (this.searchService.query() || '').toLowerCase().trim();
    const v = this.appliedVet();
    const m = this.appliedMed();
    const c = this.appliedClinic();
    const d = this.appliedDate();

    return this.allRows().filter(row => {
      if (q && !row.vetName.toLowerCase().includes(q) && !row.medName.toLowerCase().includes(q) && !row.clinicName.toLowerCase().includes(q)) {
        return false;
      }
      if (v && row.vetName !== v) return false;
      if (m && row.medName !== m) return false;
      if (c && row.clinicName !== c) return false;
      if (d && row.dateIso !== d) return false;
      return true;
    });
  });

  ngOnInit(): void {
    const headers = this.authHeaders();
    this.http.get<ReservationItem[]>('/api/v1/produits/reservations', { headers }).pipe(
      catchError(() => {
        this.loadError.set('Chargement impossible. Réessayez.');
        return of([] as ReservationItem[]);
      })
    ).subscribe(reservations => {
      const rows = reservations || [];

      // Identifiants réels des patients/vétérinaires présents dans les réservations (PostgreSQL)
      const patientIds = Array.from(new Set(
        rows.map(r => (r.patientId || '').trim()).filter(id => /^\d+$/.test(id))
      ));

      // Résolution des noms + avatars via auth-service (table utilisateurs)
      const profils$ = patientIds.length
        ? this.http.get<ProfilItem[]>(`/api/utilisateurs/profils?ids=${patientIds.join(',')}`, { headers })
            .pipe(catchError(() => of([] as ProfilItem[])))
        : of([] as ProfilItem[]);

      forkJoin({
        vets: this.http.get<VetItem[]>('/api/v1/vets', { headers }).pipe(catchError(() => of([] as VetItem[]))),
        profils: profils$
      }).subscribe(({ vets, profils }) => {
        const vetByEmail = new Map<string, VetItem>();
        const profilById = new Map<string, ProfilItem>();

        (vets || []).forEach(vet => {
          if (vet.email) vetByEmail.set(vet.email.toLowerCase(), vet);
        });
        (profils || []).forEach(p => {
          if (p.id !== null && p.id !== undefined) profilById.set(String(p.id), p);
        });

        const sourceList = rows.map((r) => {
          const patientKey = (r.patientId || '').trim();
          const profil = profilById.get(patientKey);
          const fullName = (profil?.nomComplet || `${profil?.prenom || ''} ${profil?.nom || ''}`).trim();
          const isVet = (profil?.role || '').toUpperCase() === 'VETERINAIRE';

          const vetName = fullName
            ? (isVet ? `Dr. ${fullName}` : fullName)
            : patientKey && patientKey !== 'guest' ? 'Vétérinaire' : '—';

          const matchedVet = profil?.email ? vetByEmail.get(profil.email.toLowerCase()) : undefined;
          const clinicName = matchedVet?.clinicName?.trim() || 'Clinique non renseignée';
          const isoSource = r.createdAt || r.expirationAt || '';

          return {
            key: `res-${r.reservationId}`,
            reservationId: r.reservationId,
            produitId: r.produitId,
            pharmacieId: r.pharmacieId,
            vetName,
            vetPhotoUrl: profil?.avatarUrl || matchedVet?.photoUrl || '',
            clinicName,
            medName: r.produitNom,
            medImageUrl: r.produitImageUrl || this.resolveMedImage(r.produitNom, r.produitCategorie),
            quantite: r.quantite,
            unite: r.produitUnite || '',
            dateIso: isoSource.slice(0, 10),
            dateFormatted: isoSource ? this.formatDate(isoSource) : '—',
            timeFormatted: isoSource ? this.formatTime(isoSource) : '—',
            statut: r.statut,
            busy: false
          } as VetReservationRow;
        });

        this.allRows.set(sourceList);
        this.loading.set(false);
      });
    });
  }

  applyFilters(): void {
    this.appliedVet.set(this.draftVet);
    this.appliedMed.set(this.draftMed);
    this.appliedClinic.set(this.draftClinic);
    this.appliedDate.set(this.draftDate);
  }

  resetFilters(): void {
    this.draftVet = '';
    this.draftMed = '';
    this.draftClinic = '';
    this.draftDate = '';
    this.applyFilters();
  }

  accept(row: VetReservationRow): void {
    row.busy = true;
    if (row.reservationId) {
      this.http.patch<any>(`/api/v1/produits/reservations/${row.reservationId}/confirm`, {}, { headers: this.authHeaders() })
        .pipe(catchError(() => {
          row.busy = false;
          this.toast('Erreur lors de la validation', true);
          return of(null);
        }))
        .subscribe(res => {
          row.busy = false;
          if (res) {
            row.statut = 'CONFIRMEE';
            this.allRows.set([...this.allRows()]);
            this.toast('Réservation acceptée', false);
          }
        });
    } else {
      this.http.post<any>('/api/v1/produits/reservations', {
        produitId: row.produitId,
        pharmacieId: row.pharmacieId,
        quantite: row.quantite,
        patientId: row.vetName
      }, { headers: this.authHeaders() }).pipe(catchError(() => {
        row.busy = false;
        this.toast('Erreur lors de la création de réservation', true);
        return of(null);
      })).subscribe(created => {
        if (created?.reservationId) {
          row.reservationId = created.reservationId;
          this.http.patch<any>(`/api/v1/produits/reservations/${created.reservationId}/confirm`, {}, { headers: this.authHeaders() })
            .pipe(catchError(() => of(null)))
            .subscribe(() => {
              row.busy = false;
              row.statut = 'CONFIRMEE';
              this.allRows.set([...this.allRows()]);
              this.toast('Réservation acceptée', false);
            });
        } else {
          row.busy = false;
        }
      });
    }
  }

  cancel(row: VetReservationRow): void {
    row.busy = true;
    if (row.reservationId) {
      this.http.patch<any>(`/api/v1/produits/reservations/${row.reservationId}/cancel`, {}, { headers: this.authHeaders() })
        .pipe(catchError(() => {
          row.busy = false;
          this.toast('Erreur lors de l\'annulation', true);
          return of(null);
        }))
        .subscribe(res => {
          row.busy = false;
          if (res) {
            row.statut = 'ANNULEE';
            this.allRows.set([...this.allRows()]);
            this.toast('Réservation annulée', false);
          }
        });
    } else {
      row.busy = false;
      row.statut = 'ANNULEE';
      this.allRows.set([...this.allRows()]);
      this.toast(`Réservation de "${row.medName}" annulée`, false);
    }
  }

  private authHeaders(): HttpHeaders {
    const token = this.authService.token();
    return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
  }

  private formatDate(iso: string): string {
    try {
      return new Date(iso).toLocaleDateString('fr-FR');
    } catch {
      return iso.slice(0, 10);
    }
  }

  private formatTime(iso: string): string {
    try {
      return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '—';
    }
  }

  private resolveMedImage(nom: string, categorie: string): string {
    const n = (nom || '').toLowerCase();
    const c = (categorie || '').toLowerCase();
    if (n.includes('amoxicilline')) return 'assets/images/med-amoxicilline.webp';
    if (n.includes('shampooing') || n.includes('douxo') || c.includes('hygiène')) return 'assets/images/med-shampooing.png';
    if (n.includes('doxycycline')) return 'assets/images/med-doxycycline.png';
    if (n.includes('ivermectine') || n.includes('frontline') || n.includes('nexgard')) return 'assets/images/med-ivermectine.png';
    if (n.includes('meloxicam') || c.includes('ains')) return 'assets/images/med-meloxicam.png';
    if (n.includes('praziquantel') || n.includes('milbemax')) return 'assets/images/med-praziquantel.png';
    return 'assets/images/tab-medications.png';
  }

  private toast(msg: string, isError: boolean): void {
    this.toastMsg.set(msg);
    this.toastError.set(isError);
    setTimeout(() => this.toastMsg.set(''), 3500);
  }

  onVetErr(e: Event): void {
    // L'image n'a pas pu être chargée : on vide l'emplacement (pas de photo par défaut)
    const img = e.target as HTMLImageElement;
    img.style.display = 'none';
    img.removeAttribute('src');
  }

  onMedErr(e: Event): void {
    (e.target as HTMLImageElement).src = 'assets/images/tab-medications.png';
  }

  hideOnErr(e: Event): void {
    (e.target as HTMLImageElement).style.display = 'none';
  }
}
