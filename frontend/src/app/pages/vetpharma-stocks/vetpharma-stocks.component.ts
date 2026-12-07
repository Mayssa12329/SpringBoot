import { Component, OnInit, OnDestroy, computed, inject, signal, WritableSignal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { catchError, forkJoin, of } from 'rxjs';
import { SearchService } from '../../services/search.service';
import { AuthService } from '../../services/auth.service';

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
  imageUrl?: string | null;
}

interface PharmacieItem {
  pharmacieId: number;
  nom: string;
  adresse: string;
  ville: string;
  telephone: string;
  imageUrl?: string | null;
}

interface StockStats {
  totalProduits: number;
  quantiteTotale: number;
  produitsEnRupture: number;
  stockFaible: number;
  reservationsEnAttente: number;
  commandesDuMois: number;
}

interface StockRow {
  stockId: number;
  produitId: number;
  nom: string;
  subtitle: string;
  description: string;
  categorie: string;
  unite: string;
  pharmacieId: number;
  pharmacieNom: string;
  quantiteDispo: number;
  newStock: number;
  statut: string;
  unitPrice: number;
  prixDt: string;
  imageUrl: string;
  updating: boolean;
}

@Component({
  selector: 'app-vetpharma-stocks',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="stocks-page">

      <!-- ══════════════ 1. HERO BANNER ══════════════ -->
      <section class="stocks-banner">
        <div class="banner-bg" aria-hidden="true">
          <img
            src="assets/images/stock-banner-bg.webp"
            alt=""
            class="banner-bg-img"
            (error)="hideOnErr($event)"
          />
        </div>

        <div class="banner-left">
          <div class="chart-badge">
            <img
              src="assets/images/stock-chart-icon.webp"
              alt="Gestion des Stocks"
              class="chart-img"
              (error)="hideOnErr($event)"
            />
          </div>
          <div class="banner-text">
            <h1 class="banner-title">Gestion des Stocks</h1>
            <p class="banner-subtitle">Mettez à jour vos stocks en temps réel</p>
          </div>
        </div>

        <div class="banner-right">
          <img
            src="assets/images/stock-hero-pets.webp"
            alt="Chien et chat"
            class="hero-pets-img"
            (error)="hideOnErr($event)"
          />
          <div class="banner-heart-deco" aria-hidden="true">
            <svg viewBox="0 0 64 58" fill="none" stroke="#059669" stroke-width="2.4" width="54" height="48">
              <path d="M32 52 C32 52 6 36 6 18 C6 9 13 3 21 3 C26.5 3 30.5 6 32 9.5 C33.5 6 37.5 3 43 3 C51 3 58 9 58 18 C58 36 32 52 32 52 Z"/>
              <line x1="32" y1="18" x2="32" y2="32" stroke-width="3" stroke-linecap="round"/>
              <line x1="25" y1="25" x2="39" y2="25" stroke-width="3" stroke-linecap="round"/>
            </svg>
          </div>
        </div>
      </section>

      <!-- ══════════════ 2. KPI CARDS ROW ══════════════ -->
      <section class="kpi-grid">
        <!-- Total Produits -->
        <div class="kpi-card">
          <div class="kpi-icon-circle mint">
            <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" width="22" height="22">
              <line x1="8.5" y1="15.5" x2="15.5" y2="8.5"></line>
              <path d="M10.5 4.5l-6 6a5 5 0 0 0 7.07 7.07l6-6a5 5 0 0 0-7.07-7.07z"></path>
            </svg>
          </div>
          <div class="kpi-body">
            <span class="kpi-label">Total Produits</span>
            <div class="kpi-value-row">
              <span class="kpi-value">{{ totalProduits() }}</span>
            </div>
          </div>
        </div>

        <!-- Quantité totale disponible -->
        <div class="kpi-card">
          <div class="kpi-icon-circle mint">
            <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" width="22" height="22">
              <path d="M20 7L9 18l-5-5"/>
            </svg>
          </div>
          <div class="kpi-body">
            <span class="kpi-label">Quantité totale disponible</span>
            <div class="kpi-value-row">
              <span class="kpi-value">{{ quantiteTotaleDispo() }}</span>
            </div>
          </div>
        </div>

        <!-- Produits en rupture -->
        <div class="kpi-card">
          <div class="kpi-icon-circle amber">
            <svg viewBox="0 0 24 24" fill="none" stroke="#dc2626" stroke-width="2.2" width="22" height="22">
              <circle cx="12" cy="12" r="9"/>
              <line x1="12" y1="8" x2="12" y2="13"/>
              <line x1="12" y1="16.5" x2="12" y2="16.5"/>
            </svg>
          </div>
          <div class="kpi-body">
            <span class="kpi-label">Produits en rupture</span>
            <div class="kpi-value-row">
              <span class="kpi-value red">{{ produitsEnRuptureCount() }}</span>
            </div>
          </div>
        </div>

        <!-- Stock Faible -->
        <div class="kpi-card">
          <div class="kpi-icon-circle amber">
            <svg viewBox="0 0 24 24" fill="none" stroke="#d97706" stroke-width="2" width="22" height="22">
              <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
              <polyline points="3.27 6.96 12 12.01 20.73 6.96"/>
              <line x1="12" y1="22.08" x2="12" y2="12"/>
            </svg>
          </div>
          <div class="kpi-body">
            <span class="kpi-label">Stock Faible</span>
            <div class="kpi-value-row">
              <span class="kpi-value red">{{ stockFaibleCount() }}</span>
              <span class="kpi-warn">⚠</span>
            </div>
          </div>
        </div>

        <!-- Réservations en attente -->
        <div class="kpi-card">
          <div class="kpi-icon-circle mint">
            <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" width="22" height="22">
              <circle cx="12" cy="12" r="9"/>
              <polyline points="12 7 12 12 15.5 14"/>
            </svg>
          </div>
          <div class="kpi-body">
            <span class="kpi-label">Réservations en attente</span>
            <div class="kpi-value-row">
              <span class="kpi-value">{{ reservationsEnAttenteCount() }}</span>
            </div>
          </div>
        </div>

        <!-- Valeur du Stock -->
        <div class="kpi-card">
          <div class="kpi-icon-circle mint">
            <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" width="22" height="22">
              <polyline points="23 6 13.5 15.5 8.5 10.5 1 18"></polyline>
              <polyline points="17 6 23 6 23 12"></polyline>
            </svg>
          </div>
          <div class="kpi-body">
            <span class="kpi-label">Valeur du Stock</span>
            <div class="kpi-value-row">
              <span class="kpi-value">{{ totalValeurDt() }}</span>
            </div>
          </div>
        </div>

        <!-- Commandes du Mois -->
        <div class="kpi-card">
          <div class="kpi-icon-circle mint">
            <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" width="22" height="22">
              <circle cx="9" cy="21" r="1"></circle>
              <circle cx="20" cy="21" r="1"></circle>
              <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
            </svg>
          </div>
          <div class="kpi-body">
            <span class="kpi-label">Commandes du Mois</span>
            <div class="kpi-value-row">
              <span class="kpi-value">{{ commandesCount() }}</span>
            </div>
          </div>
        </div>
      </section>

      <!-- ══════════════ 3. PRODUITS EN STOCK TABLE ══════════════ -->
      <section class="stocks-table-card">
        <!-- Dark Emerald Header Bar -->
        <div class="table-top-bar">
          <div class="table-title-wrap">
            <svg viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" width="22" height="22">
              <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
              <polyline points="3.27 6.96 12 12.01 20.73 6.96"/>
              <line x1="12" y1="22.08" x2="12" y2="12"/>
            </svg>
            <h2>Produits en Stock</h2>
          </div>

          <div class="table-actions-wrap">
            <div class="table-search-box">
              <svg viewBox="0 0 24 24" fill="none" stroke="#64748b" stroke-width="2" width="16" height="16">
                <circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
              </svg>
              <input
                type="text"
                placeholder="Rechercher un produit..."
                [(ngModel)]="localSearch"
                (ngModelChange)="currentPage.set(1)"
                class="table-search-input"
              />
            </div>

            <button type="button" class="btn-add-product" (click)="openPharmaModal()">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="15" height="15">
                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
              </svg>
              Nouvelle pharmacie
            </button>

            <button type="button" class="btn-add-product secondary" (click)="openPharmaList()">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" width="15" height="15">
                <rect x="3" y="3" width="7" height="7" rx="1.5"/>
                <rect x="14" y="3" width="7" height="7" rx="1.5"/>
                <rect x="3" y="14" width="7" height="7" rx="1.5"/>
                <rect x="14" y="14" width="7" height="7" rx="1.5"/>
              </svg>
              Gérer les pharmacies
            </button>

            <button type="button" class="btn-add-product" (click)="openAddModal()">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="15" height="15">
                <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
              </svg>
              Ajouter un produit
            </button>
          </div>
        </div>

        <!-- Table Content -->
        @if (loading()) {
          <div class="state-box">
            <div class="spinner"></div>
            <span>Chargement des stocks...</span>
          </div>
        } @else if (filteredStocks().length === 0) {
          <div class="state-box">
            <p>Aucun produit en stock trouvé.</p>
          </div>
        } @else {
          <div class="table-scroll">
            <table class="stocks-table">
              <thead>
                <tr>
                  <th>Produit</th>
                  <th class="center">Stock Actuel</th>
                  <th class="center">Nouveau Stock</th>
                  <th class="center">Prix (DT)</th>
                  <th class="center">Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (row of paginatedStocks(); track row.stockId) {
                  <tr>
                    <!-- Produit -->
                    <td>
                      <div class="prod-cell">
                        <div class="prod-thumb-wrap">
                          <img
                            [src]="row.imageUrl"
                            [alt]="row.nom"
                            class="prod-thumb"
                            (error)="onImgErr($event)"
                          />
                        </div>
                        <div class="prod-meta">
                          <span class="prod-name">{{ row.nom }}</span>
                          <span class="prod-sub">{{ row.subtitle }}</span>
                        </div>
                      </div>
                    </td>

                    <!-- Stock Actuel -->
                    <td class="center">
                      <span
                        class="stock-pill"
                        [class.pill-ok]="row.quantiteDispo > 40"
                        [class.pill-warn]="row.quantiteDispo > 0 && row.quantiteDispo <= 40"
                        [class.pill-danger]="row.quantiteDispo === 0"
                      >
                        {{ row.quantiteDispo }}
                      </span>
                    </td>

                    <!-- Nouveau Stock -->
                    <td class="center">
                      <input
                        type="number"
                        min="0"
                        class="new-stock-input"
                        [(ngModel)]="row.newStock"
                      />
                    </td>

                    <!-- Prix (DT) -->
                    <td class="center">
                      <span class="price-text">{{ row.prixDt }}</span>
                    </td>

                    <!-- Actions -->
                    <td class="center">
                      <div class="actions-cell">
                        <button
                          type="button"
                          class="btn-update"
                          [disabled]="row.updating"
                          (click)="updateRowStock(row)"
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" width="14" height="14">
                            <polyline points="23 4 23 10 17 10"/>
                            <polyline points="1 20 1 14 7 14"/>
                            <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>
                          </svg>
                          {{ row.updating ? 'Mise à jour...' : 'Mettre à jour' }}
                        </button>
                        <button
                          type="button"
                          class="btn-icon"
                          title="Modifier le produit"
                          (click)="openEditProduit(row)"
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15">
                            <path d="M12 20h9"/>
                            <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>
                          </svg>
                        </button>
                        <button
                          type="button"
                          class="btn-icon danger"
                          title="Supprimer le produit"
                          (click)="confirmDeleteProduit(row)"
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15">
                            <polyline points="3 6 5 6 21 6"/>
                            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                            <path d="M10 11v6M14 11v6"/>
                            <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                          </svg>
                        </button>
                        <button
                          type="button"
                          class="btn-more"
                          title="Détails pharmacie"
                          (click)="showRowInfo(row)"
                        >
                          •••
                        </button>
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <!-- Footer Pagination -->
          <div class="table-footer">
            <span class="footer-info">
              Affichage de {{ pageStart() }} à {{ pageEnd() }} sur {{ filteredStocks().length }} produits
            </span>
            <div class="pagination">
              <button
                type="button"
                class="page-btn"
                [disabled]="currentPage() === 1"
                (click)="goToPage(currentPage() - 1)"
              >&lsaquo;</button>
              @for (p of pageNumbers(); track p) {
                <button
                  type="button"
                  class="page-btn"
                  [class.active]="p === currentPage()"
                  (click)="goToPage(p)"
                >{{ p }}</button>
              }
              <button
                type="button"
                class="page-btn"
                [disabled]="currentPage() === totalPages()"
                (click)="goToPage(currentPage() + 1)"
              >&rsaquo;</button>
            </div>
          </div>
        }
      </section>

      <!-- ══════════════ 4. ADD / EDIT PRODUCT MODAL ══════════════ -->
      @if (showAddModal()) {
        <div class="modal-backdrop" (click)="closeAddModal()">
          <div class="modal-card" (click)="$event.stopPropagation()">
            <div class="modal-header">
              <h3>{{ editingProduitId ? 'Modifier le produit' : 'Ajouter un produit en stock' }}</h3>
              <button type="button" class="modal-close" (click)="closeAddModal()">✕</button>
            </div>
            <div class="modal-body">
              <div class="form-group">
                <label>Nom du produit *</label>
                <input type="text" [(ngModel)]="newProdNom" placeholder="Ex: Amoxicilline 250mg" class="modal-input" />
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label>Catégorie *</label>
                  <select [(ngModel)]="newProdCategorie" class="modal-input">
                    @for (cat of categorieOptions; track cat) {
                      <option [value]="cat">{{ cat }}</option>
                    }
                    @if (!categorieOptions.includes(newProdCategorie)) {
                      <option [value]="newProdCategorie">{{ newProdCategorie }}</option>
                    }
                  </select>
                </div>
                <div class="form-group">
                  <label>Unité *</label>
                  <select [(ngModel)]="newProdUnite" class="modal-input">
                    @for (u of uniteOptions; track u) {
                      <option [value]="u">{{ u }}</option>
                    }
                    @if (!uniteOptions.includes(newProdUnite)) {
                      <option [value]="newProdUnite">{{ newProdUnite }}</option>
                    }
                  </select>
                </div>
              </div>
              @if (!editingProduitId) {
                <div class="form-row">
                  <div class="form-group">
                    <label>Pharmacie *</label>
                    <select [(ngModel)]="newProdPharmacieId" class="modal-input">
                      @for (ph of pharmacies(); track ph.pharmacieId) {
                        <option [ngValue]="ph.pharmacieId">{{ ph.nom }} ({{ ph.ville }})</option>
                      }
                    </select>
                  </div>
                  <div class="form-group">
                    <label>Stock initial *</label>
                    <input type="number" min="0" [(ngModel)]="newProdQuantite" class="modal-input" />
                  </div>
                </div>
              }
              <div class="form-group">
                <label>Prix unitaire (DT)</label>
                <input type="number" min="0" step="0.01" [(ngModel)]="newProdPrix" placeholder="Ex: 12.50" class="modal-input" />
              </div>
              <div class="form-group">
                <label>Description</label>
                <input type="text" [(ngModel)]="newProdDescription" placeholder="Description courte..." class="modal-input" />
              </div>
              <div class="form-group">
                <label>{{ editingProduitId ? 'Nouvelle image du produit (facultatif)' : 'Image du produit (facultatif, 5 Mo maximum)' }}</label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  class="modal-input"
                  (change)="onProductImageSelected($event)"
                />
                @if (newProdImagePreview()) {
                  <img [src]="newProdImagePreview()" [alt]="'Aperçu de ' + newProdNom" class="product-image-preview" />
                }
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn-cancel" (click)="closeAddModal()">Annuler</button>
              <button type="button" class="btn-save" [disabled]="savingProduct()" (click)="submitNewProduct()">
                {{ savingProduct() ? 'Enregistrement...' : 'Enregistrer' }}
              </button>
            </div>
          </div>
        </div>
      }

      <!-- ══════════════ 5. ADD / EDIT PHARMACY MODAL ══════════════ -->
      @if (showPharmaModal()) {
        <div class="modal-backdrop" (click)="closePharmaModal()">
          <div class="modal-card" (click)="$event.stopPropagation()">
            <div class="modal-header">
              <h3>{{ editingPharmaId ? 'Modifier la pharmacie' : 'Enregistrer une pharmacie' }}</h3>
              <button type="button" class="modal-close" (click)="closePharmaModal()">✕</button>
            </div>
            <div class="modal-body">
              <div class="form-group">
                <label>Nom de la pharmacie *</label>
                <input type="text" [(ngModel)]="newPharmaNom" placeholder="Ex: Pharmacie Vétérinaire Centrale" class="modal-input" />
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label>Ville *</label>
                  <input type="text" [(ngModel)]="newPharmaVille" placeholder="Ex: Paris" class="modal-input" />
                </div>
                <div class="form-group">
                  <label>Téléphone</label>
                  <input type="text" [(ngModel)]="newPharmaTel" placeholder="Ex: 0102030405" class="modal-input" />
                </div>
              </div>
              <div class="form-group">
                <label>Adresse</label>
                <input type="text" [(ngModel)]="newPharmaAdresse" placeholder="Ex: 12 Rue de la Paix" class="modal-input" />
              </div>
              <div class="form-group">
                <label>{{ editingPharmaId ? 'Nouvelle image de la pharmacie (facultatif)' : 'Image de la pharmacie (facultatif, 5 Mo maximum)' }}</label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  class="modal-input"
                  (change)="onPharmaImageSelected($event)"
                />
                @if (newPharmaImagePreview()) {
                  <img [src]="newPharmaImagePreview()" [alt]="'Aperçu de ' + newPharmaNom" class="product-image-preview" />
                }
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn-cancel" (click)="closePharmaModal()">Annuler</button>
              <button type="button" class="btn-save" [disabled]="savingPharma()" (click)="submitNewPharma()">
                {{ savingPharma() ? 'Enregistrement...' : 'Enregistrer' }}
              </button>
            </div>
          </div>
        </div>
      }

      <!-- ══════════════ 6. PHARMACY MANAGEMENT MODAL ══════════════ -->
      @if (showPharmaListModal()) {
        <div class="modal-backdrop" (click)="closePharmaList()">
          <div class="modal-card" (click)="$event.stopPropagation()">
            <div class="modal-header">
              <h3>Mes pharmacies</h3>
              <button type="button" class="modal-close" (click)="closePharmaList()">✕</button>
            </div>
            <div class="modal-body">
              @if (pharmacies().length === 0) {
                <p class="empty-note">Aucune pharmacie enregistrée pour le moment.</p>
              } @else {
                <ul class="pharma-list">
                  @for (ph of pharmacies(); track ph.pharmacieId) {
                    <li class="pharma-item">
                      @if (ph.imageUrl) {
                        <img [src]="ph.imageUrl" [alt]="ph.nom" class="pharma-thumb" (error)="hideOnErr($event)" />
                      } @else {
                        <span class="pharma-thumb placeholder">
                          <svg viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2" width="20" height="20">
                            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
                          </svg>
                        </span>
                      }
                      <div class="pharma-meta">
                        <span class="pharma-name">{{ ph.nom }}</span>
                        <span class="pharma-sub">{{ ph.ville }}@if (ph.telephone) { • {{ ph.telephone }} }</span>
                      </div>
                      <div class="pharma-actions">
                        <button type="button" class="btn-icon" title="Modifier la pharmacie" (click)="openEditPharma(ph)">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15">
                            <path d="M12 20h9"/>
                            <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>
                          </svg>
                        </button>
                        <button type="button" class="btn-icon danger" title="Supprimer la pharmacie" (click)="confirmDeletePharma(ph)">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15">
                            <polyline points="3 6 5 6 21 6"/>
                            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                            <path d="M10 11v6M14 11v6"/>
                            <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                          </svg>
                        </button>
                      </div>
                    </li>
                  }
                </ul>
              }
            </div>
            <div class="modal-footer">
              <button type="button" class="btn-cancel" (click)="closePharmaList()">Fermer</button>
              <button type="button" class="btn-save" (click)="openPharmaModalFromList()">Nouvelle pharmacie</button>
            </div>
          </div>
        </div>
      }

      <!-- Toast -->
      @if (toastMsg()) {
        <div class="toast" [class.toast-error]="toastError()">
          {{ toastMsg() }}
        </div>
      }

    </div>
  `,
  styles: [`
    .stocks-page {
      display: flex;
      flex-direction: column;
      gap: 18px;
      font-family: 'Plus Jakarta Sans', 'Inter', 'Segoe UI', sans-serif;
      color: #091e3a;
      padding-bottom: 24px;
    }

    /* ══════════ 1. HERO BANNER ══════════ */
    .stocks-banner {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-radius: 20px;
      min-height: 132px;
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
      gap: 20px;
    }

    .chart-badge {
      width: 68px;
      height: 68px;
      border-radius: 18px;
      background: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 6px 18px rgba(5, 150, 105, 0.14);
      flex-shrink: 0;
    }

    .chart-img {
      width: 46px;
      height: 46px;
      object-fit: contain;
    }

    .banner-title {
      font-size: 1.85rem;
      font-weight: 800;
      color: #091e3a;
      margin: 0 0 4px 0;
      letter-spacing: -0.4px;
    }

    .banner-subtitle {
      font-size: 0.96rem;
      color: #334155;
      margin: 0;
      font-weight: 500;
    }

    .banner-right {
      position: relative;
      z-index: 2;
      display: flex;
      align-items: flex-end;
      gap: 16px;
      height: 112px;
    }

    .hero-pets-img {
      height: 126px;
      width: auto;
      object-fit: contain;
      margin-bottom: -20px;
    }

    .banner-heart-deco {
      align-self: center;
      opacity: 0.85;
    }

    /* ══════════ 2. KPI CARDS ══════════ */
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 16px;
    }

    .kpi-card {
      background: #ffffff;
      border-radius: 16px;
      padding: 16px 20px;
      display: flex;
      align-items: center;
      gap: 14px;
      box-shadow: 0 3px 14px rgba(15, 23, 42, 0.04);
      border: 1px solid #f1f5f9;
    }

    .kpi-icon-circle {
      width: 46px;
      height: 46px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      &.mint { background: #e8f8f0; }
      &.amber { background: #fef3c7; }
    }

    .kpi-body {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .kpi-label {
      font-size: 0.78rem;
      color: #64748b;
      font-weight: 600;
    }

    .kpi-value-row {
      display: flex;
      align-items: baseline;
      gap: 8px;
    }

    .kpi-value {
      font-size: 1.4rem;
      font-weight: 800;
      color: #091e3a;
      &.red { color: #dc2626; }
    }

    .kpi-trend.green {
      font-size: 0.78rem;
      font-weight: 700;
      color: #059669;
    }

    .kpi-warn {
      font-size: 0.95rem;
      color: #dc2626;
    }

    /* ══════════ 3. TABLE CARD ══════════ */
    .stocks-table-card {
      background: #ffffff;
      border-radius: 18px;
      box-shadow: 0 4px 20px rgba(15, 23, 42, 0.05);
      border: 1px solid #edf2f7;
      overflow: hidden;
    }

    .table-top-bar {
      background: linear-gradient(90deg, #065f46 0%, #059669 100%);
      padding: 14px 22px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      flex-wrap: wrap;
    }

    .table-title-wrap {
      display: flex;
      align-items: center;
      gap: 10px;
      h2 {
        color: #ffffff;
        font-size: 1.1rem;
        font-weight: 700;
        margin: 0;
      }
    }

    .table-actions-wrap {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }

    .table-search-box {
      display: flex;
      align-items: center;
      gap: 8px;
      background: #ffffff;
      border-radius: 9999px;
      padding: 7px 14px;
      width: 240px;
    }

    .table-search-input {
      border: none;
      outline: none;
      font-size: 0.84rem;
      color: #0f172a;
      width: 100%;
      background: transparent;
    }

    .btn-add-product {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 8px 18px;
      border-radius: 9999px;
      border: 1.5px solid rgba(255,255,255,0.25);
      background: #10b981;
      color: #ffffff;
      font-size: 0.85rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s ease;
      &:hover { background: #0d9468; transform: translateY(-1px); }
    }

    .table-scroll {
      overflow-x: auto;
    }

    .stocks-table {
      width: 100%;
      border-collapse: collapse;

      thead tr {
        background: #e6f9f1;
      }

      th {
        padding: 13px 20px;
        font-size: 0.86rem;
        font-weight: 700;
        color: #0b3b2c;
        text-align: left;
        &.center { text-align: center; }
      }

      td {
        padding: 14px 20px;
        border-bottom: 1px solid #f1f5f9;
        vertical-align: middle;
        &.center { text-align: center; }
      }

      tbody tr:hover {
        background: #fafdfb;
      }
    }

    .prod-cell {
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .prod-thumb-wrap {
      width: 50px;
      height: 38px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .prod-thumb {
      max-width: 50px;
      max-height: 38px;
      object-fit: contain;
      border-radius: 6px;
    }

    .prod-meta {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .prod-name {
      font-size: 0.92rem;
      font-weight: 700;
      color: #091e3a;
    }

    .prod-sub {
      font-size: 0.78rem;
      color: #64748b;
    }

    .stock-pill {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 44px;
      padding: 4px 12px;
      border-radius: 9999px;
      font-size: 0.86rem;
      font-weight: 800;
      &.pill-ok { background: #dcfce7; color: #15803d; }
      &.pill-warn { background: #fef3c7; color: #b45309; }
      &.pill-danger { background: #fee2e2; color: #b91c1c; }
    }

    .new-stock-input {
      width: 84px;
      padding: 7px 10px;
      border: 1.5px solid #e2e8f0;
      border-radius: 9999px;
      text-align: center;
      font-size: 0.88rem;
      font-weight: 600;
      color: #091e3a;
      background: #ffffff;
      outline: none;
      transition: border-color 0.2s;
      &:focus { border-color: #059669; }
    }

    .price-text {
      font-size: 0.9rem;
      font-weight: 700;
      color: #091e3a;
      white-space: nowrap;
    }

    .actions-cell {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
    }

    .btn-update {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 8px 16px;
      border-radius: 9999px;
      border: none;
      background: linear-gradient(135deg, #059669, #047857);
      color: #ffffff;
      font-size: 0.82rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s ease;
      white-space: nowrap;
      &:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(5, 150, 105, 0.28); }
      &:disabled { opacity: 0.6; cursor: not-allowed; }
    }

    .btn-more {
      width: 30px;
      height: 30px;
      border-radius: 50%;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      color: #64748b;
      font-size: 0.72rem;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      &:hover { background: #f8fafc; color: #0f172a; }
    }

    .btn-add-product.secondary {
      background: rgba(255, 255, 255, 0.12);
      border-color: rgba(255, 255, 255, 0.4);
      &:hover { background: rgba(255, 255, 255, 0.24); }
    }

    .btn-icon {
      width: 30px;
      height: 30px;
      border-radius: 50%;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      color: #475569;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: all 0.18s ease;
      &:hover { background: #ecfdf5; color: #047857; border-color: #a7f3d0; }
      &.danger:hover { background: #fef2f2; color: #dc2626; border-color: #fecaca; }
    }

    .pharma-list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 10px;
      max-height: 320px;
      overflow-y: auto;
    }

    .pharma-item {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 10px 12px;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      background: #ffffff;
    }

    .pharma-thumb {
      width: 46px;
      height: 46px;
      border-radius: 12px;
      object-fit: cover;
      flex-shrink: 0;
      border: 1px solid #e2e8f0;

      &.placeholder {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: #f8fafc;
      }
    }

    .pharma-meta {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
      flex: 1;
    }

    .pharma-name {
      font-size: 0.9rem;
      font-weight: 700;
      color: #0f172a;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .pharma-sub {
      font-size: 0.78rem;
      color: #64748b;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .pharma-actions {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }

    .empty-note {
      margin: 0;
      font-size: 0.85rem;
      color: #64748b;
      text-align: center;
      padding: 12px 0;
    }

    .table-footer {
      padding: 14px 22px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: #ffffff;
    }

    .footer-info {
      font-size: 0.82rem;
      color: #64748b;
    }

    .pagination {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .page-btn {
      width: 30px;
      height: 30px;
      border-radius: 50%;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      color: #475569;
      font-size: 0.82rem;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      &.active {
        background: #059669;
        color: #ffffff;
        border-color: #059669;
      }
      &:disabled { opacity: 0.45; cursor: not-allowed; }
    }

    .state-box {
      padding: 42px 20px;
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

    /* ══════════ 4. MODAL ══════════ */
    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.45);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
      padding: 16px;
    }

    .modal-card {
      background: #ffffff;
      border-radius: 20px;
      width: 100%;
      max-width: 480px;
      box-shadow: 0 20px 45px rgba(15, 23, 42, 0.2);
      overflow: hidden;
    }

    .modal-header {
      padding: 18px 22px;
      background: #065f46;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: space-between;
      h3 { margin: 0; font-size: 1.05rem; font-weight: 700; }
    }

    .modal-close {
      background: none;
      border: none;
      color: #ffffff;
      font-size: 1.1rem;
      cursor: pointer;
    }

    .modal-body {
      padding: 20px 22px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .form-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }

    .form-group {
      display: flex;
      flex-direction: column;
      gap: 5px;
      label { font-size: 0.8rem; font-weight: 700; color: #334155; }
    }

    .modal-input {
      padding: 9px 12px;
      border: 1.5px solid #e2e8f0;
      border-radius: 10px;
      font-size: 0.88rem;
      outline: none;
      &:focus { border-color: #059669; }
    }

    .product-image-preview {
      width: 96px;
      height: 96px;
      object-fit: cover;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
    }

    .modal-footer {
      padding: 14px 22px;
      border-top: 1px solid #f1f5f9;
      display: flex;
      justify-content: flex-end;
      gap: 10px;
    }

    .btn-cancel {
      padding: 8px 16px;
      border-radius: 9999px;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      color: #475569;
      font-weight: 600;
      cursor: pointer;
    }

    .btn-save {
      padding: 8px 20px;
      border-radius: 9999px;
      border: none;
      background: #059669;
      color: #ffffff;
      font-weight: 700;
      cursor: pointer;
      &:disabled { opacity: 0.6; }
    }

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

    @media (max-width: 1100px) {
      .kpi-grid { grid-template-columns: repeat(2, 1fr); }
    }
    @media (max-width: 640px) {
      .kpi-grid { grid-template-columns: 1fr; }
      .banner-right { display: none; }
    }
  `]
})
export class VetPharmaStocksComponent implements OnInit, OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly searchService = inject(SearchService);
  private readonly authService = inject(AuthService);

  // Flux temps réel des stocks poussé par VetPharmaService (gRPC) puis relayé
  // par l'API Gateway en Server-Sent Events (Gap 2).
  private stockStream?: EventSource;

  loading = signal(true);
  rows = signal<StockRow[]>([]);
  pharmacies = signal<PharmacieItem[]>([]);
  stats = signal<StockStats>({ totalProduits: 0, quantiteTotale: 0, produitsEnRupture: 0, stockFaible: 0, reservationsEnAttente: 0, commandesDuMois: 0 });

  localSearch = '';
  currentPage = signal(1);
  readonly pageSize = 6;

  // Modal state
  showAddModal = signal(false);
  savingProduct = signal(false);
  showPharmaModal = signal(false);
  savingPharma = signal(false);
  showPharmaListModal = signal(false);
  // Identifiants non nuls lorsque le modal sert à modifier un élément existant.
  editingProduitId: number | null = null;
  editingPharmaId: number | null = null;
  newPharmaNom = '';
  newPharmaVille = '';
  newPharmaAdresse = '';
  newPharmaTel = '';
  newPharmaImage: File | null = null;
  newPharmaImagePreview = signal<string | null>(null);
  newProdNom = '';
  newProdCategorie = 'Antibiotique';
  newProdUnite = 'comprimé';
  newProdPharmacieId: number | null = null;
  newProdQuantite = 50;
  newProdPrix = 0;
  newProdDescription = '';
  newProdImage: File | null = null;
  newProdImagePreview = signal<string | null>(null);

  readonly categorieOptions = ['Antibiotique', 'Antiparasitaires', 'AINS', 'Hygiène', 'Compléments & Soins', 'Vaccin'];
  readonly uniteOptions = ['comprimé', 'ml', 'pipette', 'dose'];

  // Toast
  toastMsg = signal('');
  toastError = signal(false);

  readonly filteredStocks = computed(() => {
    const q = (this.localSearch || this.searchService.query() || '').toLowerCase().trim();
    const list = this.rows();
    if (!q) return list;
    return list.filter(r =>
      r.nom.toLowerCase().includes(q) ||
      r.subtitle.toLowerCase().includes(q) ||
      r.pharmacieNom.toLowerCase().includes(q)
    );
  });

  readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredStocks().length / this.pageSize))
  );

  readonly pageNumbers = computed(() =>
    Array.from({ length: this.totalPages() }, (_, i) => i + 1)
  );

  readonly paginatedStocks = computed(() => {
    const page = Math.min(this.currentPage(), this.totalPages());
    const start = (page - 1) * this.pageSize;
    return this.filteredStocks().slice(start, start + this.pageSize);
  });

  readonly pageStart = computed(() =>
    this.filteredStocks().length === 0 ? 0 : (this.currentPage() - 1) * this.pageSize + 1
  );

  readonly pageEnd = computed(() =>
    Math.min(this.currentPage() * this.pageSize, this.filteredStocks().length)
  );

  readonly totalProduits = computed(() =>
    this.stats().totalProduits || this.rows().length
  );

  // Indicateurs calculés par le backend (scopés sur la pharmacie connectée)
  readonly quantiteTotaleDispo = computed(() => this.stats().quantiteTotale);
  readonly produitsEnRuptureCount = computed(() => this.stats().produitsEnRupture);
  readonly reservationsEnAttenteCount = computed(() => this.stats().reservationsEnAttente);

  readonly stockFaibleCount = computed(() => this.stats().stockFaible);

  readonly totalValeurDt = computed(() => {
    const priced = this.rows().filter(r => r.unitPrice > 0);
    if (priced.length === 0) return '—';
    const sum = priced.reduce((acc, r) => acc + r.quantiteDispo * r.unitPrice, 0);
    return `${sum.toFixed(3)} DT`;
  });

  readonly commandesCount = computed(() => this.stats().commandesDuMois);

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.loading.set(true);
    // Le dashboard est scopé sur la pharmacie du compte connecté : le backend
    // résout la pharmacie via le JWT (mine=true) puis renvoie ses stocks et ses stats.
    const headers = this.authHeaders();
    forkJoin({
      catalogue: this.http.get<CatalogueItem[]>('/api/v1/produits/catalogue?mine=true', { headers }).pipe(catchError(() => of([]))),
      pharmacies: this.http.get<PharmacieItem[]>('/api/v1/produits/pharmacies?mine=true', { headers }).pipe(catchError(() => of([]))),
      stats: this.http.get<StockStats>('/api/v1/produits/stats', { headers }).pipe(
        catchError(() => of({ totalProduits: 0, quantiteTotale: 0, produitsEnRupture: 0, stockFaible: 0, reservationsEnAttente: 0, commandesDuMois: 0 }))
      )
    }).subscribe(({ catalogue, pharmacies, stats }) => {
      this.pharmacies.set(pharmacies);
      if (pharmacies.length > 0 && !this.newProdPharmacieId) {
        this.newProdPharmacieId = pharmacies[0].pharmacieId;
      }
      this.stats.set(stats);

      const mapped: StockRow[] = catalogue.map(item => {
        const prix = (item.prix === null || item.prix === undefined) ? null : Number(item.prix);
        return {
          stockId: item.stockId,
          produitId: item.produitId,
          nom: item.nom,
          subtitle: item.categorie || item.description || 'Produit vétérinaire',
          description: item.description || '',
          categorie: item.categorie,
          unite: item.unite,
          pharmacieId: item.pharmacieId,
          pharmacieNom: item.pharmacieNom,
          quantiteDispo: item.quantiteDispo,
          newStock: item.quantiteDispo,
          statut: item.statut,
          unitPrice: prix === null ? 0 : prix,
          prixDt: prix === null ? '—' : `${prix.toFixed(2)} DT`,
          imageUrl: item.imageUrl || this.resolveImage(item.nom, item.categorie),
          updating: false
        };
      });
      this.rows.set(mapped);
      this.loading.set(false);
      // Abonnement au flux temps réel de la pharmacie connectée (0 = toutes).
      this.openStockStream(pharmacies.length > 0 ? pharmacies[0].pharmacieId : 0);
    });
  }

  ngOnDestroy(): void {
    this.closeStockStream();
  }

  /**
   * Ouvre le flux SSE `/api/v1/vetpharma/stocks/stream` (API Gateway → gRPC SuivreStocks).
   * Chaque mise à jour de stock poussée par VetPharmaService met à jour la ligne concernée.
   */
  private openStockStream(pharmacieId: number): void {
    this.closeStockStream();
    if (typeof EventSource === 'undefined') {
      return;
    }
    const source = new EventSource(`/api/v1/vetpharma/stocks/stream?pharmacieId=${pharmacieId}`);
    source.addEventListener('stock', (event) => this.applyStockEvent(event as MessageEvent));
    this.stockStream = source;
  }

  private applyStockEvent(event: MessageEvent): void {
    try {
      const stock = JSON.parse(event.data) as { stockId: number; quantiteDispo: number; statut: string };
      if (stock?.stockId == null) {
        return;
      }
      this.rows.set(this.rows().map(row =>
        row.stockId === stock.stockId
          ? { ...row, quantiteDispo: stock.quantiteDispo, newStock: stock.quantiteDispo, statut: stock.statut }
          : row
      ));
    } catch {
      // Événement non exploitable : ignoré (le prochain rafraîchissement corrigera l'état).
    }
  }

  private closeStockStream(): void {
    this.stockStream?.close();
    this.stockStream = undefined;
  }

  updateRowStock(row: StockRow): void {
    if (row.newStock == null || row.newStock < 0) {
      this.toast('Veuillez saisir une quantité valide (>= 0)', true);
      return;
    }
    row.updating = true;
    this.http.put<CatalogueItem>(`/api/v1/produits/stocks/${row.stockId}`, { quantite: row.newStock }, { headers: this.authHeaders() })
      .pipe(catchError(() => {
        row.updating = false;
        this.toast('Erreur lors de la mise à jour du stock', true);
        return of(null);
      }))
      .subscribe(updated => {
        row.updating = false;
        if (updated) {
          row.quantiteDispo = updated.quantiteDispo;
          row.newStock = updated.quantiteDispo;
          row.statut = updated.statut;
          this.rows.set([...this.rows()]);
          this.toast(`Stock de "${row.nom}" mis à jour (${updated.quantiteDispo})`, false);
        }
      });
  }

  // ── Pharmacies ────────────────────────────────────────────────────────

  openPharmaList(): void {
    this.showPharmaListModal.set(true);
  }

  closePharmaList(): void {
    this.showPharmaListModal.set(false);
  }

  /** Ferme la liste puis ouvre le formulaire de création d'une pharmacie. */
  openPharmaModalFromList(): void {
    this.closePharmaList();
    this.openPharmaModal();
  }

  openPharmaModal(): void {
    this.editingPharmaId = null;
    this.newPharmaNom = '';
    this.newPharmaVille = '';
    this.newPharmaAdresse = '';
    this.newPharmaTel = '';
    this.newPharmaImage = null;
    this.newPharmaImagePreview.set(null);
    this.showPharmaModal.set(true);
  }

  openEditPharma(ph: PharmacieItem): void {
    this.editingPharmaId = ph.pharmacieId;
    this.newPharmaNom = ph.nom;
    this.newPharmaVille = ph.ville;
    this.newPharmaAdresse = ph.adresse;
    this.newPharmaTel = ph.telephone ?? '';
    this.newPharmaImage = null;
    // Image déjà stockée en PostgreSQL : affichée tant qu'aucun nouveau fichier n'est choisi.
    this.newPharmaImagePreview.set(ph.imageUrl ?? null);
    this.closePharmaList();
    this.showPharmaModal.set(true);
  }

  closePharmaModal(): void {
    this.showPharmaModal.set(false);
    this.editingPharmaId = null;
    this.newPharmaImage = null;
    this.newPharmaImagePreview.set(null);
  }

  onPharmaImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = this.readSelectedImage(input, this.newPharmaImagePreview);
    this.newPharmaImage = file;
    if (!file) {
      this.newPharmaImagePreview.set(this.editingPharmaId ? this.newPharmaImagePreview() : null);
    }
  }

  submitNewPharma(): void {
    if (!this.newPharmaNom.trim() || !this.newPharmaVille.trim()) {
      this.toast('Le nom et la ville de la pharmacie sont obligatoires', true);
      return;
    }
    this.savingPharma.set(true);
    const pharmacie = {
      nom: this.newPharmaNom.trim(),
      ville: this.newPharmaVille.trim(),
      adresse: this.newPharmaAdresse.trim(),
      telephone: this.newPharmaTel.trim()
    };
    const formData = new FormData();
    formData.append('pharmacie', new Blob([JSON.stringify(pharmacie)], { type: 'application/json' }));
    if (this.newPharmaImage) {
      formData.append('image', this.newPharmaImage, this.newPharmaImage.name);
    }

    const editingId = this.editingPharmaId;
    const request = editingId
      ? this.http.put<PharmacieItem>(`/api/v1/produits/pharmacies/${editingId}`, formData, { headers: this.authHeaders() })
      : this.http.post<PharmacieItem>('/api/v1/produits/pharmacies', formData, { headers: this.authHeaders() });

    request.pipe(catchError(() => {
      this.savingPharma.set(false);
      this.toast(editingId ? 'Erreur lors de la modification de la pharmacie' : 'Erreur lors de la création de la pharmacie', true);
      return of(null);
    })).subscribe(saved => {
      this.savingPharma.set(false);
      if (saved) {
        if (!editingId) {
          this.newProdPharmacieId = saved.pharmacieId;
        }
        this.closePharmaModal();
        this.toast(editingId
          ? `Pharmacie "${saved.nom}" mise à jour`
          : `Pharmacie "${saved.nom}" enregistrée`, false);
        this.loadData();
      }
    });
  }

  confirmDeletePharma(ph: PharmacieItem): void {
    const confirmed = confirm(`Supprimer la pharmacie "${ph.nom}" ?\nSes stocks et réservations associés seront également supprimés.`);
    if (!confirmed) {
      return;
    }
    this.http.delete<void>(`/api/v1/produits/pharmacies/${ph.pharmacieId}`, { headers: this.authHeaders() })
      .subscribe({
        next: () => {
          this.toast(`Pharmacie "${ph.nom}" supprimée`, false);
          this.loadData();
        },
        error: () => this.toast('Erreur lors de la suppression de la pharmacie', true)
      });
  }

  // ── Produits ──────────────────────────────────────────────────────────

  openAddModal(): void {
    if (this.pharmacies().length === 0) {
      this.toast('Veuillez d\'abord créer une pharmacie', true);
      this.openPharmaModal();
      return;
    }
    this.editingProduitId = null;
    this.newProdNom = '';
    this.newProdDescription = '';
    this.newProdCategorie = this.categorieOptions[0];
    this.newProdUnite = this.uniteOptions[0];
    this.newProdQuantite = 0;
    this.newProdPrix = 0;
    this.newProdImage = null;
    this.newProdImagePreview.set(null);
    this.showAddModal.set(true);
  }

  openEditProduit(row: StockRow): void {
    this.editingProduitId = row.produitId;
    this.newProdNom = row.nom;
    this.newProdDescription = row.description;
    this.newProdCategorie = row.categorie;
    this.newProdUnite = row.unite;
    this.newProdPrix = row.unitPrice;
    this.newProdImage = null;
    // Image déjà stockée en PostgreSQL : affichée tant qu'aucun nouveau fichier n'est choisi.
    this.newProdImagePreview.set(row.imageUrl || null);
    this.showAddModal.set(true);
  }

  closeAddModal(): void {
    this.showAddModal.set(false);
    this.editingProduitId = null;
    this.newProdImage = null;
    this.newProdImagePreview.set(null);
  }

  onProductImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const previous = this.editingProduitId ? this.newProdImagePreview() : null;
    const file = this.readSelectedImage(input, this.newProdImagePreview);
    this.newProdImage = file;
    if (!file) {
      this.newProdImagePreview.set(previous);
    }
  }

  submitNewProduct(): void {
    if (!this.newProdNom.trim()) {
      this.toast('Le nom du produit est obligatoire', true);
      return;
    }
    this.savingProduct.set(true);
    const produit = {
      nom: this.newProdNom.trim(),
      description: this.newProdDescription.trim() || this.newProdCategorie,
      categorie: this.newProdCategorie,
      unite: this.newProdUnite,
      prix: this.newProdPrix > 0 ? this.newProdPrix : null,
      pharmacieId: this.newProdPharmacieId,
      quantiteDispo: this.newProdQuantite
    };
    const formData = new FormData();
    formData.append('produit', new Blob([JSON.stringify(produit)], { type: 'application/json' }));
    if (this.newProdImage) {
      formData.append('image', this.newProdImage, this.newProdImage.name);
    }

    const editingId = this.editingProduitId;
    const request = editingId
      ? this.http.put<{ nom: string }>(`/api/v1/produits/${editingId}`, formData, { headers: this.authHeaders() })
      : this.http.post<{ nom: string }>('/api/v1/produits', formData, { headers: this.authHeaders() });

    request.pipe(catchError(() => {
      this.savingProduct.set(false);
      this.toast(editingId ? 'Erreur lors de la modification du produit' : 'Erreur lors de l\'ajout du produit', true);
      return of(null);
    })).subscribe(saved => {
      this.savingProduct.set(false);
      if (saved) {
        this.closeAddModal();
        this.toast(editingId
          ? `Produit "${saved.nom}" mis à jour`
          : `Produit "${saved.nom}" ajouté en stock`, false);
        this.loadData();
      }
    });
  }

  confirmDeleteProduit(row: StockRow): void {
    const confirmed = confirm(`Supprimer le produit "${row.nom}" ?\nSes stocks et réservations associés seront également supprimés.`);
    if (!confirmed) {
      return;
    }
    this.http.delete<void>(`/api/v1/produits/${row.produitId}`, { headers: this.authHeaders() })
      .subscribe({
        next: () => {
          this.toast(`Produit "${row.nom}" supprimé`, false);
          this.loadData();
        },
        error: () => this.toast('Erreur lors de la suppression du produit', true)
      });
  }

  /** Valide le fichier choisi, met à jour l'aperçu et retourne le fichier (ou null si invalide/vide). */
  private readSelectedImage(input: HTMLInputElement, preview: WritableSignal<string | null>): File | null {
    const file = input.files?.[0] ?? null;
    if (!file) {
      return null;
    }
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type) || file.size > 5 * 1024 * 1024) {
      input.value = '';
      this.toast('Choisissez une image JPG, PNG, WEBP ou GIF de 5 Mo maximum', true);
      return null;
    }
    const reader = new FileReader();
    reader.onload = () => preview.set(String(reader.result));
    reader.readAsDataURL(file);
    return file;
  }

  showRowInfo(row: StockRow): void {
    this.toast(`${row.nom} • ${row.pharmacieNom} • Unité : ${row.unite}`, false);
  }

  goToPage(p: number): void {
    if (p >= 1 && p <= this.totalPages()) {
      this.currentPage.set(p);
    }
  }

  private authHeaders(): HttpHeaders {
    const token = this.authService.token();
    return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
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

  onImgErr(e: Event): void {
    (e.target as HTMLImageElement).src = 'assets/images/tab-medications.png';
  }

  hideOnErr(e: Event): void {
    (e.target as HTMLImageElement).style.display = 'none';
  }
}
