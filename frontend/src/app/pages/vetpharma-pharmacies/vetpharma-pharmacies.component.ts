import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { catchError, forkJoin, of } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { SearchService } from '../../services/search.service';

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

interface PharmacieItem {
  pharmacieId: number;
  nom: string;
  adresse: string;
  ville: string;
  telephone: string;
}

interface AnimalOption {
  id: number;
  name: string;
}

interface ReservationResp {
  reservationId: number;
  statut: string;
  expirationAt: string;
}

interface PharmacyOfferRow {
  key: string;
  stockId: number;
  produitId: number;
  produitNom: string;
  pharmacieId: number;
  pharmacieNom: string;
  location: string;
  quantiteDispo: number;
  statut: 'DISPONIBLE' | 'FAIBLE' | 'RUPTURE';
  unitPrice: number;
  prixDt: string;
  iconStyle: 'green-cross' | 'blue-heart' | 'blue-paw';
  reserving: boolean;
}

@Component({
  selector: 'app-vetpharma-pharmacies',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="pharmacies-page">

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
          <div class="paw-icon-wrap">
            <svg viewBox="0 0 24 24" fill="#059669" width="52" height="52">
              <path d="M12 11c-1.8 0-3.3 1.5-3.3 3.8 0 2.3 1.5 4.2 3.3 4.2s3.3-1.9 3.3-4.2c0-2.3-1.5-3.8-3.3-3.8zM7 9.5C5.9 9.5 5 10.4 5 11.5S5.9 13.5 7 13.5s2-.9 2-2S8.1 9.5 7 9.5zm10 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zM4.5 14C3.7 14 3 14.7 3 15.5S3.7 17 4.5 17 6 16.3 6 15.5 5.3 14 4.5 14zm15 0c-.8 0-1.5.7-1.5 1.5s.7 1.5 1.5 1.5 1.5-.7 1.5-1.5-.7-1.5-1.5-1.5z"/>
            </svg>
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

      <!-- ══════════════ 2. MAIN PHARMACIES CARD ══════════════ -->
      <section class="pharmacies-card">

        <!-- Filter & Refresh Bar -->
        <div class="filter-bar">
          <div class="filter-pills">
            @if (animals().length > 0) {
              <div class="filter-pill">
                <svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16">
                  <path d="M12 11c-1.8 0-3.3 1.5-3.3 3.8 0 2.3 1.5 4.2 3.3 4.2s3.3-1.9 3.3-4.2c0-2.3-1.5-3.8-3.3-3.8zM7 9.5C5.9 9.5 5 10.4 5 11.5S5.9 13.5 7 13.5s2-.9 2-2S8.1 9.5 7 9.5zm10 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/>
                </svg>
                <select class="filter-select" [(ngModel)]="selectedAnimalId">
                  <option value="">Animal concerné</option>
                  @for (animal of animals(); track animal.id) {
                    <option [value]="animal.id">{{ animal.name }}</option>
                  }
                </select>
              </div>
            }

            <!-- Pharmacie active green pill -->
            <div class="filter-pill active-green">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" width="16" height="16">
                <line x1="8.5" y1="15.5" x2="15.5" y2="8.5"></line>
                <path d="M10.5 4.5l-6 6a5 5 0 0 0 7.07 7.07l6-6a5 5 0 0 0-7.07-7.07z"></path>
              </svg>
              <select class="filter-select green-select" [(ngModel)]="selectedPharmacieId">
                <option value="">Pharmacie</option>
                @for (ph of pharmacies(); track ph.pharmacieId) {
                  <option [value]="ph.pharmacieId">{{ ph.nom }}</option>
                }
              </select>
            </div>

            <!-- Disponibilité pill -->
            <div class="filter-pill">
              <svg viewBox="0 0 24 24" fill="none" stroke="#0b3b2c" stroke-width="2" width="16" height="16">
                <circle cx="12" cy="12" r="9"/>
                <polyline points="12 7 12 12 15 14"/>
              </svg>
              <select class="filter-select" [(ngModel)]="selectedStatut">
                <option value="">Disponibilité</option>
                <option value="DISPONIBLE">En stock</option>
                <option value="FAIBLE">Stock limité</option>
                <option value="RUPTURE">Rupture</option>
              </select>
            </div>

            <!-- Prix (DT) pill -->
            <div class="filter-pill">
              <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="16" height="16">
                <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/>
                <line x1="7" y1="7" x2="7.01" y2="7"/>
              </svg>
              <select class="filter-select" [(ngModel)]="priceSort">
                <option value="">Prix (DT)</option>
                <option value="asc">Prix croissant</option>
                <option value="desc">Prix décroissant</option>
              </select>
            </div>
          </div>

          <button type="button" class="btn-refresh" (click)="loadData()">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" width="15" height="15">
              <polyline points="23 4 23 10 17 10"/>
              <polyline points="1 20 1 14 7 14"/>
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>
            </svg>
            Actualiser
          </button>
        </div>

        <!-- Table -->
        @if (loading()) {
          <div class="state-box">
            <div class="spinner"></div>
            <span>Chargement des pharmacies et stocks depuis PostgreSQL...</span>
          </div>
        } @else if (filteredOffers().length === 0) {
          <div class="state-box">
            <p>Aucune offre trouvée en base de données.</p>
          </div>
        } @else {
          <div class="table-scroll">
            <table class="pharma-table">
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
                      <svg viewBox="0 0 24 24" fill="#0b3b2c" width="16" height="16">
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
                      <svg viewBox="0 0 24 24" fill="#0b3b2c" width="15" height="15">
                        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
                      </svg>
                      Action
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody>
                @for (row of filteredOffers(); track row.key) {
                  <tr>
                    <!-- Pharmacie -->
                    <td>
                      <div class="pharma-cell">
                        <div class="pharma-logo-box" [class]="row.iconStyle">
                          @if (row.iconStyle === 'green-cross') {
                            <svg viewBox="0 0 24 24" fill="#059669" width="24" height="24">
                              <path d="M19 8h-3V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v3H5a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h3v3a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2v-3h3a2 2 0 0 0 2-2v-4a2 2 0 0 0-2-2z"/>
                            </svg>
                          } @else if (row.iconStyle === 'blue-heart') {
                            <svg viewBox="0 0 24 24" fill="#0284c7" width="24" height="24">
                              <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
                            </svg>
                          } @else {
                            <svg viewBox="0 0 24 24" fill="#1d4ed8" width="24" height="24">
                              <path d="M12 11c-1.8 0-3.3 1.5-3.3 3.8 0 2.3 1.5 4.2 3.3 4.2s3.3-1.9 3.3-4.2c0-2.3-1.5-3.8-3.3-3.8zM7 9.5C5.9 9.5 5 10.4 5 11.5S5.9 13.5 7 13.5s2-.9 2-2S8.1 9.5 7 9.5zm10 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zM4.5 14C3.7 14 3 14.7 3 15.5S3.7 17 4.5 17 6 16.3 6 15.5 5.3 14 4.5 14zm15 0c-.8 0-1.5.7-1.5 1.5s.7 1.5 1.5 1.5 1.5-.7 1.5-1.5-.7-1.5-1.5-1.5z"/>
                            </svg>
                          }
                        </div>
                        <div class="pharma-meta">
                          <span class="pharma-name">{{ row.pharmacieNom }}</span>
                          <span class="pharma-loc">
                            <svg viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2" width="12" height="12">
                              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
                            </svg>
                            {{ row.location }} • {{ row.produitNom }}
                          </span>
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
                      <span class="price-pill">{{ row.prixDt }}</span>
                    </td>

                    <!-- Action -->
                    <td class="center">
                      <button
                        type="button"
                        class="btn-reserve"
                        [disabled]="row.statut === 'RUPTURE' || row.reserving"
                        (click)="reserve(row)"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" width="15" height="15">
                          <circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/>
                          <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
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
    .pharmacies-page {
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
      border-radius: 20px;
      min-height: 130px;
      padding: 20px 30px;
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

    .paw-icon-wrap {
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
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
      height: 110px;
    }

    .hero-pets-img {
      height: 124px;
      width: auto;
      object-fit: contain;
      margin-bottom: -20px;
    }

    .banner-shield-deco {
      align-self: center;
    }

    /* ══════════ 2. MAIN CARD ══════════ */
    .pharmacies-card {
      background: #ffffff;
      border-radius: 20px;
      padding: 18px 22px 20px 22px;
      box-shadow: 0 4px 20px rgba(15, 23, 42, 0.05);
      border: 1px solid #edf2f7;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .filter-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }

    .filter-pills {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }

    .filter-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: #ffffff;
      border: 1.5px solid #e2e8f0;
      border-radius: 9999px;
      padding: 7px 16px;
      font-size: 0.86rem;
      font-weight: 600;
      color: #091e3a;
      &.active-green {
        background: linear-gradient(135deg, #059669, #047857);
        border-color: #059669;
        color: #ffffff;
      }
    }

    .filter-select {
      border: none;
      outline: none;
      background: transparent;
      font-size: 0.86rem;
      font-weight: 600;
      color: #091e3a;
      cursor: pointer;
      &.green-select {
        color: #ffffff;
        option { color: #091e3a; background: #ffffff; }
      }
    }

    .btn-refresh {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 8px 16px;
      border-radius: 9999px;
      border: 1.5px solid #e2e8f0;
      background: #f8fafc;
      color: #0b3b2c;
      font-size: 0.85rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s;
      &:hover { background: #e8f8f0; border-color: #059669; color: #059669; }
    }

    .table-scroll {
      overflow-x: auto;
    }

    .pharma-table {
      width: 100%;
      border-collapse: collapse;

      thead tr {
        background: #e6f9f1;
      }

      th {
        padding: 12px 18px;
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

    .pharma-logo-box {
      width: 44px;
      height: 44px;
      border-radius: 12px;
      background: #f8fafc;
      border: 1px solid #eef2f7;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .pharma-meta {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }

    .pharma-name {
      font-size: 0.96rem;
      font-weight: 800;
      color: #091e3a;
    }

    .pharma-loc {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 0.78rem;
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

    .price-pill {
      display: inline-block;
      background: #dcfce7;
      color: #065f46;
      font-size: 1.02rem;
      font-weight: 800;
      padding: 7px 20px;
      border-radius: 9999px;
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
export class VetPharmaPharmaciesComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly searchService = inject(SearchService);

  loading = signal(true);
  offers = signal<PharmacyOfferRow[]>([]);
  pharmacies = signal<PharmacieItem[]>([]);
  animals = signal<AnimalOption[]>([]);

  selectedPharmacieId = '';
  selectedStatut = '';
  priceSort = '';
  selectedAnimalId = '';

  toastMsg = signal('');
  toastError = signal(false);

  readonly filteredOffers = computed(() => {
    const q = (this.searchService.query() || '').toLowerCase().trim();
    const phId = this.selectedPharmacieId ? Number(this.selectedPharmacieId) : null;
    const st = this.selectedStatut;

    let list = this.offers().filter(o => {
      if (q && !o.pharmacieNom.toLowerCase().includes(q) && !o.produitNom.toLowerCase().includes(q) && !o.location.toLowerCase().includes(q)) {
        return false;
      }
      if (phId && o.pharmacieId !== phId) return false;
      if (st && o.statut !== st) return false;
      return true;
    });

    if (this.priceSort === 'asc') {
      list = [...list].sort((a, b) => a.unitPrice - b.unitPrice);
    } else if (this.priceSort === 'desc') {
      list = [...list].sort((a, b) => b.unitPrice - a.unitPrice);
    }

    return list;
  });

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.loading.set(true);
    const token = this.auth.token();
    const headers = token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
    forkJoin({
      catalogue: this.http.get<CatalogueItem[]>('/api/v1/produits/catalogue').pipe(catchError(() => of([]))),
      pharmacies: this.http.get<PharmacieItem[]>('/api/v1/produits/pharmacies').pipe(catchError(() => of([]))),
      animals: this.http.get<AnimalOption[]>('/api/v1/animals/my-pets', { headers }).pipe(catchError(() => of([])))
    }).subscribe(({ catalogue, pharmacies, animals }) => {
      this.pharmacies.set(pharmacies);
      this.animals.set(animals);
      const icons: ('green-cross' | 'blue-heart' | 'blue-paw')[] = ['green-cross', 'blue-heart', 'blue-paw'];

      const mapped: PharmacyOfferRow[] = catalogue.map((item, idx) => {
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
          location: item.pharmacieVille || item.pharmacieAdresse || '—',
          quantiteDispo: item.quantiteDispo,
          statut,
          unitPrice: prix === null ? Number.POSITIVE_INFINITY : prix,
          prixDt: prix === null ? '—' : `${prix.toFixed(2)} DT`,
          iconStyle: icons[idx % icons.length],
          reserving: false
        };
      });

      this.offers.set(mapped);
      this.loading.set(false);
    });
  }

  reserve(row: PharmacyOfferRow): void {
    const user = this.auth.currentUser();
    const patientId = user?.id != null ? String(user.id) : this.auth.userEmail();
    if (!patientId) {
      this.toast('Connectez-vous pour réserver', true);
      return;
    }
    if (this.animals().length > 0 && !this.selectedAnimalId) {
      this.toast('Sélectionnez l’animal concerné par la réservation', true);
      return;
    }
    row.reserving = true;
    this.http.post<ReservationResp>('/api/v1/produits/reservations', {
      produitId: row.produitId,
      pharmacieId: row.pharmacieId,
      quantite: 1,
      patientId,
      animalId: this.selectedAnimalId || null
    }).pipe(catchError(() => {
      row.reserving = false;
      this.toast('Erreur lors de la réservation', true);
      return of(null);
    })).subscribe(res => {
      row.reserving = false;
      if (res) {
        row.quantiteDispo = Math.max(0, row.quantiteDispo - 1);
        row.statut = row.quantiteDispo === 0 ? 'RUPTURE' : (row.quantiteDispo <= 15 ? 'FAIBLE' : 'DISPONIBLE');
        this.offers.set([...this.offers()]);
        this.toast(`Réservation #${res.reservationId} confirmée chez ${row.pharmacieNom} (15 min)`, false);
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
