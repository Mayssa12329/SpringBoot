import { Component, OnInit, signal, inject, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Router } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { AuthService } from '../../services/auth.service';

export interface DisplayMedication {
  id: number;
  produitId: number;
  nom: string;
  categorie: string;
  prix: number;
  enStock: boolean;
  quantite: number;
  imageUrl: string;
  pharmacieId: number;
  pharmacieNom: string;
}

export interface DisplayReservation {
  id: string;
  produitNom: string;
  categorie: string;
  statut: 'En cours' | 'Confirmée' | 'Annulée' | 'Expirée';
  date: string;
}

interface AnimalOption {
  id: number;
  name: string;
}

export interface DisplayPharmacy {
  id: number;
  nom: string;
  adresse: string;
  ville: string;
  imageUrl: string;
}

@Component({
  selector: 'app-vetpharma',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="vetpharma-container">

      <!-- ══════════════ 1. HERO BANNER PRINCIPALE ══════════════ -->
      <section class="hero-banner">
        <div class="banner-bg-wrap">
          <img
            src="assets/images/vetpharma-home-banner-bg.webp"
            alt=""
            class="banner-bg-art"
            (error)="hideImg($event)"
          />
        </div>

        <div class="banner-inner">
          <!-- Partie gauche : Logo + Titre + Sous-titres -->
          <div class="banner-left">
            <div class="pharma-brand-icon">
              <!-- Bouteille / Pot médical vert avec patte et gélule -->
              <div class="jar-icon">
                <svg viewBox="0 0 72 72" fill="none" class="jar-svg">
                  <rect x="18" y="6" width="36" height="12" rx="4" fill="#047857"/>
                  <rect x="12" y="18" width="48" height="48" rx="14" fill="#059669"/>
                  <!-- Patte blanche -->
                  <circle cx="28" cy="38" r="3.2" fill="#ffffff"/>
                  <circle cx="36" cy="33" r="3.2" fill="#ffffff"/>
                  <circle cx="44" cy="38" r="3.2" fill="#ffffff"/>
                  <path d="M30 46 C30 42 42 42 42 46 C42 49 39 52 36 52 C33 52 30 49 30 46 Z" fill="#ffffff"/>
                  <!-- Gélule blanche inclinée -->
                  <g transform="rotate(-35 48 48)">
                    <rect x="42" y="42" width="16" height="8" rx="4" fill="#ffffff" opacity="0.95"/>
                    <rect x="50" y="42" width="8" height="8" rx="0" fill="#a7f3d0"/>
                  </g>
                </svg>
              </div>
            </div>

            <div class="banner-headings">
              <h1 class="brand-title">VetPharma</h1>
              <p class="brand-subtitle">Votre pharmacie vétérinaire en ligne</p>
              <p class="brand-subtext">Médicaments • Pharmacies partenaires • Réservations</p>
            </div>
          </div>

          <!-- Partie droite : Chien & Chat + Badge Sécurité -->
          <div class="banner-right">
            <div class="pets-img-wrapper">
              <img
                src="assets/images/vetpharma-dog-cat-hero.png"
                alt="Chien et chat MediVet"
                class="pets-hero-img"
                (error)="onPetsError($event)"
              />
            </div>

            <!-- Badge Sécurité et Fiabilité -->
            <div class="security-badge">
              <div class="badge-icon-box">
                <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" class="shield-svg">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                  <path d="M9 12l2 2 4-4" stroke="#059669" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </div>
              <div class="badge-texts">
                <span class="badge-title">Service sécurisé</span>
                <span class="badge-sub">et fiable</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- ══════════════ 2. 4 CARTES D'ACTIONS RAPIDES ══════════════ -->
      <section class="quick-action-cards">
        <!-- 1. Catalogue de médicaments -->
        <div class="action-card" (click)="navigate('/vetpharma/catalogue')">
          <div class="card-icon-area">
            <img
              src="assets/images/vetpharma-capsule-3d.webp"
              alt="Gélule"
              class="card-img-icon"
              (error)="hideImg($event)"
            />
          </div>
          <div class="card-body">
            <h3 class="card-title">Catalogue de médicaments</h3>
            <p class="card-counter">{{ totalMedicationsCount() }} références</p>
            <span class="card-link">Voir le catalogue &rarr;</span>
          </div>
        </div>

        <!-- 2. Pharmacies partenaires -->
        <div class="action-card" (click)="navigate('/vetpharma/pharmacies')">
          <div class="card-icon-area store-icon-area">
            <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" class="action-svg">
              <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
              <polyline points="9 22 9 12 15 12 15 22"/>
            </svg>
          </div>
          <div class="card-body">
            <h3 class="card-title">Pharmacies partenaires</h3>
            <p class="card-counter">{{ totalPharmaciesCount() }} pharmacies</p>
            <span class="card-link">Voir les pharmacies &rarr;</span>
          </div>
        </div>

        <!-- 3. Mes réservations -->
        <div class="action-card" (click)="navigateToReservations()">
          <div class="card-icon-area calendar-icon-area">
            <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" class="action-svg">
              <rect x="3" y="4" width="18" height="18" rx="3" ry="3"/>
              <line x1="16" y1="2" x2="16" y2="6"/>
              <line x1="8" y1="2" x2="8" y2="6"/>
              <line x1="3" y1="10" x2="21" y2="10"/>
              <circle cx="8" cy="15" r="1.5" fill="#059669"/>
              <circle cx="12" cy="15" r="1.5" fill="#059669"/>
              <circle cx="16" cy="15" r="1.5" fill="#059669"/>
            </svg>
          </div>
          <div class="card-body">
            <h3 class="card-title">Mes réservations</h3>
            <p class="card-counter">{{ pendingReservationsCount() }} en cours</p>
            <span class="card-link">Voir mes réservations &rarr;</span>
          </div>
        </div>

        <!-- 4. Gestion des stocks / Réservation rapide -->
        <div class="action-card" (click)="navigateToStockOrReserve()">
          <div class="card-icon-area stock-icon-area">
            <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" class="action-svg">
              <polyline points="21 8 21 21 3 21 3 8"/>
              <rect x="1" y="3" width="22" height="5"/>
              <line x1="10" y1="12" x2="14" y2="12"/>
            </svg>
          </div>
          <div class="card-body">
            <h3 class="card-title">Gestion des stocks</h3>
            <p class="card-counter">Stock en temps réel</p>
            <span class="card-link">Gérer les stocks &rarr;</span>
          </div>
        </div>
      </section>

      <!-- Feedback message de réservation -->
      @if (feedbackMsg()) {
        <div class="feedback-toast" [class.is-error]="feedbackType() === 'error'">
          <span class="toast-text">{{ feedbackMsg() }}</span>
          <button type="button" class="toast-close" (click)="feedbackMsg.set('')">&times;</button>
        </div>
      }

      <!-- ══════════════ 3. CONTENU PRINCIPAL : 2 COLONNES ══════════════ -->
      <section class="main-split-layout">
        
        <!-- ─── COLONNE GAUCHE : CATALOGUE DES MÉDICAMENTS ─── -->
        <div class="catalog-column">
          <div class="catalog-card">
            <!-- Entête Catalogue -->
            <div class="column-header">
              <div class="header-title-wrap">
                <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" class="header-icon">
                  <circle cx="9" cy="21" r="1"/>
                  <circle cx="20" cy="21" r="1"/>
                  <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
                </svg>
                <h2 class="section-heading">Catalogue des médicaments</h2>
              </div>
              <a class="see-all-link" (click)="navigate('/vetpharma-catalogue')">Voir tout &rarr;</a>
            </div>

            <!-- Barre de recherche -->
            <div class="search-input-box">
              <svg viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2.2" class="search-icon">
                <circle cx="11" cy="11" r="8"/>
                <line x1="21" y1="21" x2="16.65" y2="16.65"/>
              </svg>
              <input
                type="text"
                class="search-field"
                placeholder="Rechercher un médicament..."
                [ngModel]="searchQuery()"
                (ngModelChange)="searchQuery.set($event)"
              />
            </div>

            <!-- Filtres par catégorie (Pills) -->
            <div class="category-pills">
              <button
                type="button"
                class="pill-btn"
                [class.active]="selectedCategory() === ''"
                (click)="selectedCategory.set('')"
              >
                Tous
              </button>
              <button
                type="button"
                class="pill-btn"
                [class.active]="selectedCategory() === 'Antibiotiques'"
                (click)="selectedCategory.set('Antibiotiques')"
              >
                Antibiotiques
              </button>
              <button
                type="button"
                class="pill-btn"
                [class.active]="selectedCategory() === 'Antiparasitaires'"
                (click)="selectedCategory.set('Antiparasitaires')"
              >
                Antiparasitaires
              </button>
              <button
                type="button"
                class="pill-btn"
                [class.active]="selectedCategory() === 'Vaccins'"
                (click)="selectedCategory.set('Vaccins')"
              >
                Vaccins
              </button>
              <button
                type="button"
                class="pill-btn"
                [class.active]="selectedCategory() === 'Autres'"
                (click)="selectedCategory.set('Autres')"
              >
                Autres
              </button>
            </div>

            @if (animals().length > 0) {
              <div class="animal-reservation-select">
                <label for="vetpharma-animal">Animal concerné par la réservation</label>
                <select
                  id="vetpharma-animal"
                  [ngModel]="selectedAnimalId()"
                  (ngModelChange)="selectedAnimalId.set($event)"
                >
                  <option value="">Sélectionner un animal</option>
                  @for (animal of animals(); track animal.id) {
                    <option [value]="animal.id">{{ animal.name }}</option>
                  }
                </select>
              </div>
            }

            <!-- Liste des médicaments -->
            <div class="medications-list">
              @if (loading()) {
                <div class="loading-state">
                  <div class="spinner"></div>
                  <span>Chargement des médicaments depuis la base de données...</span>
                </div>
              } @else if (filteredMedications().length === 0) {
                <div class="empty-state">
                  <p>Aucun médicament trouvé pour cette recherche.</p>
                </div>
              } @else {
                @for (med of filteredMedications(); track med.id) {
                  <div class="med-item-row">
                    <!-- Image boîte du produit -->
                    <div class="med-thumb-wrap">
                      <img
                        [src]="med.imageUrl"
                        [alt]="med.nom"
                        class="med-pack-img"
                        (error)="onMedImgErr($event)"
                      />
                    </div>

                    <!-- Infos produit -->
                    <div class="med-details">
                      <h4 class="med-name">{{ med.nom }}</h4>
                      <p class="med-cat">{{ med.categorie }}</p>
                      <div class="med-stock-pill" [class.out-of-stock]="!med.enStock">
                        <span class="stock-dot"></span>
                        <span class="stock-text">{{ med.enStock ? 'En stock' : 'Rupture' }}</span>
                      </div>
                    </div>

                    <!-- Prix -->
                    <div class="med-price-col">
                      @if (med.prix > 0) {
                        <span class="price-val">{{ med.prix | number:'1.2-2' }} DT</span>
                      } @else {
                        <span class="price-val">—</span>
                      }
                    </div>

                    <!-- Bouton Réserver -->
                    <div class="med-action-col">
                      <button
                        type="button"
                        class="btn-reserve-dark"
                        [disabled]="!med.enStock || isReserving(med.id)"
                        (click)="reserverMedicament(med)"
                      >
                        @if (isReserving(med.id)) {
                          <span class="btn-spinner"></span>
                        } @else {
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" class="cart-btn-icon">
                            <circle cx="9" cy="21" r="1"/>
                            <circle cx="20" cy="21" r="1"/>
                            <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
                          </svg>
                        }
                        <span>Réserver</span>
                      </button>
                    </div>
                  </div>
                }
              }
            </div>
          </div>
        </div>

        <!-- ─── COLONNE DROITE : RÉSERVATIONS + PHARMACIES ─── -->
        <div class="side-column">
          
          <!-- 1. Mes réservations récentes -->
          <div class="side-card">
            <div class="column-header">
              <div class="header-title-wrap">
                <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" class="header-icon">
                  <rect x="3" y="4" width="18" height="18" rx="3" ry="3"/>
                  <line x1="16" y1="2" x2="16" y2="6"/>
                  <line x1="8" y1="2" x2="8" y2="6"/>
                  <line x1="3" y1="10" x2="21" y2="10"/>
                </svg>
                <h3 class="side-heading">Mes réservations récentes</h3>
              </div>
              <a class="see-all-link" (click)="navigateToReservations()">Voir tout &rarr;</a>
            </div>

            <div class="reservations-list">
              @for (res of recentReservations(); track res.id) {
                <div class="reservation-item-row">
                  <div class="res-left-info">
                    <span class="res-code">#{{ res.id }}</span>
                    <span class="res-sub">{{ res.categorie }} - {{ res.produitNom }}</span>
                  </div>

                  <div class="res-badge-wrap">
                    @if (res.statut === 'En cours') {
                      <span class="res-status-pill in-progress">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" class="status-icon">
                          <circle cx="12" cy="12" r="10"/>
                          <polyline points="12 6 12 12 16 14"/>
                        </svg>
                        En cours
                      </span>
                    } @else {
                      <span class="res-status-pill delivered">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="status-icon">
                          @if (res.statut === 'Confirmée') {
                            <polyline points="20 6 9 17 4 12"/>
                          } @else {
                            <circle cx="12" cy="12" r="10"/>
                          }
                        </svg>
                        {{ res.statut }}
                      </span>
                    }
                  </div>

                  <div class="res-date-col">
                    <span class="res-date">{{ res.date }}</span>
                  </div>
                </div>
              }
            </div>
          </div>

          <!-- 2. Pharmacies proches -->
          <div class="side-card pharmacies-card">
            <div class="column-header">
              <div class="header-title-wrap">
                <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" class="header-icon">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                  <circle cx="12" cy="10" r="3"/>
                </svg>
                <h3 class="side-heading">Pharmacies proches</h3>
              </div>
              <a class="see-all-link" (click)="navigate('/vetpharma-pharmacies')">Voir toutes &rarr;</a>
            </div>

            <div class="pharmacies-list">
              @for (pharmacy of nearbyPharmacies(); track pharmacy.id) {
                <div class="pharmacy-item-row">
                  <!-- Photo façade vitrine -->
                  <div class="pharma-store-thumb">
                    <img
                      [src]="pharmacy.imageUrl"
                      [alt]="pharmacy.nom"
                      class="store-img"
                      (error)="onPharmaImgErr($event)"
                    />
                  </div>

                  <!-- Données pharmacie -->
                  <div class="pharma-meta">
                    <h4 class="pharma-name">{{ pharmacy.nom }}</h4>
                    <div class="pharma-distance">
                      <svg viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2" class="dist-pin">
                        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                        <circle cx="12" cy="10" r="3"/>
                      </svg>
                      <span>{{ pharmacy.adresse }}{{ pharmacy.ville ? ', ' + pharmacy.ville : '' }}</span>
                    </div>
                  </div>

                  <!-- Bouton Voir sur la carte -->
                  <div class="pharma-action-col">
                    <button
                      type="button"
                      class="btn-map-outline"
                      (click)="navigate('/vetpharma-pharmacies')"
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" class="map-btn-icon">
                        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                        <circle cx="12" cy="10" r="3"/>
                      </svg>
                      <span>Voir sur la carte</span>
                    </button>
                  </div>
                </div>
              }
            </div>
          </div>

        </div>

      </section>

    </div>
  `,
  styles: [`
    :host {
      display: block;
      width: 100%;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      color: #1e293b;
    }

    .vetpharma-container {
      max-width: 1380px;
      margin: 0 auto;
      padding: 0 4px 40px;
    }

    /* ══════════════════════════════════════════════
       1. HERO BANNER PRINCIPALE (STYLE EXACT)
    ══════════════════════════════════════════════ */
    .hero-banner {
      position: relative;
      border-radius: 24px;
      overflow: hidden;
      background: linear-gradient(135deg, #e6f7f0 0%, #cbf2e2 50%, #b8edd7 100%);
      box-shadow: 0 4px 20px rgba(5, 150, 105, 0.08);
      margin-bottom: 24px;
      min-height: 180px;
    }

    .banner-bg-wrap {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 1;
      pointer-events: none;
      overflow: hidden;
    }

    .banner-bg-art {
      width: 100%;
      height: 100%;
      object-fit: cover;
      opacity: 0.9;
    }

    .banner-inner {
      position: relative;
      z-index: 2;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 24px 36px 20px;
    }

    .banner-left {
      display: flex;
      align-items: center;
      gap: 20px;
      max-width: 55%;
    }

    .pharma-brand-icon {
      flex-shrink: 0;
    }

    .jar-icon {
      width: 64px;
      height: 64px;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .jar-svg {
      width: 64px;
      height: 64px;
      filter: drop-shadow(0 4px 10px rgba(5, 150, 105, 0.25));
    }

    .banner-headings {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .brand-title {
      margin: 0;
      font-size: 2.1rem;
      font-weight: 800;
      letter-spacing: -0.5px;
      color: #0b3b2c;
      line-height: 1.15;
    }

    .brand-subtitle {
      margin: 0;
      font-size: 1.05rem;
      font-weight: 600;
      color: #134e40;
    }

    .brand-subtext {
      margin: 4px 0 0;
      font-size: 0.85rem;
      font-weight: 500;
      color: #246d58;
    }

    .banner-right {
      display: flex;
      align-items: center;
      gap: 24px;
      position: relative;
    }

    .pets-img-wrapper {
      position: relative;
      height: 140px;
      display: flex;
      align-items: flex-end;
    }

    .pets-hero-img {
      height: 138px;
      width: auto;
      object-fit: contain;
      filter: drop-shadow(0 6px 14px rgba(0, 0, 0, 0.12));
    }

    .security-badge {
      display: flex;
      align-items: center;
      gap: 10px;
      background: #ffffff;
      padding: 10px 18px;
      border-radius: 9999px;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.08);
      border: 1px solid rgba(16, 185, 129, 0.2);
      flex-shrink: 0;
    }

    .badge-icon-box {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      background: #ecfdf5;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .shield-svg {
      width: 18px;
      height: 18px;
    }

    .badge-texts {
      display: flex;
      flex-direction: column;
      line-height: 1.2;
    }

    .badge-title {
      font-size: 0.82rem;
      font-weight: 700;
      color: #065f46;
    }

    .badge-sub {
      font-size: 0.78rem;
      font-weight: 600;
      color: #047857;
    }

    /* ══════════════════════════════════════════════
       2. 4 CARTES D'ACTIONS RAPIDES
    ══════════════════════════════════════════════ */
    .quick-action-cards {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 18px;
      margin-bottom: 26px;
    }

    .action-card {
      background: #ffffff;
      border-radius: 18px;
      padding: 18px 20px;
      display: flex;
      align-items: center;
      gap: 16px;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.04);
      border: 1px solid #f1f5f9;
      cursor: pointer;
      transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;

      &:hover {
        transform: translateY(-2px);
        box-shadow: 0 6px 20px rgba(5, 150, 105, 0.12);
        border-color: #a7f3d0;

        .card-link {
          color: #047857;
        }
      }
    }

    .card-icon-area {
      width: 48px;
      height: 48px;
      border-radius: 14px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      background: #ecfdf5;
    }

    .card-img-icon {
      width: 38px;
      height: 38px;
      object-fit: contain;
    }

    .action-svg {
      width: 26px;
      height: 26px;
    }

    .card-body {
      display: flex;
      flex-direction: column;
      gap: 2px;
      overflow: hidden;
    }

    .card-title {
      margin: 0;
      font-size: 0.95rem;
      font-weight: 700;
      color: #0f172a;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .card-counter {
      margin: 0;
      font-size: 0.8rem;
      color: #64748b;
      font-weight: 500;
    }

    .card-link {
      margin-top: 4px;
      font-size: 0.78rem;
      font-weight: 600;
      color: #059669;
      display: inline-block;
      transition: color 0.15s ease;
    }

    /* Feedback Toast */
    .feedback-toast {
      background: #ecfdf5;
      border: 1px solid #10b981;
      color: #065f46;
      border-radius: 12px;
      padding: 12px 18px;
      margin-bottom: 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 0.9rem;
      font-weight: 500;

      &.is-error {
        background: #fef2f2;
        border-color: #ef4444;
        color: #991b1b;
      }
    }

    .toast-close {
      background: none;
      border: none;
      font-size: 1.3rem;
      line-height: 1;
      cursor: pointer;
      color: inherit;
    }

    /* ══════════════════════════════════════════════
       3. GRILLE PRINCIPALE 2 COLONNES
    ══════════════════════════════════════════════ */
    .main-split-layout {
      display: grid;
      grid-template-columns: 1.6fr 1fr;
      gap: 22px;
      align-items: start;
    }

    /* Cartes génériques */
    .catalog-card,
    .side-card {
      background: #ffffff;
      border-radius: 20px;
      padding: 22px 24px;
      box-shadow: 0 2px 12px rgba(0, 0, 0, 0.04);
      border: 1px solid #f1f5f9;
    }

    .side-card {
      margin-bottom: 22px;

      &:last-child {
        margin-bottom: 0;
      }
    }

    .column-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 18px;
    }

    .header-title-wrap {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .header-icon {
      width: 22px;
      height: 22px;
    }

    .section-heading {
      margin: 0;
      font-size: 1.15rem;
      font-weight: 700;
      color: #0f172a;
    }

    .side-heading {
      margin: 0;
      font-size: 1.05rem;
      font-weight: 700;
      color: #0f172a;
    }

    .see-all-link {
      font-size: 0.84rem;
      font-weight: 600;
      color: #059669;
      cursor: pointer;
      text-decoration: none;
      transition: color 0.15s ease;

      &:hover {
        color: #047857;
        text-decoration: underline;
      }
    }

    /* ─── COLONNE GAUCHE : RECHERCHE & FILTRES & LISTE ─── */
    .search-input-box {
      position: relative;
      margin-bottom: 16px;
    }

    .search-icon {
      position: absolute;
      left: 14px;
      top: 50%;
      transform: translateY(-50%);
      width: 18px;
      height: 18px;
    }

    .search-field {
      width: 100%;
      padding: 10px 16px 10px 42px;
      border-radius: 9999px;
      border: 1px solid #e2e8f0;
      background: #f8fafc;
      font-size: 0.9rem;
      color: #1e293b;
      outline: none;
      transition: border-color 0.2s ease, background 0.2s ease;
      box-sizing: border-box;

      &:focus {
        border-color: #10b981;
        background: #ffffff;
      }

      &::placeholder {
        color: #94a3b8;
      }
    }

    .category-pills {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 20px;
      flex-wrap: wrap;
    }

    .animal-reservation-select {
      display: flex;
      align-items: center;
      gap: 12px;
      margin: 0 0 16px;
      padding: 12px 16px;
      border-radius: 14px;
      background: linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%);
      border: 1px solid #d1fae5;
      box-shadow: 0 2px 10px rgba(5, 150, 105, 0.06);

      label {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        font-size: 0.82rem;
        font-weight: 700;
        color: #166534;
        white-space: nowrap;

        &::before {
          content: '';
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #10b981;
          box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.18);
        }
      }

      select {
        appearance: none;
        -webkit-appearance: none;
        min-width: 220px;
        padding: 10px 40px 10px 14px;
        border: 1.5px solid #a7f3d0;
        border-radius: 11px;
        background-color: #ffffff;
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%23059669' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E");
        background-repeat: no-repeat;
        background-position: right 14px center;
        color: #0f2942;
        font: inherit;
        font-weight: 600;
        cursor: pointer;
        box-shadow: 0 1px 3px rgba(15, 41, 66, 0.06);
        transition: border-color 0.16s ease, box-shadow 0.16s ease;

        &:hover {
          border-color: #34d399;
          box-shadow: 0 4px 12px rgba(5, 150, 105, 0.12);
        }

        &:focus {
          outline: none;
          border-color: #059669;
          box-shadow: 0 0 0 4px rgba(5, 150, 105, 0.15);
        }

        option {
          color: #0f2942;
          font-weight: 500;
        }
      }
    }

    .pill-btn {
      padding: 6px 16px;
      border-radius: 9999px;
      border: 1px solid #e2e8f0;
      background: #f8fafc;
      color: #475569;
      font-size: 0.82rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.18s ease;

      &:hover {
        background: #f1f5f9;
        color: #0f172a;
      }

      &.active {
        background: #059669;
        border-color: #059669;
        color: #ffffff;
        box-shadow: 0 2px 8px rgba(5, 150, 105, 0.25);
      }
    }

    .medications-list {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .med-item-row {
      display: grid;
      grid-template-columns: 68px 1fr auto auto;
      align-items: center;
      gap: 18px;
      padding: 12px 14px;
      border-radius: 14px;
      background: #ffffff;
      border: 1px solid #f1f5f9;
      transition: border-color 0.15s ease, background 0.15s ease;

      &:hover {
        background: #fafafa;
        border-color: #e2e8f0;
      }
    }

    .med-thumb-wrap {
      width: 68px;
      height: 52px;
      border-radius: 10px;
      background: #f8fafc;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      border: 1px solid #f1f5f9;
    }

    .med-pack-img {
      max-width: 90%;
      max-height: 90%;
      object-fit: contain;
    }

    .med-details {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .med-name {
      margin: 0;
      font-size: 0.95rem;
      font-weight: 700;
      color: #0f172a;
    }

    .med-cat {
      margin: 0;
      font-size: 0.8rem;
      color: #64748b;
    }

    .med-stock-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      margin-top: 3px;

      .stock-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #10b981;
      }

      .stock-text {
        font-size: 0.76rem;
        font-weight: 600;
        color: #10b981;
      }

      &.out-of-stock {
        .stock-dot { background: #ef4444; }
        .stock-text { color: #ef4444; }
      }
    }

    .med-price-col {
      padding: 0 8px;
    }

    .price-val {
      font-size: 1.08rem;
      font-weight: 800;
      color: #0f172a;
      white-space: nowrap;
    }

    .med-action-col {
      display: flex;
      justify-content: flex-end;
    }

    .btn-reserve-dark {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 8px 18px;
      border-radius: 9999px;
      border: none;
      background: #0f3d32;
      color: #ffffff;
      font-size: 0.84rem;
      font-weight: 700;
      cursor: pointer;
      transition: background 0.18s ease, transform 0.18s ease;

      &:hover:not(:disabled) {
        background: #092e25;
        transform: translateY(-1px);
      }

      &:disabled {
        opacity: 0.55;
        cursor: not-allowed;
        background: #94a3b8;
      }
    }

    .cart-btn-icon {
      width: 15px;
      height: 15px;
    }

    /* ─── COLONNE DROITE : RÉSERVATIONS & PHARMACIES ─── */
    .reservations-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .reservation-item-row {
      display: grid;
      grid-template-columns: 1fr auto auto;
      align-items: center;
      gap: 14px;
      padding: 10px 0;
      border-bottom: 1px solid #f1f5f9;

      &:last-child {
        border-bottom: none;
      }
    }

    .res-left-info {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .res-code {
      font-size: 0.88rem;
      font-weight: 700;
      color: #0f172a;
    }

    .res-sub {
      font-size: 0.78rem;
      color: #64748b;
    }

    .res-badge-wrap {
      @if (res.statut === 'En cours') {
      }
    }

    .res-status-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 10px;
      border-radius: 9999px;
      font-size: 0.76rem;
      font-weight: 600;

      .status-icon {
        width: 13px;
        height: 13px;
      }

      &.in-progress {
        background: #ecfdf5;
        color: #059669;
        border: 1px solid rgba(5, 150, 105, 0.2);
      }

      &.delivered {
        background: #e6f7ef;
        color: #047857;
        border: 1px solid rgba(4, 120, 87, 0.2);
      }
    }

    .res-date-col {
      text-align: right;
    }

    .res-date {
      font-size: 0.8rem;
      color: #64748b;
      white-space: nowrap;
    }

    /* Pharmacies proches list */
    .pharmacies-list {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .pharmacy-item-row {
      display: grid;
      grid-template-columns: 78px 1fr auto;
      align-items: center;
      gap: 14px;
      padding: 8px 0;
    }

    .pharma-store-thumb {
      width: 78px;
      height: 56px;
      border-radius: 10px;
      overflow: hidden;
      background: #f1f5f9;
      border: 1px solid #e2e8f0;
    }

    .store-img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .pharma-meta {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .pharma-name {
      margin: 0;
      font-size: 0.92rem;
      font-weight: 700;
      color: #0f172a;
    }

    .pharma-rating {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 0.78rem;
    }

    .stars-gold {
      color: #f59e0b;
      font-size: 0.82rem;
      letter-spacing: -1px;
    }

    .rating-num {
      font-weight: 700;
      color: #0f172a;
    }

    .rating-count {
      color: #64748b;
    }

    .pharma-distance {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 0.78rem;
      color: #64748b;

      .dist-pin {
        width: 13px;
        height: 13px;
      }
    }

    .btn-map-outline {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 7px 14px;
      border-radius: 9999px;
      border: 1.5px solid #059669;
      background: #ffffff;
      color: #059669;
      font-size: 0.78rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.18s ease;

      &:hover {
        background: #ecfdf5;
      }
    }

    .map-btn-icon {
      width: 14px;
      height: 14px;
    }

    /* États de chargement et spinners */
    .loading-state,
    .empty-state {
      text-align: center;
      padding: 30px 10px;
      color: #64748b;
      font-size: 0.88rem;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
    }

    .spinner {
      width: 28px;
      height: 28px;
      border: 3px solid #e2e8f0;
      border-top-color: #059669;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }

    .btn-spinner {
      width: 12px;
      height: 12px;
      border: 2px solid rgba(255, 255, 255, 0.4);
      border-top-color: #ffffff;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }

    /* ══════════════ RESPONSIVE ══════════════ */
    @media (max-width: 1100px) {
      .main-split-layout {
        grid-template-columns: 1fr;
      }

      .quick-action-cards {
        grid-template-columns: repeat(2, 1fr);
      }
    }

    @media (max-width: 768px) {
      .banner-inner {
        flex-direction: column;
        align-items: flex-start;
        padding: 20px;
        gap: 16px;
      }

      .banner-left {
        max-width: 100%;
      }

      .banner-right {
        width: 100%;
        justify-content: space-between;
      }

      .quick-action-cards {
        grid-template-columns: 1fr;
      }

      .med-item-row {
        grid-template-columns: 50px 1fr;
        gap: 12px;
      }

      .med-price-col,
      .med-action-col {
        grid-column: span 2;
        justify-content: space-between;
      }
    }
  `]
})
export class VetPharmaComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);

  readonly loading = signal(true);
  readonly medications = signal<DisplayMedication[]>([]);
  readonly recentReservations = signal<DisplayReservation[]>([]);
  readonly nearbyPharmacies = signal<DisplayPharmacy[]>([]);
  readonly totalPharmaciesCount = signal(0);
  readonly animals = signal<AnimalOption[]>([]);

  readonly searchQuery = signal('');
  readonly selectedCategory = signal('');
  readonly selectedAnimalId = signal('');
  readonly reservingId = signal<number | null>(null);

  readonly feedbackMsg = signal('');
  readonly feedbackType = signal<'success' | 'error'>('success');

  readonly totalMedicationsCount = computed(() => {
    return this.medications().length.toLocaleString('fr-FR');
  });

  readonly pendingReservationsCount = computed(() => {
    return this.recentReservations().filter(r => r.statut === 'En cours').length;
  });

  readonly filteredMedications = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const cat = this.selectedCategory().trim().toLowerCase();

    return this.medications().filter(m => {
      if (q) {
        const hay = `${m.nom} ${m.categorie}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (cat) {
        const mCat = m.categorie.toLowerCase();
        if (cat === 'autres') {
          if (mCat.includes('antibio') || mCat.includes('antiparasit') || mCat.includes('vaccin')) {
            return false;
          }
        } else if (!mCat.includes(cat.substring(0, 4))) {
          return false;
        }
      }
      return true;
    });
  });

  ngOnInit(): void {
    this.loadRealData();
  }

  loadRealData(): void {
    this.loading.set(true);
    const user = this.authService.currentUser();
    const token = this.authService.token();
    const headers = token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
    const patientFilter = [user?.id != null ? String(user.id) : '', user?.email || '']
      .filter(Boolean)
      .join(',');
    const reservationsUrl = patientFilter
      ? `/api/v1/produits/reservations?patientId=${encodeURIComponent(patientFilter)}`
      : '/api/v1/produits/reservations';

    forkJoin({
      catalogue: this.http.get<any[]>('/api/v1/produits/catalogue', { headers }).pipe(
        catchError(() => this.http.get<any[]>('/api/v1/produits', { headers }).pipe(catchError(() => of([]))))
      ),
      reservations: patientFilter
        ? this.http.get<any[]>(reservationsUrl, { headers }).pipe(catchError(() => of([])))
        : of([]),
      pharmacies: this.http.get<any[]>('/api/v1/produits/pharmacies', { headers }).pipe(
        catchError(() => of([]))
      ),
      animals: user?.id != null
        ? this.http.get<AnimalOption[]>('/api/v1/animals/my-pets', { headers }).pipe(catchError(() => of([])))
        : of([])
    }).subscribe(({ catalogue, reservations, pharmacies, animals }) => {
      this.animals.set(animals);
      // 1. Catalogue -> médicaments (données réelles PostgreSQL)
      const meds: DisplayMedication[] = (catalogue || []).map((item: any, idx: number) => {
        const nom = item.nom || '';
        const categorie = item.categorie || '';
        const prix = item.prixUnitaire != null ? Number(item.prixUnitaire)
          : (item.prix != null ? Number(item.prix) : 0);
        const quantite = Number(item.quantiteDispo ?? item.quantite ?? item.stock ?? 0);
        const enStock = item.enStock !== undefined ? Boolean(item.enStock) : quantite > 0;

        return {
          id: item.stockId ?? item.produitId ?? idx + 1,
          produitId: item.produitId ?? item.id,
          nom,
          categorie,
          prix,
          enStock,
          quantite,
          imageUrl: this.resolveProductImage(nom, categorie),
          pharmacieId: item.pharmacieId ?? 0,
          pharmacieNom: item.pharmacieNom || ''
        };
      });
      this.medications.set(meds);

      // 2. Réservations réelles (statuts RM11)
      const statutMap: Record<string, DisplayReservation['statut']> = {
        EN_ATTENTE: 'En cours',
        CONFIRMEE: 'Confirmée',
        ANNULEE: 'Annulée',
        EXPIREE: 'Expirée'
      };
      const resList: DisplayReservation[] = (reservations || []).map((r: any) => ({
        id: r.reservationId != null ? String(r.reservationId) : '',
        produitNom: r.produitNom || '',
        categorie: r.produitCategorie || '',
        statut: statutMap[r.statut] || 'En cours',
        date: r.createdAt ? new Date(r.createdAt).toLocaleDateString('fr-FR') : ''
      }));
      this.recentReservations.set(resList.slice(0, 5));

      // 3. Pharmacies réelles
      const pharmaList: DisplayPharmacy[] = (pharmacies || []).map((p: any, idx: number) => ({
        id: p.pharmacieId ?? p.id ?? idx + 1,
        nom: p.nom || '',
        adresse: p.adresse || '',
        ville: p.ville || '',
        imageUrl: 'assets/images/pharmacie-animaux-thumb.jpg'
      }));
      this.totalPharmaciesCount.set(pharmaList.length);
      this.nearbyPharmacies.set(pharmaList.slice(0, 3));

      this.loading.set(false);
    });
  }

  isReserving(id: number): boolean {
    return this.reservingId() === id;
  }

  reserverMedicament(med: DisplayMedication): void {
    const currentUser = this.authService.currentUser();
    if (!currentUser?.id || !med.produitId || !med.pharmacieId) {
      this.feedbackType.set('error');
      this.feedbackMsg.set(`Réservation de ${med.nom} impossible : données manquantes.`);
      this.reservingId.set(null);
      return;
    }
    if (this.animals().length > 0 && !this.selectedAnimalId()) {
      this.feedbackType.set('error');
      this.feedbackMsg.set('Sélectionnez l’animal concerné par la réservation.');
      return;
    }
    this.reservingId.set(med.id);
    const patientId = String(currentUser.id);

    const payload = {
      idempotencyKey: `RES-KEY-${med.produitId}-${Date.now()}`,
      produitId: med.produitId,
      pharmacieId: med.pharmacieId,
      quantite: 1,
      patientId,
      animalId: this.selectedAnimalId() || null
    };

    const token = this.authService.token();
    const headers = token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
    this.http.post<any>('/api/v1/produits/reservations', payload, { headers })
      .pipe(
        catchError(err => {
          this.feedbackType.set('error');
          this.feedbackMsg.set(`Erreur lors de la réservation de ${med.nom}. Vérifiez les stocks.`);
          this.reservingId.set(null);
          return of(null);
        })
      )
      .subscribe(res => {
        this.reservingId.set(null);
        if (res) {
          this.feedbackType.set('success');
          this.feedbackMsg.set(`Réservation #${res.reservationId} confirmée pour ${med.nom} !`);
          this.loadRealData();
        }
      });
  }

  navigate(path: string): void {
    this.router.navigate([path]);
  }

  navigateToReservations(): void {
    const role = (this.authService.userRole() || '').toUpperCase();
    if (role === 'PHARMACIE' || role === 'PHARMACIEN' || role === 'VETERINAIRE') {
      this.router.navigate(['/vetpharma/reservations-medicaments']);
    } else {
      this.router.navigate(['/vetpharma/reservation-temporaire']);
    }
  }

  navigateToStockOrReserve(): void {
    const role = (this.authService.userRole() || '').toUpperCase();
    if (role === 'PHARMACIE' || role === 'PHARMACIEN') {
      this.router.navigate(['/vetpharma/stocks']);
    } else {
      this.router.navigate(['/vetpharma/reserver']);
    }
  }

  hideImg(e: Event): void {
    (e.target as HTMLElement).style.display = 'none';
  }

  onPetsError(e: Event): void {
    (e.target as HTMLImageElement).src = 'assets/images/dogcat.png';
  }

  onMedImgErr(e: Event): void {
    (e.target as HTMLImageElement).src = 'assets/images/med-amoxicilline.webp';
  }

  onPharmaImgErr(e: Event): void {
    (e.target as HTMLImageElement).src = 'assets/images/medivet-logo-80.png';
  }

  private resolveProductImage(nom: string, categorie: string): string {
    const n = nom.toLowerCase();
    if (n.includes('amoxicilline')) return 'assets/images/med-amoxicilline.webp';
    if (n.includes('frontline') || n.includes('ivermectine')) return 'assets/images/med-ivermectine.png';
    if (n.includes('vanguard') || n.includes('vaccin') || n.includes('doxycycline')) return 'assets/images/med-doxycycline.png';
    if (n.includes('praziquantel')) return 'assets/images/med-praziquantel.png';
    if (n.includes('meloxicam')) return 'assets/images/med-meloxicam.png';
    return 'assets/images/med-amoxicilline.webp';
  }
}
