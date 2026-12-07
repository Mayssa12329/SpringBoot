import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { catchError, forkJoin, of } from 'rxjs';
import { SearchService } from '../../services/search.service';
import { AuthService } from '../../services/auth.service';
import { PetPassService } from '../../services/petpass.service';
import { formatSpeciesLabel } from '../../utils/display-labels';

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
  species: string;
}

interface DisplayMedication {
  key: string;
  stockId: number;
  produitId: number;
  pharmacieId: number;
  nom: string;
  description: string;
  categorie: string;
  unite: string;
  pharmacieNom: string;
  pharmacieAdresse: string;
  pharmacieVille: string;
  pharmacieTelephone: string;
  quantiteDispo: number;
  statut: string;
  prixDt: string;
  imageUrl: string;
}

@Component({
  selector: 'app-vetpharma-catalogue',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="catalogue-page">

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
          <div class="bottle-badge">
            <img
              src="assets/images/vetpharma-bottle-icon.png"
              alt="VetPharma"
              class="bottle-img"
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
              <path d="M24 3L6 10v14c0 12.5 7.7 24 18 27 10.3-3 18-14.5 18-27V10L24 3z" fill="rgba(255,255,255,0.65)" stroke="#059669" stroke-width="2.5"/>
              <line x1="24" y1="18" x2="24" y2="34" stroke="#059669" stroke-width="3.5" stroke-linecap="round"/>
              <line x1="16" y1="26" x2="32" y2="26" stroke="#059669" stroke-width="3.5" stroke-linecap="round"/>
            </svg>
          </div>
        </div>
      </section>

      <!-- ══════════════ 2. FILTER BAR (3 DROPDOWNS) ══════════════ -->
      <section class="filter-bar">
        <!-- Toutes les animaux -->
        <div class="filter-pill">
          <span class="filter-icon">
            <svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18">
              <path d="M12 11c-1.8 0-3.3 1.5-3.3 3.8 0 2.3 1.5 4.2 3.3 4.2s3.3-1.9 3.3-4.2c0-2.3-1.5-3.8-3.3-3.8zM7 9.5C5.9 9.5 5 10.4 5 11.5S5.9 13.5 7 13.5s2-.9 2-2S8.1 9.5 7 9.5zm10 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zM4.5 14C3.7 14 3 14.7 3 15.5S3.7 17 4.5 17 6 16.3 6 15.5 5.3 14 4.5 14zm15 0c-.8 0-1.5.7-1.5 1.5s.7 1.5 1.5 1.5 1.5-.7 1.5-1.5-.7-1.5-1.5-1.5z"/>
            </svg>
          </span>
          <select class="filter-select" [(ngModel)]="selectedAnimal">
            <option value="">Toutes les animaux</option>
            @for (a of animals(); track a.id) {
              <option [value]="a.species">{{ a.name }} ({{ speciesLabel(a.species) }})</option>
            }
          </select>
        </div>

        <!-- Toutes catégories -->
        <div class="filter-pill">
          <span class="filter-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="17" height="17">
              <rect x="3" y="3" width="7" height="7" rx="1.5"/>
              <rect x="14" y="3" width="7" height="7" rx="1.5"/>
              <rect x="14" y="14" width="7" height="7" rx="1.5"/>
              <rect x="3" y="14" width="7" height="7" rx="1.5"/>
            </svg>
          </span>
          <select class="filter-select" [(ngModel)]="selectedCategorie">
            <option value="">Toutes catégories</option>
            @for (c of categories(); track c) {
              <option [value]="c">{{ c }}</option>
            }
          </select>
        </div>

        <!-- Toutes pharmacies -->
        <div class="filter-pill">
          <span class="filter-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="17" height="17">
              <path d="M3 9l2-4h14l2 4v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9z"/>
              <line x1="9" y1="21" x2="9" y2="13"/>
              <line x1="15" y1="21" x2="15" y2="13"/>
              <line x1="9" y1="13" x2="15" y2="13"/>
            </svg>
          </span>
          <select class="filter-select" [(ngModel)]="selectedPharmacieId">
            <option value="">Toutes pharmacies</option>
            @for (ph of pharmacies(); track ph.pharmacieId) {
              <option [value]="ph.pharmacieId">{{ ph.nom }} ({{ ph.ville }})</option>
            }
          </select>
        </div>
      </section>

      <!-- ══════════════ 3. MEDICATIONS LIST CARD ══════════════ -->
      <section class="meds-list-card">
        @if (loading()) {
          <div class="state-box">
            <div class="spinner"></div>
            <span>Chargement des médicaments...</span>
          </div>
        } @else if (filteredMedications().length === 0) {
          <div class="state-box">
            <p>Aucun médicament trouvé pour ces filtres.</p>
          </div>
        } @else {
          @for (med of filteredMedications(); track med.key; let last = $last) {
            <div class="med-row" [class.has-divider]="!last">
              <!-- Product Box Image -->
              <div class="med-thumb-wrap">
                <img
                  [src]="med.imageUrl"
                  [alt]="med.nom"
                  class="med-thumb"
                  (error)="onImgErr($event)"
                />
              </div>

              <!-- Title + Category -->
              <div class="med-info">
                <h3 class="med-title">{{ med.nom }}</h3>
                <div class="med-category">
                  <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="15" height="15">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                    <path d="m9 12 2 2 4-4"/>
                  </svg>
                  <span>{{ med.categorie }}</span>
                </div>
              </div>

              <!-- Price Pill -->
              <div class="price-pill">
                {{ med.prixDt }}
              </div>

              <!-- Action Button -->
              <button type="button" class="btn-details" (click)="openDetails(med)">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" width="16" height="16">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                  <circle cx="12" cy="12" r="3"/>
                </svg>
                <span>Voir détails →</span>
              </button>
            </div>
          }
        }
      </section>

      <!-- ══════════════ 4. DETAILS MODAL ══════════════ -->
      @if (selectedMed()) {
        <div class="modal-backdrop" (click)="closeDetails()">
          <div class="modal-card" (click)="$event.stopPropagation()">
            <div class="modal-header">
              <h3>{{ selectedMed()!.nom }}</h3>
              <button type="button" class="modal-close" (click)="closeDetails()">✕</button>
            </div>
            <div class="modal-body">
              <div class="modal-top">
                <img [src]="selectedMed()!.imageUrl" [alt]="selectedMed()!.nom" class="modal-img" (error)="onImgErr($event)" />
                <div>
                  <span class="modal-cat-badge">{{ selectedMed()!.categorie }}</span>
                  <div class="modal-price">{{ selectedMed()!.prixDt }}</div>
                  <div class="modal-unit">Unité : {{ selectedMed()!.unite }}</div>
                </div>
              </div>
              <p class="modal-desc">{{ selectedMed()!.description }}</p>
              <div class="modal-pharma-box">
                <div><strong>Pharmacie :</strong> {{ selectedMed()!.pharmacieNom }}</div>
                <div><strong>Adresse :</strong> {{ selectedMed()!.pharmacieAdresse }}, {{ selectedMed()!.pharmacieVille }}</div>
                <div><strong>Téléphone :</strong> {{ selectedMed()!.pharmacieTelephone || 'Non renseigné' }}</div>
                <div><strong>Stock disponible :</strong> {{ selectedMed()!.quantiteDispo }} ({{ selectedMed()!.statut }})</div>
              </div>

              <!-- Associer le produit à un animal (H – étape 8) -->
              <div class="modal-assoc">
                <label class="modal-assoc-label">Associer ce produit à un animal</label>
                <div class="modal-assoc-row">
                  <select class="modal-assoc-select" [(ngModel)]="assocAnimalId">
                    <option value="">— Sélectionner un animal —</option>
                    @for (a of animals(); track a.id) {
                      <option [value]="a.id">{{ a.name }} ({{ speciesLabel(a.species) }})</option>
                    }
                  </select>
                  <button
                    type="button"
                    class="btn-assoc"
                    [disabled]="!assocAnimalId || assocSaving"
                    (click)="associerProduit()"
                  >
                    {{ assocSaving ? 'Association…' : 'Associer' }}
                  </button>
                </div>
                @if (assocMsg()) {
                  <p class="modal-assoc-msg" [class.is-error]="assocError()">{{ assocMsg() }}</p>
                }
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn-close-modal" (click)="closeDetails()">Fermer</button>
            </div>
          </div>
        </div>
      }

    </div>
  `,
  styles: [`
    .catalogue-page {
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

    .bottle-badge {
      width: 72px;
      height: 72px;
      border-radius: 18px;
      background: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 6px 18px rgba(5, 150, 105, 0.14);
      flex-shrink: 0;
    }

    .bottle-img {
      width: 50px;
      height: 50px;
      object-fit: contain;
    }

    .banner-title {
      font-size: 1.9rem;
      font-weight: 800;
      color: #091e3a;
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

    .inline-heart {
      flex-shrink: 0;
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

    /* ══════════ 2. FILTER BAR ══════════ */
    .filter-bar {
      display: flex;
      align-items: center;
      gap: 14px;
      flex-wrap: wrap;
    }

    .filter-pill {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 9999px;
      padding: 9px 18px;
      box-shadow: 0 2px 8px rgba(15, 23, 42, 0.04);
      min-width: 210px;
    }

    .filter-icon {
      color: #0b3b2c;
      display: inline-flex;
      align-items: center;
      flex-shrink: 0;
    }

    .filter-select {
      border: none;
      outline: none;
      background: transparent;
      font-size: 0.88rem;
      font-weight: 600;
      color: #091e3a;
      cursor: pointer;
      width: 100%;
    }

    /* ══════════ 3. MEDICATIONS LIST CARD ══════════ */
    .meds-list-card {
      background: #ffffff;
      border-radius: 20px;
      padding: 8px 24px;
      box-shadow: 0 4px 20px rgba(15, 23, 42, 0.05);
      border: 1px solid #edf2f7;
    }

    .med-row {
      display: flex;
      align-items: center;
      gap: 20px;
      padding: 18px 4px;
      &.has-divider {
        border-bottom: 1px solid #f1f5f9;
      }
    }

    .med-thumb-wrap {
      width: 104px;
      height: 68px;
      background: #f8fafc;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 6px;
      flex-shrink: 0;
    }

    .med-thumb {
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
    }

    .med-info {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 5px;
    }

    .med-title {
      font-size: 1.08rem;
      font-weight: 800;
      color: #091e3a;
      margin: 0;
    }

    .med-category {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 0.86rem;
      color: #475569;
      font-weight: 500;
    }

    .price-pill {
      background: #dcfce7;
      color: #065f46;
      font-size: 1.04rem;
      font-weight: 800;
      padding: 8px 20px;
      border-radius: 9999px;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .btn-details {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 11px 22px;
      border-radius: 9999px;
      border: none;
      background: linear-gradient(135deg, #059669, #047857);
      color: #ffffff;
      font-size: 0.88rem;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      transition: all 0.2s ease;
      flex-shrink: 0;
      &:hover {
        transform: translateY(-1px);
        box-shadow: 0 6px 16px rgba(5, 150, 105, 0.28);
      }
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
      h3 { margin: 0; font-size: 1.08rem; font-weight: 700; }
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

    .modal-top {
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .modal-img {
      width: 86px;
      height: 64px;
      object-fit: contain;
      background: #f8fafc;
      border-radius: 10px;
      padding: 6px;
    }

    .modal-cat-badge {
      display: inline-block;
      background: #e8f8f0;
      color: #059669;
      font-size: 0.76rem;
      font-weight: 700;
      padding: 3px 10px;
      border-radius: 9999px;
      margin-bottom: 4px;
    }

    .modal-price {
      font-size: 1.25rem;
      font-weight: 800;
      color: #091e3a;
    }

    .modal-unit {
      font-size: 0.8rem;
      color: #64748b;
    }

    .modal-desc {
      margin: 0;
      font-size: 0.9rem;
      color: #334155;
      line-height: 1.5;
    }

    .modal-pharma-box {
      background: #f8fafc;
      border-radius: 12px;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 5px;
      font-size: 0.84rem;
      color: #334155;
    }

    .modal-footer {
      padding: 14px 22px;
      border-top: 1px solid #f1f5f9;
      display: flex;
      justify-content: flex-end;
    }

    .btn-close-modal {
      padding: 8px 20px;
      border-radius: 9999px;
      border: none;
      background: #059669;
      color: #ffffff;
      font-weight: 700;
      cursor: pointer;
    }

    .modal-assoc {
      margin-top: 14px;
      padding: 12px 14px;
      background: #f0fdf4;
      border: 1px solid #bbf7d0;
      border-radius: 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .modal-assoc-label {
      font-size: 0.82rem;
      font-weight: 700;
      color: #065f46;
    }

    .modal-assoc-row {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }

    .modal-assoc-select {
      flex: 1 1 180px;
      padding: 8px 12px;
      border-radius: 9999px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      font-size: 0.85rem;
      color: #091e3a;
    }

    .btn-assoc {
      padding: 8px 18px;
      border-radius: 9999px;
      border: none;
      background: #059669;
      color: #ffffff;
      font-weight: 700;
      font-size: 0.85rem;
      cursor: pointer;
    }

    .btn-assoc:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }

    .modal-assoc-msg {
      margin: 0;
      font-size: 0.8rem;
      color: #047857;
    }

    .modal-assoc-msg.is-error {
      color: #b91c1c;
    }

    @media (max-width: 768px) {
      .banner-right { display: none; }
      .med-row { flex-wrap: wrap; }
    }
  `]
})
export class VetPharmaCatalogueComponent implements OnInit {
  readonly speciesLabel = formatSpeciesLabel;

  private readonly http = inject(HttpClient);
  private readonly searchService = inject(SearchService);
  private readonly auth = inject(AuthService);
  private readonly petpass = inject(PetPassService);

  loading = signal(true);
  medications = signal<DisplayMedication[]>([]);
  pharmacies = signal<PharmacieItem[]>([]);
  animals = signal<AnimalOption[]>([]);
  selectedMed = signal<DisplayMedication | null>(null);

  assocAnimalId = '';
  assocSaving = false;
  assocMsg = signal('');
  assocError = signal(false);

  selectedAnimal = '';
  selectedCategorie = '';
  selectedPharmacieId = '';

  readonly categories = computed(() => {
    const set = new Set<string>();
    this.medications().forEach(m => { if (m.categorie) set.add(m.categorie); });
    return Array.from(set).sort();
  });

  readonly filteredMedications = computed(() => {
    const q = (this.searchService.query() || '').toLowerCase().trim();
    const cat = this.selectedCategorie;
    const phId = this.selectedPharmacieId ? Number(this.selectedPharmacieId) : null;

    return this.medications().filter(m => {
      if (q && !m.nom.toLowerCase().includes(q) && !m.categorie.toLowerCase().includes(q) && !m.description.toLowerCase().includes(q)) {
        return false;
      }
      if (cat && m.categorie !== cat) return false;
      if (phId && m.pharmacieId !== phId) return false;
      return true;
    });
  });

  ngOnInit(): void {
    const userId = this.auth.currentUser()?.id;
    const token = this.auth.token();
    const headers = token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();

    forkJoin({
      catalogue: this.http.get<CatalogueItem[]>('/api/v1/produits/catalogue').pipe(catchError(() => of([]))),
      pharmacies: this.http.get<PharmacieItem[]>('/api/v1/produits/pharmacies').pipe(catchError(() => of([]))),
      animals: userId != null
        ? this.http.get<AnimalOption[]>(`/api/v1/animals/my-pets?ownerId=${userId}`, { headers }).pipe(catchError(() => of([])))
        : of([])
    }).subscribe(({ catalogue, pharmacies, animals }) => {
      this.pharmacies.set(pharmacies);
      this.animals.set(animals);

      const mapped: DisplayMedication[] = catalogue.map(item => ({
        key: `${item.stockId}-${item.produitId}`,
        stockId: item.stockId,
        produitId: item.produitId,
        pharmacieId: item.pharmacieId,
        nom: item.nom,
        description: item.description || item.categorie,
        categorie: item.categorie,
        unite: item.unite,
        pharmacieNom: item.pharmacieNom,
        pharmacieAdresse: item.pharmacieAdresse,
        pharmacieVille: item.pharmacieVille,
        pharmacieTelephone: item.pharmacieTelephone,
        quantiteDispo: item.quantiteDispo,
        statut: item.statut,
        prixDt: this.formatPrix(item.prix),
        imageUrl: this.resolveImage(item.nom, item.categorie)
      }));

      this.medications.set(mapped);
      this.loading.set(false);
    });
  }

  openDetails(med: DisplayMedication): void {
    this.assocAnimalId = '';
    this.assocMsg.set('');
    this.assocError.set(false);
    this.selectedMed.set(med);
  }

  closeDetails(): void {
    this.selectedMed.set(null);
  }

  /** Associe le produit sélectionné à un animal du propriétaire (POST /animals/{id}/medications). */
  associerProduit(): void {
    const med = this.selectedMed();
    const animalId = this.assocAnimalId ? Number(this.assocAnimalId) : null;
    if (!med || !animalId) return;

    this.assocSaving = true;
    this.assocMsg.set('');
    this.assocError.set(false);
    this.petpass.addMedication(animalId, {
      name: med.nom,
      dosage: med.unite,
      startDate: new Date().toISOString().slice(0, 10),
      status: 'En cours'
    }).pipe(catchError(() => {
      this.assocSaving = false;
      this.assocError.set(true);
      this.assocMsg.set('Échec de l\'association au carnet de l\'animal.');
      return of(null);
    })).subscribe(res => {
      this.assocSaving = false;
      if (res) {
        this.assocError.set(false);
        this.assocMsg.set(`${med.nom} associé au carnet de l'animal.`);
      }
    });
  }

  private formatPrix(prix: number | null | undefined): string {
    if (prix === null || prix === undefined) return '—';
    return `${Number(prix).toFixed(2)} DT`;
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

  onImgErr(e: Event): void {
    (e.target as HTMLImageElement).src = 'assets/images/tab-medications.png';
  }

  hideOnErr(e: Event): void {
    (e.target as HTMLImageElement).style.display = 'none';
  }
}
