import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { catchError, forkJoin, of } from 'rxjs';
import { AuthService } from '../../services/auth.service';

interface ReservationItem {
  reservationId: number;
  produitId: number;
  produitNom: string;
  produitCategorie: string;
  produitUnite: string;
  prixUnitaire?: number | null;
  pharmacieId: number;
  pharmacieNom: string;
  quantite: number;
  patientId: string;
  animalId?: string | null;
  statut: string;
  expirationAt: string;
}

interface AnimalOption {
  id: number;
  name: string;
  photoUrl?: string | null;
}

interface CatalogueItem {
  stockId: number;
  produitId: number;
  nom: string;
  description: string;
  categorie: string;
  unite: string;
  pharmacieId: number;
  pharmacieNom: string;
  quantiteDispo: number;
  statut: string;
}

interface TempMedRow {
  key: string;
  reservationId: number | null;
  produitId: number;
  pharmacieId: number;
  pharmacieNom: string;
  nom: string;
  subtitle: string;
  animalName: string;
  animalPhotoUrl: string;
  quantite: number;
  unitPrice: number;
  prixDt: string;
  statut: string;
  imageUrl: string;
  busy: boolean;
}

@Component({
  selector: 'app-vetpharma-temp-reservation',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="temp-res-page">

      <!-- ══════════════ 1. HERO BANNER ══════════════ -->
      <section class="temp-banner">
        <div class="banner-bg" aria-hidden="true">
          <img
            src="assets/images/vetpharma-cat-banner-bg.webp"
            alt=""
            class="banner-bg-img"
            (error)="hideOnErr($event)"
          />
        </div>
        <div class="banner-green-overlay" aria-hidden="true"></div>

        <div class="banner-left">
          <div class="cal-clock-wrap">
            <img
              src="assets/images/calendar-clock-icon.png"
              alt="Réservation temporaire"
              class="cal-clock-img"
              (error)="hideOnErr($event)"
            />
          </div>
          <div class="banner-text">
            <h1 class="banner-title">Réservation temporaire</h1>
            <p class="banner-subtitle">Veuillez confirmer votre réservation pour la valider</p>
          </div>
        </div>

        <div class="banner-right">
          <img
            src="assets/images/vetpharma-cat-hero-pets.png"
            alt="Chien et chat"
            class="hero-pets-img"
            (error)="hideOnErr($event)"
          />
          <div class="banner-heart-deco" aria-hidden="true">
            <svg viewBox="0 0 64 58" fill="none" stroke="#059669" stroke-width="2.4" width="50" height="44">
              <path d="M32 52 C32 52 6 36 6 18 C6 9 13 3 21 3 C26.5 3 30.5 6 32 9.5 C33.5 6 37.5 3 43 3 C51 3 58 9 58 18 C58 36 32 52 32 52 Z"/>
            </svg>
          </div>
        </div>
      </section>

      <!-- ══════════════ 2. MAIN WHITE CARD ══════════════ -->
      <section class="temp-card">

        <!-- Top Summary Row -->
        <div class="summary-row">
          <!-- Left: Featured Reservation Summary -->
          <div class="summary-left">
            <div class="pet-avatar-box">
              @if (featuredRow()?.animalPhotoUrl) {
                <img
                  [src]="featuredRow()!.animalPhotoUrl"
                  [alt]="featuredRow()!.animalName"
                  class="pet-avatar-img"
                  (error)="onPetErr($event)"
                />
              }
            </div>
            <div class="summary-meta">
              <h2 class="summary-title">{{ featuredRow()?.animalName }}</h2>
              @if (featuredRow()?.nom) {
                <div class="summary-medication">{{ featuredRow()!.nom }}</div>
              }
              <div class="summary-pharma">
                <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="15" height="15">
                  <line x1="8.5" y1="15.5" x2="15.5" y2="8.5"></line>
                  <path d="M10.5 4.5l-6 6a5 5 0 0 0 7.07 7.07l6-6a5 5 0 0 0-7.07-7.07z"></path>
                </svg>
                <span>{{ featuredRow()?.pharmacieNom }}</span>
              </div>
              <div class="summary-price">{{ totalPriceDt() }}</div>
            </div>
          </div>

          <div class="summary-divider"></div>

          <!-- Right: 15-min Validity Box -->
          <div class="timer-box">
            <div class="timer-clock-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="28" height="28">
                <circle cx="12" cy="12" r="9"/>
                <polyline points="12 7 12 12 15 14"/>
              </svg>
            </div>
            <div class="timer-text">
              Votre réservation sera valable pendant <strong>15 minutes</strong> seulement.
            </div>
            <div class="hourglass-icon" aria-hidden="true">
              <svg viewBox="0 0 36 46" fill="none" width="36" height="44">
                <rect x="4" y="2" width="28" height="4" rx="2" fill="#0d9488"/>
                <rect x="4" y="40" width="28" height="4" rx="2" fill="#0d9488"/>
                <path d="M8 6C8 15 15 19 18 23C15 27 8 31 8 40H28C28 31 21 27 18 23C21 19 28 15 28 6H8Z" fill="#ccfbf1" stroke="#0d9488" stroke-width="2"/>
                <path d="M11 38C11 33 15 30 18 28C21 30 25 33 25 38H11Z" fill="#14b8a6"/>
              </svg>
            </div>
          </div>
        </div>

        <!-- Section Header: Liste des médicaments -->
        <div class="meds-section-header">
          <div class="capsule-badge-sm">
            <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" width="17" height="17">
              <line x1="8.5" y1="15.5" x2="15.5" y2="8.5"></line>
              <path d="M10.5 4.5l-6 6a5 5 0 0 0 7.07 7.07l6-6a5 5 0 0 0-7.07-7.07z"></path>
            </svg>
          </div>
          <h3>Liste des médicaments</h3>
        </div>

        <!-- Medications Rows -->
        @if (loading()) {
          <div class="state-box">
            <div class="spinner"></div>
            <span>Chargement des réservations depuis PostgreSQL...</span>
          </div>
        } @else if (rows().length === 0) {
          <div class="state-box">
            <p>Aucun médicament en attente de réservation.</p>
          </div>
        } @else {
          <div class="meds-list">
            @for (row of rows(); track row.key) {
              <div class="med-row">
                <!-- Thumbnail -->
                <div class="med-thumb-wrap">
                  <img
                    [src]="row.imageUrl"
                    [alt]="row.nom"
                    class="med-thumb"
                    (error)="onMedErr($event)"
                  />
                </div>

                <!-- Name + Category/Unit -->
                <div class="med-info">
                  <span class="med-name">{{ row.nom }}</span>
                  <span class="med-sub">{{ row.subtitle }}</span>
                </div>

                <!-- Quantité -->
                <div class="qty-wrap">
                  <span class="qty-label">Quantité :</span>
                  <select class="qty-select" [(ngModel)]="row.quantite">
                    <option [ngValue]="1">1</option>
                    <option [ngValue]="2">2</option>
                    <option [ngValue]="3">3</option>
                    <option [ngValue]="4">4</option>
                    <option [ngValue]="5">5</option>
                  </select>
                </div>

                <!-- Statut + Actions -->
                <div class="row-actions">
                  <span class="status-badge" [class]="badgeClass(row.statut)">
                    {{ statutLabel(row.statut) }}
                  </span>
                  @if (row.statut === 'EN_ATTENTE') {
                    <button
                      type="button"
                      class="btn-row-confirm"
                      [disabled]="row.busy"
                      (click)="confirmRow(row)"
                    >
                      ✓ Confirmer
                    </button>
                    <button
                      type="button"
                      class="btn-row-cancel"
                      [disabled]="row.busy"
                      (click)="cancelRow(row)"
                    >
                      ✕ Annuler
                    </button>
                  } @else if (row.statut === 'CONFIRMEE') {
                    <button
                      type="button"
                      class="btn-row-cancel"
                      [disabled]="row.busy"
                      (click)="cancelRow(row)"
                    >
                      ✕ Annuler
                    </button>
                  }
                </div>
              </div>
            }
          </div>
        }

        <!-- Bottom Action Bar -->
        <div class="bottom-bar">
          <button type="button" class="btn-back" (click)="goBack()">
            ← Retour
          </button>

          <div class="confirm-all-wrap">
            <span class="ray left" aria-hidden="true"></span>
            <button
              type="button"
              class="btn-confirm-all"
              [disabled]="confirmingAll() || rows().length === 0"
              (click)="confirmAll()"
            >
              ✓ {{ confirmingAll() ? 'Confirmation en cours...' : 'Confirmer la réservation' }}
            </button>
            <span class="ray right" aria-hidden="true"></span>
          </div>
        </div>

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
    .temp-res-page {
      display: flex;
      flex-direction: column;
      gap: 18px;
      font-family: 'Plus Jakarta Sans', 'Inter', 'Segoe UI', sans-serif;
      color: #091e3a;
      padding-bottom: 24px;
    }

    /* ══════════ 1. HERO BANNER ══════════ */
    .temp-banner {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-radius: 20px;
      min-height: 126px;
      padding: 18px 30px;
      background: linear-gradient(120deg, #059669 0%, #34d399 55%, #b5edd7 100%);
      overflow: hidden;
      box-shadow: 0 4px 18px rgba(5, 150, 105, 0.12);
    }

    .banner-bg {
      position: absolute;
      inset: 0;
      z-index: 0;
      pointer-events: none;
    }

    .banner-bg-img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      opacity: 0.85;
    }

    .banner-green-overlay {
      position: absolute;
      inset: 0;
      z-index: 1;
      background: linear-gradient(90deg, rgba(5, 150, 105, 0.94) 0%, rgba(16, 185, 129, 0.82) 48%, rgba(16, 185, 129, 0) 74%);
      pointer-events: none;
    }

    .banner-left {
      position: relative;
      z-index: 2;
      display: flex;
      align-items: center;
      gap: 18px;
    }

    .cal-clock-wrap {
      width: 58px;
      height: 58px;
      background: rgba(255, 255, 255, 0.16);
      border-radius: 16px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .cal-clock-img {
      width: 44px;
      height: 44px;
      object-fit: contain;
    }

    .banner-title {
      font-size: 1.85rem;
      font-weight: 800;
      color: #ffffff;
      margin: 0 0 4px 0;
      letter-spacing: -0.3px;
    }

    .banner-subtitle {
      font-size: 0.94rem;
      color: rgba(255, 255, 255, 0.92);
      margin: 0;
      font-weight: 500;
    }

    .banner-right {
      position: relative;
      z-index: 2;
      display: flex;
      align-items: flex-end;
      gap: 14px;
      height: 108px;
    }

    .hero-pets-img {
      height: 120px;
      width: auto;
      object-fit: contain;
      margin-bottom: -18px;
    }

    .banner-heart-deco {
      align-self: center;
      opacity: 0.9;
    }

    /* ══════════ 2. MAIN CARD ══════════ */
    .temp-card {
      background: #ffffff;
      border-radius: 20px;
      padding: 22px 26px 24px 26px;
      box-shadow: 0 4px 20px rgba(15, 23, 42, 0.05);
      border: 1px solid #edf2f7;
      display: flex;
      flex-direction: column;
      gap: 18px;
    }

    .summary-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 24px;
      flex-wrap: wrap;
    }

    .summary-left {
      display: flex;
      align-items: center;
      gap: 18px;
      flex: 1;
      min-width: 260px;
    }

    .pet-avatar-box {
      width: 78px;
      height: 78px;
      border-radius: 16px;
      background: #e8f8f0;
      overflow: hidden;
      flex-shrink: 0;
      border: 2px solid #d1fae5;
    }

    .pet-avatar-img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .summary-meta {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .summary-title {
      font-size: 1.25rem;
      font-weight: 800;
      color: #091e3a;
      margin: 0;
    }

    .summary-medication {
      font-size: 0.82rem;
      font-weight: 600;
      color: #64748b;
    }

    .summary-pharma {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 0.88rem;
      color: #475569;
      font-weight: 500;
    }

    .summary-price {
      font-size: 1.35rem;
      font-weight: 800;
      color: #059669;
      margin-top: 2px;
    }

    .summary-divider {
      width: 1px;
      height: 68px;
      background: #e2e8f0;
    }

    .timer-box {
      display: flex;
      align-items: center;
      gap: 14px;
      background: #e8f8f0;
      border-radius: 16px;
      padding: 14px 20px;
      max-width: 390px;
      flex: 1;
    }

    .timer-clock-icon {
      width: 44px;
      height: 44px;
      border-radius: 50%;
      background: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .timer-text {
      font-size: 0.86rem;
      color: #0b3b2c;
      line-height: 1.4;
      flex: 1;
    }

    .hourglass-icon {
      flex-shrink: 0;
    }

    /* ── Liste des médicaments header ── */
    .meds-section-header {
      display: flex;
      align-items: center;
      gap: 10px;
      background: #f0fdf9;
      border-radius: 12px;
      padding: 10px 16px;
      h3 {
        margin: 0;
        font-size: 1rem;
        font-weight: 800;
        color: #091e3a;
      }
    }

    .capsule-badge-sm {
      width: 30px;
      height: 30px;
      border-radius: 50%;
      background: #dcfce7;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    /* ── Medications rows ── */
    .meds-list {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .med-row {
      display: flex;
      align-items: center;
      gap: 18px;
      padding: 12px 18px;
      border: 1px solid #eef2f7;
      border-radius: 14px;
      background: #ffffff;
      transition: border-color 0.2s;
      &:hover { border-color: #bbf7d0; }
    }

    .med-thumb-wrap {
      width: 54px;
      height: 42px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .med-thumb {
      max-width: 54px;
      max-height: 42px;
      object-fit: contain;
    }

    .med-info {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .med-name {
      font-size: 0.96rem;
      font-weight: 800;
      color: #091e3a;
    }

    .med-sub {
      font-size: 0.8rem;
      color: #64748b;
    }

    .qty-wrap {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }

    .qty-label {
      font-size: 0.84rem;
      color: #475569;
      font-weight: 600;
    }

    .qty-select {
      padding: 6px 12px;
      border: 1.5px solid #e2e8f0;
      border-radius: 9999px;
      font-size: 0.86rem;
      font-weight: 700;
      color: #091e3a;
      background: #ffffff;
      outline: none;
      cursor: pointer;
    }

    .row-actions {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      flex-shrink: 0;
    }

    .status-badge {
      display: inline-flex;
      align-items: center;
      padding: 6px 14px;
      border-radius: 9999px;
      font-size: 0.8rem;
      font-weight: 700;
      white-space: nowrap;
      background: #f1f5f9;
      color: #475569;
      &.badge-pending { background: #fef3c7; color: #b45309; }
      &.badge-confirmed { background: #dcfce7; color: #15803d; }
      &.badge-refused { background: #fee2e2; color: #b91c1c; }
      &.badge-expired { background: #e2e8f0; color: #475569; }
      &.badge-cancelled { background: #f1f5f9; color: #64748b; }
    }

    .btn-row-confirm {
      padding: 8px 18px;
      border-radius: 9999px;
      border: none;
      background: #059669;
      color: #ffffff;
      font-size: 0.84rem;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      transition: all 0.2s;
      &:hover:not(:disabled) { background: #047857; }
      &:disabled { opacity: 0.6; cursor: not-allowed; }
    }

    .btn-row-cancel {
      padding: 8px 18px;
      border-radius: 9999px;
      border: none;
      background: #fee2e2;
      color: #dc2626;
      font-size: 0.84rem;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      transition: all 0.2s;
      &:hover:not(:disabled) { background: #fecaca; }
      &:disabled { opacity: 0.6; cursor: not-allowed; }
    }

    /* ── Bottom Bar ── */
    .bottom-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-top: 8px;
      flex-wrap: wrap;
      gap: 14px;
    }

    .btn-back {
      padding: 10px 22px;
      border-radius: 9999px;
      border: 1.5px solid #cbd5e1;
      background: #ffffff;
      color: #0b3b2c;
      font-size: 0.9rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s;
      &:hover { background: #f8fafc; border-color: #059669; }
    }

    .confirm-all-wrap {
      display: flex;
      align-items: center;
      gap: 12px;
      margin: 0 auto;
    }

    .btn-confirm-all {
      padding: 13px 36px;
      border-radius: 9999px;
      border: none;
      background: linear-gradient(135deg, #059669, #047857);
      color: #ffffff;
      font-size: 1rem;
      font-weight: 800;
      cursor: pointer;
      box-shadow: 0 8px 20px rgba(5, 150, 105, 0.28);
      transition: all 0.2s ease;
      &:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 10px 24px rgba(5, 150, 105, 0.36); }
      &:disabled { opacity: 0.6; cursor: not-allowed; }
    }

    .state-box {
      padding: 40px 20px;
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

    @media (max-width: 900px) {
      .summary-divider { display: none; }
      .banner-right { display: none; }
      .med-row { flex-wrap: wrap; }
    }
  `]
})
export class VetPharmaTempReservationComponent implements OnInit, OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  loading = signal(true);
  rows = signal<TempMedRow[]>([]);
  confirmingAll = signal(false);

  toastMsg = signal('');
  toastError = signal(false);

  /** Rafraîchissement automatique du suivi (les statuts changent côté pharmacie). */
  private refreshTimer?: ReturnType<typeof setInterval>;

  readonly featuredRow = computed(() => this.rows()[0] || null);

  readonly totalPriceDt = computed(() => {
    const priced = this.rows().filter(r =>
      r.statut !== 'ANNULEE' && r.statut !== 'REFUSEE' && r.statut !== 'EXPIREE' && r.unitPrice > 0);
    if (priced.length === 0) return '';
    const sum = priced.reduce((acc, r) => acc + r.unitPrice * r.quantite, 0);
    return `${sum.toFixed(3)} DT`;
  });

  ngOnInit(): void {
    this.loadData();
    this.refreshTimer = setInterval(() => this.loadData(true), 30_000);
  }

  ngOnDestroy(): void {
    if (this.refreshTimer) clearInterval(this.refreshTimer);
  }

  loadData(silent = false): void {
    if (!silent) this.loading.set(true);
    const user = this.auth.currentUser();
    const token = this.auth.token();
    const headers = token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
    const patientFilter = [user?.id != null ? String(user.id) : '', user?.email || '']
      .filter(Boolean)
      .join(',');
    const reservationsUrl = patientFilter
      ? `/api/v1/produits/reservations?patientId=${encodeURIComponent(patientFilter)}`
      : '/api/v1/produits/reservations';

    forkJoin({
      reservations: patientFilter
        ? this.http.get<ReservationItem[]>(reservationsUrl, { headers }).pipe(catchError(() => of([])))
        : of([]),
      animals: this.http.get<AnimalOption[]>('/api/v1/animals/my-pets', { headers }).pipe(catchError(() => of([])))
    }).subscribe(({ reservations, animals }) => {
      const previous = new Map(this.rows().map(r => [r.key, r.busy]));
      const animalById = new Map<number, AnimalOption>(
        animals.map(animal => [animal.id, animal] as const)
      );
      const mapped: TempMedRow[] = reservations.map(r => ({
        key: `res-${r.reservationId}`,
        reservationId: r.reservationId,
        produitId: r.produitId,
        pharmacieId: r.pharmacieId,
        pharmacieNom: r.pharmacieNom,
        nom: r.produitNom,
        subtitle: `${r.produitCategorie} • ${r.produitUnite}`,
        animalName: animalById.get(Number(r.animalId))?.name || '',
        animalPhotoUrl: animalById.get(Number(r.animalId))?.photoUrl || '',
        quantite: r.quantite,
        unitPrice: Number(r.prixUnitaire || 0),
        prixDt: r.prixUnitaire == null ? '' : `${Number(r.prixUnitaire).toFixed(2)} DT`,
        statut: r.statut,
        imageUrl: this.resolveImage(r.produitNom, r.produitCategorie),
        busy: previous.get(`res-${r.reservationId}`) ?? false
      }));
      this.rows.set(mapped);
      this.loading.set(false);
    });
  }

  confirmRow(row: TempMedRow): void {
    row.busy = true;
    if (row.reservationId) {
      this.http.patch<any>(`/api/v1/produits/reservations/${row.reservationId}/confirm`, {})
        .pipe(catchError(() => {
          row.busy = false;
          this.toast('Erreur lors de la confirmation', true);
          return of(null);
        }))
        .subscribe(res => {
          row.busy = false;
          if (res) {
            row.statut = 'CONFIRMEE';
            this.rows.set([...this.rows()]);
            this.toast(`Réservation #${row.reservationId} (${row.nom}) confirmée !`, false);
            this.loadData(true);
          }
        });
    } else {
      const user = this.auth.currentUser();
      const patientId = user?.id != null ? String(user.id) : this.auth.userEmail();
      if (!patientId) {
        row.busy = false;
        this.toast('Connectez-vous pour confirmer la réservation', true);
        return;
      }
      this.http.post<any>('/api/v1/produits/reservations', {
        produitId: row.produitId,
        pharmacieId: row.pharmacieId,
        quantite: row.quantite,
        patientId
      }).pipe(catchError(() => {
        row.busy = false;
        this.toast('Erreur lors de la réservation', true);
        return of(null);
      })).subscribe(created => {
        if (created?.reservationId) {
          row.reservationId = created.reservationId;
          this.http.patch<any>(`/api/v1/produits/reservations/${created.reservationId}/confirm`, {})
            .pipe(catchError(() => of(null)))
            .subscribe(() => {
              row.busy = false;
              row.statut = 'CONFIRMEE';
              this.rows.set([...this.rows()]);
              this.toast(`Réservation #${created.reservationId} (${row.nom}) confirmée !`, false);
            });
        } else {
          row.busy = false;
        }
      });
    }
  }

  cancelRow(row: TempMedRow): void {
    row.busy = true;
    if (row.reservationId) {
      this.http.patch<any>(`/api/v1/produits/reservations/${row.reservationId}/cancel`, {})
        .pipe(catchError(() => {
          row.busy = false;
          this.toast('Erreur lors de l\'annulation', true);
          return of(null);
        }))
        .subscribe(res => {
          row.busy = false;
          if (res) {
            row.statut = 'ANNULEE';
            this.rows.set([...this.rows()]);
            this.toast(`Réservation #${row.reservationId} annulée`, false);
            this.loadData(true);
          }
        });
    } else {
      row.busy = false;
      row.statut = 'ANNULEE';
      this.rows.set([...this.rows()]);
      this.toast(`"${row.nom}" retiré de la sélection`, false);
    }
  }

  confirmAll(): void {
    const active = this.rows().filter(r => r.statut === 'EN_ATTENTE');
    if (active.length === 0) {
      this.toast('Toutes les réservations ont déjà été traitées', false);
      return;
    }
    this.confirmingAll.set(true);
    active.forEach(r => this.confirmRow(r));
    setTimeout(() => this.confirmingAll.set(false), 800);
  }

  goBack(): void {
    this.router.navigate(['/vetpharma']);
  }

  /** Libellé français du statut de réservation. */
  statutLabel(statut: string): string {
    switch (statut) {
      case 'EN_ATTENTE': return 'En attente';
      case 'CONFIRMEE':  return 'Confirmée';
      case 'REFUSEE':    return 'Refusée';
      case 'EXPIREE':    return 'Expirée';
      case 'ANNULEE':    return 'Annulée';
      default:           return statut;
    }
  }

  /** Classe CSS du badge de statut. */
  badgeClass(statut: string): string {
    switch (statut) {
      case 'EN_ATTENTE': return 'badge-pending';
      case 'CONFIRMEE':  return 'badge-confirmed';
      case 'REFUSEE':    return 'badge-refused';
      case 'EXPIREE':    return 'badge-expired';
      case 'ANNULEE':    return 'badge-cancelled';
      default:           return '';
    }
  }

  private resolveImage(nom: string, categorie: string): string {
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

  onPetErr(e: Event): void {
    (e.target as HTMLImageElement).style.display = 'none';
  }

  onMedErr(e: Event): void {
    (e.target as HTMLImageElement).src = 'assets/images/tab-medications.png';
  }

  hideOnErr(e: Event): void {
    (e.target as HTMLImageElement).style.display = 'none';
  }
}
