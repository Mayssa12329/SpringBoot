import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { catchError, of } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { SearchService } from '../../services/search.service';
import { PetPassService } from '../../services/petpass.service';

interface CatalogueItem {
  stockId: number;
  produitId: number;
  nom: string;
  description: string;
  categorie: string;
  unite: string;
  prix: number | null;
  pharmacieId: number;
  pharmacieNom: string;
  pharmacieAdresse: string;
  pharmacieVille: string;
  pharmacieTelephone: string;
  quantiteDispo: number;
  statut: string;
}

interface ReservationResp {
  reservationId: number;
  statut: string;
  expirationAt: string;
}

interface ReserveRow {
  key: string;
  stockId: number;
  produitId: number;
  produitNom: string;
  pharmacieId: number;
  pharmacieNom: string;
  quantiteDispo: number;
  statut: 'DISPONIBLE' | 'FAIBLE' | 'RUPTURE';
  prixDt: string;
  iconStyle: 'green-cross' | 'blue-heart' | 'blue-paw';
  reserving: boolean;
}

@Component({
  selector: 'app-vetpharma-reserve',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="reserve-page">

      <!-- ══════════════ 1. HERO BANNER ══════════════ -->
      <section class="pharma-banner">
        <div class="banner-bg" aria-hidden="true">
          <img
            src="assets/images/vetpharma-cat-banner-bg.webp"
            alt=""
            class="banner-bg-img"
            (error)="hideOnErr($event)"
          />
        </div>

        <div class="banner-left">
          <div class="paw-plus-wrap">
            <img
              src="assets/images/vetpharma-paw-plus.png"
              alt="VetPharma"
              class="paw-plus-img"
              (error)="hideOnErr($event)"
            />
          </div>
          <div class="banner-text">
            <h1 class="banner-title">VetPharma</h1>
            <p class="banner-subtitle">
              Des médicaments de qualité pour vos animaux
              <svg class="inline-heart" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="16" height="16">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
              </svg>
            </p>
          </div>
        </div>

        <div class="banner-right">
          <img
            src="assets/images/vetpharma-cat-hero-pets.png"
            alt="Chien et chat"
            class="hero-pets-img"
            (error)="hideOnErr($event)"
          />
          <div class="banner-shield-deco" aria-hidden="true">
            <svg viewBox="0 0 48 54" fill="none" width="52" height="58">
              <path d="M24 3L6 10v14c0 12.5 7.7 24 18 27 10.3-3 18-14.5 18-27V10L24 3z" fill="rgba(255,255,255,0.75)" stroke="#059669" stroke-width="2.5"/>
              <line x1="24" y1="18" x2="24" y2="34" stroke="#059669" stroke-width="3.5" stroke-linecap="round"/>
              <line x1="16" y1="26" x2="32" y2="26" stroke="#059669" stroke-width="3.5" stroke-linecap="round"/>
            </svg>
          </div>
        </div>
      </section>

      <!-- ══════════════ 1bis. SÉLECTION DU PRODUIT / ANIMAL / QUANTITÉ ══════════════ -->
      <section class="selection-card">
        <div class="select-field">
          <label for="vp-produit">Produit</label>
          <select
            id="vp-produit"
            [ngModel]="selectedProduitId()"
            (ngModelChange)="selectedProduitId.set($event)"
          >
            <option value="">Tous les produits</option>
            @for (p of produitsDisponibles(); track p.id) {
              <option [value]="p.id">{{ p.nom }}</option>
            }
          </select>
        </div>

        <div class="select-field">
          <label for="vp-animal">Animal concerné</label>
          <select
            id="vp-animal"
            [ngModel]="selectedAnimalId()"
            (ngModelChange)="selectedAnimalId.set($event)"
          >
            <option value="">Sélectionner un animal</option>
            @for (a of ownerAnimals(); track a.id) {
              <option [value]="a.id">{{ a.name }}</option>
            }
          </select>
        </div>

        <div class="select-field qty">
          <label for="vp-qte">Quantité</label>
          <input
            id="vp-qte"
            type="number"
            min="1"
            [ngModel]="quantite()"
            (ngModelChange)="quantite.set($event ? +$event : 1)"
          />
        </div>
      </section>

      <!-- ══════════════ 2. PHARMACIE CARD ══════════════ -->
      <section class="pharmacie-card">

        <!-- Card Header -->
        <div class="card-header">
          <div class="capsule-circle">
            <img
              src="assets/images/vetpharma-capsule-icon.webp"
              alt="Pharmacie"
              class="capsule-img"
              (error)="hideOnErr($event)"
            />
          </div>
          <h2>Pharmacie</h2>
        </div>

        <!-- Table -->
        @if (loading()) {
          <div class="state-box">
            <div class="spinner"></div>
            <span>Chargement des pharmacies depuis PostgreSQL...</span>
          </div>
        } @else if (filteredRows().length === 0) {
          <div class="state-box">
            <p>Aucune pharmacie disponible pour ce médicament.</p>
          </div>
        } @else {
          <div class="table-scroll">
            <table class="reserve-table">
              <thead>
                <tr>
                  <th>
                    <span class="th-inner">
                      <svg viewBox="0 0 24 24" fill="none" stroke="#0b3b2c" stroke-width="2" width="16" height="16">
                        <path d="M3 9l2-4h14l2 4v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9z"/>
                        <line x1="9" y1="21" x2="9" y2="13"/>
                        <line x1="15" y1="21" x2="15" y2="13"/>
                        <line x1="9" y1="13" x2="15" y2="13"/>
                      </svg>
                      Pharmacie
                    </span>
                  </th>
                  <th class="center">
                    <span class="th-inner center">
                      <svg viewBox="0 0 24 24" fill="#059669" width="16" height="16">
                        <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
                      </svg>
                      Disponibilité
                    </span>
                  </th>
                  <th class="center">
                    <span class="th-inner center">
                      <svg viewBox="0 0 24 24" fill="#0b3b2c" width="15" height="15">
                        <path d="M21.41 11.58l-9-9C12.05 2.22 11.55 2 11 2H4c-1.1 0-2 .9-2 2v7c0 .55.22 1.05.59 1.42l9 9c.36.36.86.58 1.41.58.55 0 1.05-.22 1.41-.59l7-7c.37-.36.59-.86.59-1.41 0-.55-.23-1.06-.59-1.42zM5.5 7C4.67 7 4 6.33 4 5.5S4.67 4 5.5 4 7 4.67 7 5.5 6.33 7 5.5 7z"/>
                      </svg>
                      Prix (DT)
                    </span>
                  </th>
                  <th class="center">
                    <span class="th-inner center">
                      <svg viewBox="0 0 24 24" fill="#059669" width="15" height="15">
                        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
                      </svg>
                      Action
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody>
                @for (row of filteredRows(); track row.key) {
                  <tr>
                    <!-- Pharmacie -->
                    <td>
                      <div class="pharma-cell">
                        <div class="pharma-icon-wrap">
                          @if (row.iconStyle === 'green-cross') {
                            <svg viewBox="0 0 24 24" fill="#059669" width="28" height="28">
                              <path d="M19 8h-3V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v3H5a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h3v3a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2v-3h3a2 2 0 0 0 2-2v-4a2 2 0 0 0-2-2z"/>
                            </svg>
                          } @else if (row.iconStyle === 'blue-heart') {
                            <svg viewBox="0 0 24 24" fill="#0284c7" width="28" height="28">
                              <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
                            </svg>
                          } @else {
                            <svg viewBox="0 0 24 24" fill="#1d4ed8" width="28" height="28">
                              <path d="M12 11c-1.8 0-3.3 1.5-3.3 3.8 0 2.3 1.5 4.2 3.3 4.2s3.3-1.9 3.3-4.2c0-2.3-1.5-3.8-3.3-3.8zM7 9.5C5.9 9.5 5 10.4 5 11.5S5.9 13.5 7 13.5s2-.9 2-2S8.1 9.5 7 9.5zm10 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zM4.5 14C3.7 14 3 14.7 3 15.5S3.7 17 4.5 17 6 16.3 6 15.5 5.3 14 4.5 14zm15 0c-.8 0-1.5.7-1.5 1.5s.7 1.5 1.5 1.5 1.5-.7 1.5-1.5-.7-1.5-1.5-1.5z"/>
                            </svg>
                          }
                        </div>
                        <div class="pharma-labels">
                          <span class="pharma-name">{{ row.pharmacieNom }}</span>
                          <span class="pharma-produit">{{ row.produitNom }}</span>
                        </div>
                      </div>
                    </td>

                    <!-- Disponibilité -->
                    <td class="center">
                      @if (row.statut === 'DISPONIBLE') {
                        <span class="status-pill ok">✓ En stock</span>
                      } @else if (row.statut === 'FAIBLE') {
                        <span class="status-pill warn">⚠ Stock limité</span>
                      } @else {
                        <span class="status-pill danger">✕ Rupture</span>
                      }
                    </td>

                    <!-- Prix (DT) -->
                    <td class="center">
                      <span class="price-bold">{{ row.prixDt }}</span>
                    </td>

                    <!-- Action -->
                    <td class="center">
                      <button
                        type="button"
                        class="btn-reserve"
                        [disabled]="row.statut === 'RUPTURE' || row.reserving"
                        (click)="reserve(row)"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15">
                          <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                          <line x1="16" y1="2" x2="16" y2="6"/>
                          <line x1="8" y1="2" x2="8" y2="6"/>
                          <line x1="3" y1="10" x2="21" y2="10"/>
                        </svg>
                        <span>{{ row.reserving ? 'En cours...' : 'Réserver  ›' }}</span>
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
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
    .reserve-page {
      display: flex;
      flex-direction: column;
      gap: 18px;
      font-family: 'Plus Jakarta Sans', 'Inter', 'Segoe UI', sans-serif;
      color: #091e3a;
      padding-bottom: 24px;
    }

    /* ══════════ 1. HERO BANNER ══════════ */
    .pharma-banner {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-radius: 28px;
      min-height: 200px;
      padding: 38px 44px;
      background: linear-gradient(120deg, #e8faf2 0%, #c6f3e0 60%, #b5edd7 100%);
      overflow: hidden;
      box-shadow: 0 4px 18px rgba(5, 150, 105, 0.08);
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
      opacity: 0.9;
    }

    .banner-left {
      position: relative;
      z-index: 2;
      display: flex;
      align-items: center;
      gap: 18px;
    }

    .paw-plus-wrap {
      width: 64px;
      height: 64px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .paw-plus-img {
      width: 64px;
      height: 64px;
      object-fit: contain;
    }

    .banner-title {
      font-size: 1.95rem;
      font-weight: 800;
      color: #0b3b2c;
      margin: 0 0 4px 0;
      letter-spacing: -0.4px;
    }

    .banner-subtitle {
      font-size: 0.95rem;
      color: #334155;
      margin: 0;
      font-weight: 500;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .banner-right {
      position: relative;
      z-index: 2;
      display: flex;
      align-items: flex-end;
      gap: 14px;
      height: 112px;
    }

    .hero-pets-img {
      height: 126px;
      width: auto;
      object-fit: contain;
      margin-bottom: -20px;
    }

    .banner-shield-deco {
      align-self: center;
    }

    /* ══════════ 1bis. SÉLECTION ══════════ */
    .selection-card {
      background: #ffffff;
      border-radius: 20px;
      padding: 18px 24px;
      box-shadow: 0 4px 20px rgba(15, 23, 42, 0.05);
      border: 1px solid #edf2f7;
      display: flex;
      flex-wrap: wrap;
      gap: 18px;
    }

    .select-field {
      display: flex;
      flex-direction: column;
      gap: 6px;
      flex: 1 1 200px;
      min-width: 180px;

      label {
        font-size: 0.8rem;
        font-weight: 700;
        color: #0b3b2c;
      }

      select, input {
        padding: 10px 12px;
        border-radius: 12px;
        border: 1px solid #d7e6df;
        background: #f7fdfa;
        font-size: 0.9rem;
        font-family: inherit;
        color: #091e3a;
        &:focus {
          outline: 2px solid rgba(5, 150, 105, 0.3);
          border-color: #059669;
        }
      }

      &.qty {
        flex: 0 1 140px;
        min-width: 120px;
      }
    }

    /* ══════════ 2. PHARMACIE CARD ══════════ */
    .pharmacie-card {
      background: #ffffff;
      border-radius: 20px;
      padding: 20px 24px 22px 24px;
      box-shadow: 0 4px 20px rgba(15, 23, 42, 0.05);
      border: 1px solid #edf2f7;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .card-header {
      display: flex;
      align-items: center;
      gap: 12px;
      h2 {
        margin: 0;
        font-size: 1.3rem;
        font-weight: 800;
        color: #0b3b2c;
      }
    }

    .capsule-circle {
      width: 42px;
      height: 42px;
      border-radius: 50%;
      background: #e8f8f0;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .capsule-img {
      width: 24px;
      height: 24px;
      object-fit: contain;
    }

    .table-scroll {
      overflow-x: auto;
    }

    .reserve-table {
      width: 100%;
      border-collapse: collapse;

      thead tr {
        background: #e6f9f1;
      }

      th {
        padding: 13px 18px;
        font-size: 0.88rem;
        font-weight: 700;
        color: #0b3b2c;
        text-align: left;
        &:first-child { border-radius: 12px 0 0 12px; }
        &:last-child { border-radius: 0 12px 12px 0; }
        &.center { text-align: center; }
      }

      td {
        padding: 16px 18px;
        border-bottom: 1px solid #f1f5f9;
        vertical-align: middle;
        &.center { text-align: center; }
      }

      tbody tr:last-child td {
        border-bottom: none;
      }
    }

    .th-inner {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      &.center { justify-content: center; }
    }

    .pharma-cell {
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .pharma-icon-wrap {
      width: 40px;
      height: 40px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .pharma-name {
      font-size: 0.96rem;
      font-weight: 700;
      color: #091e3a;
    }

    .pharma-labels {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .pharma-produit {
      font-size: 0.78rem;
      font-weight: 600;
      color: #64748b;
    }

    .status-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 6px 14px;
      border-radius: 9999px;
      font-size: 0.82rem;
      font-weight: 700;
      white-space: nowrap;
      &.ok { background: #dcfce7; color: #15803d; }
      &.warn { background: #fef3c7; color: #b45309; }
      &.danger { background: #fee2e2; color: #b91c1c; }
    }

    .price-bold {
      font-size: 1.06rem;
      font-weight: 800;
      color: #0b3b2c;
      white-space: nowrap;
    }

    .btn-reserve {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 10px 22px;
      border-radius: 9999px;
      border: none;
      background: linear-gradient(135deg, #059669, #047857);
      color: #ffffff;
      font-size: 0.88rem;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      transition: all 0.2s ease;
      &:hover:not(:disabled) {
        transform: translateY(-1px);
        box-shadow: 0 6px 16px rgba(5, 150, 105, 0.28);
      }
      &:disabled { opacity: 0.5; cursor: not-allowed; }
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

    @media (max-width: 768px) {
      .banner-right { display: none; }
    }
  `]
})
export class VetPharmaReserveComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly searchService = inject(SearchService);
  private readonly petpass = inject(PetPassService);

  loading = signal(true);
  rows = signal<ReserveRow[]>([]);

  readonly ownerAnimals = this.petpass.animals;

  selectedProduitId = signal('');
  selectedAnimalId = signal('');
  quantite = signal(1);

  toastMsg = signal('');
  toastError = signal(false);

  /** Produits distincts présents dans le catalogue (pour le sélecteur « Produit »). */
  readonly produitsDisponibles = computed(() => {
    const map = new Map<number, string>();
    for (const r of this.rows()) {
      if (!map.has(r.produitId)) map.set(r.produitId, r.produitNom);
    }
    return [...map.entries()].map(([id, nom]) => ({ id, nom }));
  });

  readonly filteredRows = computed(() => {
    const q = (this.searchService.query() || '').toLowerCase().trim();
    const produitId = this.selectedProduitId();
    let list = produitId
      ? this.rows().filter(r => String(r.produitId) === produitId)
      : this.rows();
    if (!q) return list;
    return list.filter(r =>
      r.produitNom.toLowerCase().includes(q) ||
      r.pharmacieNom.toLowerCase().includes(q)
    );
  });

  ngOnInit(): void {
    if (this.petpass.animals().length === 0) {
      this.petpass.loadAnimals();
    }
    this.http.get<CatalogueItem[]>('/api/v1/produits/catalogue')
      .pipe(catchError(() => of([])))
      .subscribe(catalogue => {
        const icons: ('green-cross' | 'blue-heart' | 'blue-paw')[] = ['green-cross', 'blue-heart', 'blue-paw'];
        const mapped: ReserveRow[] = catalogue.map((item, idx) => {
          const statut: 'DISPONIBLE' | 'FAIBLE' | 'RUPTURE' = (item.statut === 'RUPTURE' || item.quantiteDispo === 0)
            ? 'RUPTURE'
            : (item.statut === 'FAIBLE' || item.quantiteDispo <= 15)
              ? 'FAIBLE'
              : 'DISPONIBLE';
          const prix = (item.prix === null || item.prix === undefined) ? null : Number(item.prix);
          return {
            key: `${item.stockId}-${item.produitId}`,
            stockId: item.stockId,
            produitId: item.produitId,
            produitNom: item.nom,
            pharmacieId: item.pharmacieId,
            pharmacieNom: item.pharmacieNom,
            quantiteDispo: item.quantiteDispo,
            statut,
            prixDt: prix === null ? '' : `${prix.toFixed(2)} DT`,
            iconStyle: icons[idx % icons.length],
            reserving: false
          };
        });
        this.rows.set(mapped);
        this.loading.set(false);
      });
  }

  reserve(row: ReserveRow): void {
    const user = this.auth.currentUser();
    const patientId = user?.id != null ? String(user.id) : this.auth.userEmail();
    if (!patientId) {
      this.toast('Connectez-vous pour réserver', true);
      return;
    }
    if (this.ownerAnimals().length > 0 && !this.selectedAnimalId()) {
      this.toast('Sélectionnez l\'animal concerné par la réservation', true);
      return;
    }
    const qte = Math.max(1, Math.floor(this.quantite()));
    if (qte > row.quantiteDispo) {
      this.toast(`Quantité indisponible : ${row.quantiteDispo} disponible(s) seulement`, true);
      return;
    }
    const animalId = this.selectedAnimalId() ? String(this.selectedAnimalId()) : null;
    row.reserving = true;
    this.http.post<ReservationResp>('/api/v1/produits/reservations', {
      produitId: row.produitId,
      pharmacieId: row.pharmacieId,
      quantite: qte,
      patientId,
      animalId
    }).pipe(catchError(err => {
      row.reserving = false;
      this.toast(err?.error?.message || 'Erreur lors de la réservation', true);
      return of(null);
    })).subscribe(res => {
      row.reserving = false;
      if (res) {
        row.quantiteDispo = Math.max(0, row.quantiteDispo - qte);
        row.statut = row.quantiteDispo === 0 ? 'RUPTURE' : (row.quantiteDispo <= 15 ? 'FAIBLE' : 'DISPONIBLE');
        this.rows.set([...this.rows()]);
        this.toast(`Réservation #${res.reservationId} en attente chez ${row.pharmacieNom} — à confirmer sous 15 min`, false);
      }
    });
  }

  private toast(msg: string, isError: boolean): void {
    this.toastMsg.set(msg);
    this.toastError.set(isError);
    setTimeout(() => this.toastMsg.set(''), 3500);
  }

  hideOnErr(e: Event): void {
    (e.target as HTMLImageElement).style.display = 'none';
  }
}
