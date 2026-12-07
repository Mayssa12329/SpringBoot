import { Component, inject, OnDestroy, OnInit, signal, computed, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { catchError, finalize, forkJoin, map, of, switchMap } from 'rxjs';
import * as L from 'leaflet';
import { AuthService } from '../../services/auth.service';
import { apiErrorMessage, ReportService } from '../helpanimal/core/report.service';
import { ReportCategory, ReportDetail, ReportStatus, ReportSummary, StatusHistory, STATUS_LABELS, CATEGORY_LABELS } from '../helpanimal/core/models';

/** Mapping approximatif lat/lng -> ville (Tunisie) pour l'affichage. */
const TUNISIA_CITIES: { name: string; lat: number; lng: number }[] = [
  { name: 'Tunis', lat: 36.8065, lng: 10.1815 },
  { name: 'Sfax', lat: 34.7406, lng: 10.7603 },
  { name: 'Sousse', lat: 35.8254, lng: 10.6084 },
  { name: 'Mahdia', lat: 35.5047, lng: 11.0622 },
  { name: 'Monastir', lat: 35.7781, lng: 10.8178 },
  { name: 'Bizerte', lat: 37.2744, lng: 9.8739 },
  { name: 'Gabès', lat: 33.8869, lng: 10.0987 },
  { name: 'Ariana', lat: 36.8623, lng: 10.1954 },
  { name: 'Nabeul', lat: 36.4562, lng: 10.7376 },
  { name: 'Kairouan', lat: 35.6781, lng: 10.0963 },
];

function nearestCity(lat: number, lng: number): string {
  let best = 'Tunisie';
  let bestDist = Infinity;
  for (const c of TUNISIA_CITIES) {
    const d = Math.hypot(c.lat - lat, c.lng - lng);
    if (d < bestDist) { bestDist = d; best = c.name; }
  }
  return `${best}, Tunisie`;
}

function timeAgo(iso: string): string {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `Il y a ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Il y a ${hours} h`;
  const days = Math.floor(hours / 24);
  return `Il y a ${days} j`;
}

interface MissionView {
  summary: ReportSummary;
  detail?: ReportDetail;
}

@Component({
  selector: 'app-rescue-missions',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="rescue-page">

      <!-- ══════════ HEADER ══════════ -->
      <section class="header-section">
        <div class="header-left">
          <div class="banner-content">
            <h1 class="banner-title"><span class="title-dark">Missions de </span>sauvetage</h1>
            <p class="banner-desc">Aidez les animaux en détresse et faites la différence</p>
          </div>
        </div>
        <div class="header-right">
          <img src="/assets/images/anim.png" alt="Animaux" class="hero-pets-img" (error)="onHeroErr($event)" />
        </div>
      </section>

      <!-- ══════════ TABS BAR ══════════ -->
      <div class="tabs-bar">
        <div class="tabs">
          <button class="tab" [class.active]="activeTab() === 'all'" (click)="setTab('all')">
            <svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
            Toutes les missions
          </button>
          @if (!isOwner()) {
          <button class="tab" [class.active]="activeTab() === 'mine'" (click)="setTab('mine')">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
            Mes missions
          </button>
          }
          <button class="tab" [class.active]="activeTab() === 'in_progress'" (click)="setTab('in_progress')">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polygon points="5 3 19 12 5 21 5 3"/></svg>
            En cours
          </button>
          <button class="tab" [class.active]="activeTab() === 'completed'" (click)="setTab('completed')">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="20 6 9 17 4 12"/></svg>
            Terminées
          </button>
        </div>
        <div class="notif-toggle">
          <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="18" height="18"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
          <span>Actualisation automatique</span>
          <button class="toggle" [class.on]="autoRefreshEnabled()" (click)="toggleAutoRefresh()" [attr.aria-pressed]="autoRefreshEnabled()">
            <span class="toggle-knob"></span>
          </button>
        </div>
      </div>

      <!-- ══════════ FILTERS BAR ══════════ -->
      <div class="filters-bar">
        <div class="filters-left">
          <div class="filter-group">
            <span class="filter-label">Localisation :</span>
            <select class="filter-select" [ngModel]="filterLocation()" (ngModelChange)="setFilterLocation($event)">
              <option value="">Toutes</option>
              @for (c of cities(); track c) { <option [value]="c">{{ c }}</option> }
            </select>
          </div>
          <div class="filter-group">
            <span class="filter-label">Type :</span>
            <select class="filter-select" [ngModel]="filterType()" (ngModelChange)="setFilterType($event)">
              <option value="">Tous</option>
              @for (category of categories(); track category) {
                <option [value]="category">{{ categoryLabel(category) }}</option>
              }
            </select>
          </div>
          <div class="filter-group">
            <span class="filter-label">Urgence :</span>
            <select class="filter-select" [ngModel]="filterUrgency()" (ngModelChange)="setFilterUrgency($event)">
              <option value="">Toutes</option>
              <option value="high">Urgente</option>
              <option value="medium">Moyenne</option>
              <option value="low">Faible</option>
            </select>
          </div>
        </div>
        <div class="filters-right">
          <span class="filter-label">Trier par :</span>
          <select class="filter-select sort-select" [ngModel]="sortBy()" (ngModelChange)="setSortBy($event)">
            <option value="recent">Plus récentes</option>
            <option value="urgent">Plus urgentes</option>
          </select>
        </div>
      </div>

      <!-- ══════════ MAIN CONTENT ══════════ -->
      <div class="main-content" [class.details-open]="selectedId() !== null">

        <!-- Left: Mission List -->
        <div class="missions-list">
          @if (loadError()) {
            <div class="load-error" role="alert">
              <span>{{ loadError() }}</span>
              <button type="button" (click)="loadMissions()">Réessayer</button>
            </div>
          }
          @if (loading() && missions().length === 0) {
            <div class="loading-state">
              <div class="spinner"></div>
              <span>Chargement des missions...</span>
            </div>
          } @else if (filteredMissions().length === 0) {
            <div class="empty-state">
              <svg viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="1.5" width="48" height="48"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
              <p>Aucune mission trouvée</p>
              <span>Essayez de modifier les filtres</span>
            </div>
          } @else {
            @for (m of filteredMissions(); track m.summary.id) {
              <div class="mission-card" [class.selected]="selectedId() === m.summary.id">
                <div class="mission-photo-wrap">
                  <img [src]="m.summary.photoUrl || 'assets/images/buddy-avatar.png'" [alt]="m.summary.species" class="mission-photo" (error)="onAvatarErr($event)" />
                </div>
                <div class="mission-body">
                  <div class="mission-top">
                    <span class="status-badge" [class]="getBadgeClass(m.summary)">
                      {{ getBadgeLabel(m.summary) }}
                    </span>
                  </div>
                  <h3 class="mission-title">{{ getTitle(m.summary) }}</h3>
                  <div class="mission-meta">
                    <span class="meta-item">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="13" height="13"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                      {{ getLocation(m.summary) }}
                    </span>
                    <span class="meta-item">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="13" height="13"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>
                      {{ timeAgo(m.summary.createdAt) }}
                    </span>
                  </div>
                  <p class="mission-desc">{{ getDescription(m) }}</p>
                </div>
                <div class="mission-actions-col">
                  @if (isVeterinaire()) {
                    @if (canQualify(m.summary)) {
                      <button class="btn-qualify" (click)="$event.stopPropagation(); qualifyMission(m.summary.id)">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="14" height="14"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
                        Qualifier
                      </button>
                    } @else if (canAccept(m.summary)) {
                      <button class="btn-accept" (click)="$event.stopPropagation(); acceptMission(m.summary.id)">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="14" height="14"><polyline points="20 6 9 17 4 12"/></svg>
                        Accepter la mission
                      </button>
                    } @else if (canStartIntervention(m)) {
                      <button class="btn-start" (click)="$event.stopPropagation(); startMission(m.summary.id)">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" width="14" height="14"><polygon points="5 3 19 12 5 21 5 3"/></svg>
                        Commencer
                      </button>
                    } @else if (canCompleteMission(m)) {
                      <button class="btn-complete" (click)="$event.stopPropagation(); completeMission(m.summary.id)">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="14" height="14"><polyline points="20 6 9 17 4 12"/></svg>
                        Clôturer
                      </button>
                    } @else {
                      <button class="btn-in-progress" disabled>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>
                        {{ m.summary.status === 'TERMINE' ? 'Terminée' : (isMissionActive(m.summary) ? 'Mission en cours' : 'Non disponible') }}
                      </button>
                    }
                    @if (canRefuse(m.summary)) {
                      <button class="btn-refuse" (click)="$event.stopPropagation(); refuseMission(m.summary.id)">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="14" height="14"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                        Refuser
                      </button>
                    }
                    <button class="btn-details" [class.active]="selectedId() === m.summary.id" (click)="selectMission(m.summary.id)">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                      {{ selectedId() === m.summary.id ? 'Détails affichés' : 'Voir détails' }}
                    </button>
                  } @else {
                    <button class="btn-details" [class.active]="selectedId() === m.summary.id" (click)="selectMission(m.summary.id)">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                      {{ selectedId() === m.summary.id ? 'Détails affichés' : 'Voir détails' }}
                    </button>
                  }
                </div>
              </div>
            }
          }
        </div>

        @if (selectedId() !== null) {
        <!-- Right: Detail Panel, opened only from "Voir détails" -->
        <div class="detail-panel">
          @if (selectedDetail(); as d) {
            <div class="detail-photo-wrap">
              <img [src]="d.photoUrl || 'assets/images/buddy-avatar.png'" [alt]="d.species" class="detail-photo" (error)="onAvatarErr($event)" />
              <span class="detail-badge" [class]="getBadgeClass(d)">
                {{ getBadgeLabel(d) }}
              </span>
            </div>
            <div class="detail-body">
              <h2 class="detail-title">{{ getTitle(d) }}</h2>
              <div class="detail-meta">
                <span class="meta-item">
                  <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="15" height="15"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                  {{ getLocation(d) }}
                </span>
                <span class="meta-item">
                  <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="15" height="15"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>
                  {{ timeAgo(d.createdAt) }}
                </span>
              </div>
              <div class="detail-section">
                <div class="section-icon">
                  <svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16" style="color:#059669"><path d="M12 11c-1.8 0-3.3 1.5-3.3 3.8 0 2.3 1.5 4.2 3.3 4.2s3.3-1.9 3.3-4.2c0-2.3-1.5-3.8-3.3-3.8zM7 9.5C5.9 9.5 5 10.4 5 11.5S5.9 13.5 7 13.5s2-.9 2-2S8.1 9.5 7 9.5zm10 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zM4.5 14C3.7 14 3 14.7 3 15.5S3.7 17 4.5 17 6 16.3 6 15.5 5.3 14 4.5 14zm15 0c-.8 0-1.5.7-1.5 1.5s.7 1.5 1.5 1.5 1.5-.7 1.5-1.5-.7-1.5-1.5-1.5z"/></svg>
                </div>
                <h4>Description</h4>
              </div>
              <p class="detail-desc">{{ d.description || 'Aucune description fournie.' }}</p>
              <div class="detail-section">
                <div class="section-icon info">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><circle cx="12" cy="12" r="9"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
                </div>
                <h4>Informations supplémentaires</h4>
              </div>
              <div class="detail-info">
                <p><strong>Adresse :</strong> {{ getLocation(d) }}</p>
                <p><strong>Coordonnées :</strong> {{ d.latitude }}, {{ d.longitude }}</p>
              </div>

              <!-- Historique des changements d'etat (report_status_history) -->
              <div class="detail-section">
                <div class="section-icon" style="background:#ede9fe;">
                  <svg viewBox="0 0 24 24" fill="none" stroke="#7c3aed" stroke-width="2" width="16" height="16"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>
                </div>
                <h4>Historique</h4>
              </div>
              @if (selectedHistory().length) {
                <ul class="history-list">
                  @for (h of selectedHistory(); track $index) {
                    <li>
                      <span class="history-dot"></span>
                      <div class="history-content">
                        <strong>{{ statusLabel(h.toStatus) }}</strong>
                        <small>{{ h.changedAt | date: 'dd/MM/yyyy HH:mm' }}</small>
                        @if (h.comment) { <span>{{ h.comment }}</span> }
                      </div>
                    </li>
                  }
                </ul>
              } @else {
                <p class="history-empty">
                  Historique visible par l'auteur, l'intervenant attribué et l'administrateur.
                </p>
              }

              <!-- Carte du trajet de sauvetage -->
              <div class="detail-section">
                <div class="section-icon" style="background:#dbeafe;">
                  <svg viewBox="0 0 24 24" fill="none" stroke="#2563eb" stroke-width="2" width="16" height="16"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                </div>
                <h4>Trajet de sauvetage</h4>
              </div>
              @if (hasGpsPosition(d)) {
                <div class="detail-map" #rescueMap></div>
                <p class="map-hint">Position GPS enregistrée dans le signalement · Base de coordination de Sfax → animal.</p>
              } @else {
                <div class="map-unavailable" role="status">
                  Aucune position GPS valide n'est enregistrée pour ce signalement.
                </div>
              }

              @if (isVeterinaire() && canQualify(d)) {
                <button class="btn-qualify-large" (click)="qualifyMission(d.id)">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="18" height="18"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
                  Qualifier le signalement
                </button>
              } @else if (isVeterinaire() && canAccept(d)) {
                <button class="btn-accept-large" (click)="acceptMission(d.id)">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="18" height="18"><polyline points="20 6 9 17 4 12"/></svg>
                  Accepter la mission
                </button>
              } @else if (isVeterinaire() && canStartIntervention(d)) {
                <button class="btn-start-large" (click)="startMission(d.id)">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" width="18" height="18"><polygon points="5 3 19 12 5 21 5 3"/></svg>
                  Commencer l'intervention
                </button>
              } @else if (isVeterinaire() && canCompleteMission(d)) {
                <button class="btn-complete-large" (click)="completeMission(d.id)">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="18" height="18"><polyline points="20 6 9 17 4 12"/></svg>
                  Clôturer la mission
                </button>
              } @else if (isVeterinaire() && isMissionActive(d)) {
                <button class="btn-accept-large" disabled style="opacity:0.6;cursor:not-allowed;">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>
                  {{ d.status === 'TERMINE' ? 'Mission terminée' : 'Mission en cours' }}
                </button>
              } @else if (isVeterinaire()) {
                <button class="btn-accept-large" disabled style="opacity:0.6;cursor:not-allowed;">
                  Non disponible
                </button>
              }
              @if (isVeterinaire() && canRefuse(d)) {
                <button class="btn-refuse-large" (click)="refuseMission(d.id)">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="18" height="18"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                  Refuser le signalement
                </button>
              }
            </div>
          } @else if (detailLoading()) {
            <div class="detail-empty" role="status">
              <div class="spinner"></div>
              <p>Chargement des détails...</p>
            </div>
          } @else {
            <div class="detail-empty" role="alert">
              <p>{{ detailError() || 'Les détails de cette mission sont momentanément indisponibles.' }}</p>
              <button type="button" class="btn-details" (click)="retrySelectedMission()">Réessayer</button>
            </div>
          }
        </div>
        }

      </div>

      <!-- Toast -->
      @if (toastMsg()) {
        <div class="toast" [class.toast-success]="toastType() === 'success'" [class.toast-error]="toastType() === 'error'">
          {{ toastMsg() }}
        </div>
      }

    </div>
  `,
  styles: [`
    .rescue-page {
      display: flex;
      flex-direction: column;
      gap: 18px;
      font-family: 'Plus Jakarta Sans', 'Inter', 'Segoe UI', sans-serif;
      color: #0f2942;
      padding: 20px 24px 24px 24px;
      background: #fff;
      position: relative;
      min-height: calc(100vh - 80px);
      border-radius: 0 0 0 0;
    }

    /* ══ HEADER ══ */
    .header-section {
      position: relative;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: space-between;
      min-height: 248px;
      padding: 28px 38px;
      border-radius: 24px;
      background: url('/arr.webp') center / cover no-repeat;
      isolation: isolate;
    }
    .header-left {
      position: relative;
      z-index: 2;
      display: flex;
      align-items: center;
      gap: 18px;
      width: 54%;
    }
    .banner-content {
      max-width: 100%;
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    .banner-title {
      font-family: inherit;
      font-size: 2.85rem;
      font-weight: 900;
      color: #00a65e;
      letter-spacing: -0.035em;
      line-height: 1.02;
      margin: 0;
    }
    .title-dark {
      color: #002733;
    }
    .banner-desc {
      font-family: inherit;
      font-size: 0.95rem;
      font-weight: 500;
      color: #1e2f42;
      line-height: 1.45;
      margin: 12px 0 0;
    }
    .header-right {
      position: absolute;
      z-index: 1;
      right: 1%;
      bottom: 0;
      width: 58%;
      height: 100%;
      display: flex;
      align-items: flex-end;
      justify-content: flex-end;
    }
    .hero-pets-img {
      width: 100%;
      height: 100%;
      object-fit: contain;
      object-position: bottom right;
      flex-shrink: 0;
    }

    /* ══ TABS ══ */
    .tabs-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }
    .tabs {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .tab {
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 9px 16px;
      border: 1.5px solid #e2e8f0;
      border-radius: 9999px;
      background: #fff;
      color: #64748b;
      font-size: 0.82rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s;
      white-space: nowrap;
      &:hover { border-color: #059669; color: #059669; }
      &.active {
        background: linear-gradient(135deg, #059669, #0d9468);
        color: #fff;
        border-color: #059669;
        box-shadow: 0 3px 12px rgba(5,150,105,0.3);
      }
    }
    .notif-toggle {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 16px;
      background: #fff;
      border: 1.5px solid #e2e8f0;
      border-radius: 9999px;
      font-size: 0.8rem;
      color: #475569;
      font-weight: 600;
    }
    .toggle {
      position: relative;
      width: 38px;
      height: 20px;
      border-radius: 9999px;
      background: #e2e8f0;
      border: none;
      cursor: pointer;
      transition: background 0.2s;
      &.on { background: #059669; }
    }
    .toggle-knob {
      position: absolute;
      top: 2px;
      left: 2px;
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: #fff;
      transition: transform 0.2s;
    }
    .toggle.on .toggle-knob { transform: translateX(18px); }

    /* ══ FILTERS ══ */
    .filters-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }
    .filters-left { display: flex; gap: 12px; flex-wrap: wrap; }
    .filters-right { display: flex; align-items: center; gap: 8px; }
    .filter-group { display: flex; align-items: center; gap: 6px; }
    .filter-label { font-size: 0.8rem; font-weight: 600; color: #64748b; }
    .filter-select {
      padding: 7px 12px;
      border: 1.5px solid #e2e8f0;
      border-radius: 10px;
      font-size: 0.82rem;
      color: #0f172a;
      background: #fff;
      outline: none;
      cursor: pointer;
      &:focus { border-color: #059669; }
    }
    .sort-select { min-width: 130px; }

    /* ══ MAIN ══ */
    .main-content {
      display: grid;
      grid-template-columns: 1fr 380px;
      gap: 18px;
      align-items: start;
    }
    .main-content:not(.details-open) { grid-template-columns: 1fr; }

    /* ══ MISSION LIST ══ */
    .missions-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .loading-state, .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 10px;
      padding: 48px;
      color: #94a3b8;
      font-size: 0.88rem;
      text-align: center;
      span { font-size: 0.78rem; }
    }
    .spinner {
      width: 28px; height: 28px;
      border: 3px solid #e2e8f0;
      border-top-color: #059669;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }

    .mission-card {
      display: flex;
      gap: 14px;
      background: #fff;
      border: 1.5px solid #eef2f7;
      border-radius: 16px;
      padding: 14px;
      transition: all 0.22s ease;
      align-items: stretch;
      &:hover { border-color: #059669; box-shadow: 0 6px 20px rgba(5,150,105,0.1); }
      &.selected { border-color: #059669; box-shadow: 0 6px 20px rgba(5,150,105,0.15); }
    }
    .mission-photo-wrap {
      width: 96px;
      height: 96px;
      border-radius: 12px;
      overflow: hidden;
      flex-shrink: 0;
      border: 2px solid #f0f4f8;
    }
    .mission-photo {
      width: 100%; height: 100%; object-fit: cover;
    }
    .mission-body { flex: 1; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
    .mission-top { display: flex; align-items: center; justify-content: space-between; }
    .status-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px 10px;
      border-radius: 9999px;
      font-size: 0.72rem;
      font-weight: 700;
      white-space: nowrap;
      &.urgent { background: #fee2e2; color: #b91c1c; }
      &.pending { background: #fef3c7; color: #b45309; }
      &.new { background: #dbeafe; color: #1d4ed8; }
      &.in_progress { background: #dcfce7; color: #15803d; }
      &.completed { background: #e2e8f0; color: #475569; }
    }
    .check-btn {
      width: 26px; height: 26px;
      border-radius: 50%;
      border: 1.5px solid #cbd5e1;
      background: #fff;
      color: #94a3b8;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      &:hover { border-color: #059669; color: #059669; }
    }
    .mission-title {
      font-size: 0.98rem;
      font-weight: 800;
      color: #091e3a;
      margin: 0;
    }
    .mission-meta { display: flex; gap: 14px; flex-wrap: wrap; }
    .meta-item {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 0.76rem;
      color: #64748b;
      svg { color: #94a3b8; }
    }
    .mission-desc {
      font-size: 0.8rem;
      color: #64748b;
      margin: 2px 0 4px 0;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .mission-actions-col {
      display: flex;
      flex-direction: column;
      gap: 8px;
      justify-content: center;
      align-items: stretch;
      flex-shrink: 0;
      min-width: 140px;
    }
    .btn-accept {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 8px 14px;
      background: linear-gradient(135deg, #059669, #0d9468);
      color: #fff;
      border: none;
      border-radius: 9999px;
      font-size: 0.78rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s;
      white-space: nowrap;
      &:hover { transform: translateY(-1px); box-shadow: 0 3px 12px rgba(5,150,105,0.35); }
    }
    .btn-qualify {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 8px 14px;
      background: linear-gradient(135deg, #f59e0b, #d97706);
      color: #fff;
      border: none;
      border-radius: 9999px;
      font-size: 0.78rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s;
      white-space: nowrap;
      &:hover { transform: translateY(-1px); box-shadow: 0 3px 12px rgba(245,158,11,0.35); }
    }
    .btn-start, .btn-complete {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 8px 14px;
      background: linear-gradient(135deg, #2563eb, #1d4ed8);
      color: #fff;
      border: none;
      border-radius: 9999px;
      font-size: 0.78rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s;
      white-space: nowrap;
      &:hover { transform: translateY(-1px); box-shadow: 0 3px 12px rgba(37,99,235,0.35); }
    }
    .btn-complete {
      background: linear-gradient(135deg, #059669, #047857);
      &:hover { box-shadow: 0 3px 12px rgba(5,150,105,0.35); }
    }
    .btn-refuse {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 8px 14px;
      background: #fff;
      color: #dc2626;
      border: 1.5px solid #fecaca;
      border-radius: 9999px;
      font-size: 0.78rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s;
      white-space: nowrap;
      &:hover { background: #fef2f2; border-color: #dc2626; }
    }
    .btn-in-progress {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 8px 14px;
      background: #e2e8f0;
      color: #64748b;
      border: none;
      border-radius: 9999px;
      font-size: 0.78rem;
      font-weight: 700;
      cursor: not-allowed;
      white-space: nowrap;
    }
    .btn-details {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 8px 14px;
      background: #fff;
      color: #475569;
      border: 1.5px solid #e2e8f0;
      border-radius: 9999px;
      font-size: 0.78rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s;
      white-space: nowrap;
      &:hover { border-color: #059669; color: #059669; }
      &.active { border-color: #059669; background: #ecfdf5; color: #047857; }
    }

    /* ══ DETAIL PANEL ══ */
    .detail-panel {
      background: #fff;
      border: 1.5px solid #eef2f7;
      border-radius: 20px;
      overflow: hidden;
      position: sticky;
      top: 16px;
    }
    .detail-photo-wrap {
      position: relative;
      height: 200px;
      overflow: hidden;
    }
    .detail-photo { width: 100%; height: 100%; object-fit: cover; }
    .detail-badge {
      position: absolute;
      top: 12px;
      right: 12px;
      padding: 5px 12px;
      border-radius: 9999px;
      font-size: 0.76rem;
      font-weight: 700;
      &.urgent { background: #fee2e2; color: #b91c1c; }
      &.pending { background: #fef3c7; color: #b45309; }
      &.new { background: #dbeafe; color: #1d4ed8; }
      &.in_progress { background: #dcfce7; color: #15803d; }
      &.completed { background: #e2e8f0; color: #475569; }
    }
    .detail-body { padding: 20px; display: flex; flex-direction: column; gap: 14px; }
    .detail-title { font-size: 1.2rem; font-weight: 800; color: #091e3a; margin: 0; }
    .detail-meta { display: flex; gap: 16px; flex-wrap: wrap; }
    .detail-section { display: flex; align-items: center; gap: 8px; }
    .section-icon {
      width: 28px; height: 28px;
      border-radius: 8px;
      background: #e8f8f0;
      display: flex;
      align-items: center;
      justify-content: center;
      &.info { background: #fef3c7; svg { color: #b45309; } }
    }
    .detail-section h4 { font-size: 0.85rem; font-weight: 700; color: #374151; margin: 0; }
    .detail-desc { font-size: 0.84rem; color: #475569; line-height: 1.5; margin: 0; }
    .detail-info { display: flex; flex-direction: column; gap: 4px; }
    .detail-info p { font-size: 0.82rem; color: #475569; margin: 0; }
    .history-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
    .history-list li { display: flex; gap: 10px; }
    .history-dot {
      flex: none;
      width: 10px; height: 10px;
      margin-top: 4px;
      border-radius: 50%;
      background: #7c3aed;
      box-shadow: 0 0 0 3px #ede9fe;
    }
    .history-content { display: flex; flex-direction: column; gap: 1px; }
    .history-content strong { font-size: 0.82rem; color: #0f2942; }
    .history-content small { font-size: 0.72rem; color: #94a3b8; }
    .history-content span { font-size: 0.78rem; color: #64748b; }
    .history-empty { font-size: 0.78rem; color: #94a3b8; margin: 0; }
    .btn-accept-large {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 13px 20px;
      background: linear-gradient(135deg, #059669, #0d9468);
      color: #fff;
      border: none;
      border-radius: 14px;
      font-size: 0.92rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s;
      &:hover { transform: translateY(-1px); box-shadow: 0 5px 16px rgba(5,150,105,0.35); }
    }
    .btn-qualify-large {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 13px 20px;
      background: linear-gradient(135deg, #f59e0b, #d97706);
      color: #fff;
      border: none;
      border-radius: 14px;
      font-size: 0.92rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s;
      &:hover { transform: translateY(-1px); box-shadow: 0 5px 16px rgba(245,158,11,0.35); }
    }
    .btn-start-large, .btn-complete-large {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 13px 20px;
      background: linear-gradient(135deg, #2563eb, #1d4ed8);
      color: #fff;
      border: none;
      border-radius: 14px;
      font-size: 0.92rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s;
      &:hover { transform: translateY(-1px); box-shadow: 0 5px 16px rgba(37,99,235,0.35); }
    }
    .btn-complete-large {
      background: linear-gradient(135deg, #059669, #047857);
      &:hover { box-shadow: 0 5px 16px rgba(5,150,105,0.35); }
    }
    .btn-refuse-large {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 12px 20px;
      background: #fff;
      color: #dc2626;
      border: 1.5px solid #fecaca;
      border-radius: 14px;
      font-size: 0.9rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s;
      &:hover { background: #fef2f2; border-color: #dc2626; }
    }
    .detail-map {
      width: 100%;
      height: 250px;
      border-radius: 12px;
      overflow: hidden;
      border: 1.5px solid #e2e8f0;
    }
    .map-unavailable {
      min-height: 120px;
      display: grid;
      place-items: center;
      padding: 20px;
      border: 1.5px dashed #cbd5e1;
      border-radius: 12px;
      background: #f8fafc;
      color: #64748b;
      text-align: center;
      font-size: 0.88rem;
    }
    .map-hint {
      font-size: 0.74rem;
      color: #94a3b8;
      margin: 6px 0 0 0;
      text-align: center;
    }
    .btn-contact {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 12px 20px;
      background: #fff;
      color: #475569;
      border: 1.5px solid #e2e8f0;
      border-radius: 14px;
      font-size: 0.9rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s;
      &:hover { border-color: #059669; color: #059669; }
    }
    .detail-empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 10px;
      padding: 80px 24px;
      color: #94a3b8;
      text-align: center;
      p { font-size: 0.92rem; font-weight: 700; color: #64748b; margin: 0; }
      span { font-size: 0.8rem; }
    }

    /* ══ TOAST ══ */
    .toast {
      position: fixed;
      bottom: 28px; right: 28px;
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

    /* ══ RESPONSIVE ══ */
    @media (max-width: 1100px) {
      .main-content { grid-template-columns: 1fr; }
      .detail-panel { position: static; }
    }
    @media (max-width: 760px) {
      .header-section {
        min-height: 210px;
        padding: 22px;
      }
      .header-left {
        width: 70%;
        gap: 10px;
      }
      .banner-title { font-size: 2rem; }
      .banner-desc { margin-top: 8px; }
      .header-right {
        width: 52%;
        opacity: 0.55;
      }
    }
  `]
})
export class RescueMissionsComponent implements OnInit, OnDestroy {
  private readonly authService = inject(AuthService);
  private readonly reportService = inject(ReportService);

  // State
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly missions = signal<MissionView[]>([]);
  readonly selectedId = signal<number | null>(null);
  readonly selectedDetail = signal<ReportDetail | null>(null);
  readonly selectedHistory = signal<StatusHistory[]>([]);
  readonly detailLoading = signal(false);
  readonly detailError = signal<string | null>(null);
  readonly autoRefreshEnabled = signal(true);
  private refreshTimer?: ReturnType<typeof setInterval>;

  // Carte du trajet de sauvetage
  @ViewChild('rescueMap')
  set rescueMap(container: ElementRef<HTMLDivElement> | undefined) {
    this.mapContainer = container;
    if (!container) {
      this.map?.remove();
      this.map = undefined;
      return;
    }

    queueMicrotask(() => {
      if (this.mapContainer !== container) return;
      if (!this.map) {
        this.initMap();
      } else {
        this.map.invalidateSize();
        this.renderRouteForSelected();
      }
    });
  }
  private mapContainer?: ElementRef<HTMLDivElement>;
  private map?: L.Map;
  private routeLayer = L.layerGroup();
  private missionMarker?: L.Marker;

  // Filters
  activeTab = signal<'all' | 'mine' | 'in_progress' | 'completed'>('all');
  filterLocation = signal('');
  filterType = signal('');
  filterUrgency = signal('');
  sortBy = signal<'recent' | 'urgent'>('recent');

  // Toast
  toastMsg = signal('');
  toastType = signal<'success' | 'error'>('success');

  private currentUserId = computed(() => this.authService.currentUser()?.id ?? null);

  readonly isOwner = computed(() => this.authService.userRole() === 'UTILISATEUR');

  /** Les actions de mission (qualifier, accepter, refuser) restent reservees au veterinaire. */
  readonly isVeterinaire = computed(() => this.authService.userRole() === 'VETERINAIRE');

  readonly cities = computed(() => {
    const set = new Set<string>();
    this.missions().forEach(m => set.add(this.getLocation(m.summary)));
    return Array.from(set);
  });

  readonly categories = computed(() =>
    Array.from(new Set(this.missions().map(m => m.summary.category))));

  readonly filteredMissions = computed(() => {
    let list = this.missions().slice();

    // Tab filter
    const tab = this.activeTab();
    if (tab === 'mine') {
      const uid = this.currentUserId();
      list = list.filter(m => m.detail?.assigneeId != null && Number(m.detail.assigneeId) === uid);
    } else if (tab === 'in_progress') {
      list = list.filter(m => m.summary.status === 'ATTRIBUE' || m.summary.status === 'EN_COURS');
    } else if (tab === 'completed') {
      list = list.filter(m => m.summary.status === 'TERMINE');
    }

    // Location
    if (this.filterLocation()) {
      list = list.filter(m => this.getLocation(m.summary) === this.filterLocation());
    }
    // Type
    if (this.filterType()) {
      list = list.filter(m => m.summary.category === this.filterType());
    }
    // Urgency
    if (this.filterUrgency()) {
      list = list.filter(m => {
        const sev = m.summary.severity;
        if (this.filterUrgency() === 'high') return sev >= 4;
        if (this.filterUrgency() === 'medium') return sev === 2 || sev === 3;
        return sev <= 1;
      });
    }

    // Sort
    if (this.sortBy() === 'urgent') {
      list.sort((a, b) => b.summary.priorityScore - a.summary.priorityScore);
    } else {
      list.sort((a, b) => new Date(b.summary.createdAt).getTime() - new Date(a.summary.createdAt).getTime());
    }

    return list;
  });

  ngOnInit(): void {
    this.loadMissions();
    this.refreshTimer = setInterval(() => {
      if (this.autoRefreshEnabled() && !document.hidden && !this.loading()) {
        this.loadMissions();
      }
    }, 30_000);

  }

  ngOnDestroy(): void {
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    if (this.map) this.map.remove();
  }

  // ── Carte du trajet de sauvetage ──────────────────────────────────
  private initMap(): void {
    const detail = this.selectedDetail();
    if (!this.mapContainer?.nativeElement || !detail || !this.hasGpsPosition(detail)) return;
    this.map = L.map(this.mapContainer.nativeElement, {
      center: [detail.latitude, detail.longitude],
      zoom: 13,
      zoomControl: true,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(this.map);
    this.routeLayer.addTo(this.map);
    this.renderRouteForSelected();
  }

  /** Affiche le trajet base -> animal sur la carte pour la mission selectionnee. */
  private renderRouteForSelected(): void {
    if (!this.map) return;
    this.routeLayer.clearLayers();
    this.missionMarker = undefined;

    const d = this.selectedDetail();
    if (!d || !this.hasGpsPosition(d)) return;

    const target: L.LatLngExpression = [d.latitude, d.longitude];
    // Reprend le point de coordination deja utilise par le tableau de coordination.
    const base: L.LatLngExpression = [34.747, 10.758];

    // Marqueur de la base
    L.circleMarker(base, {
      radius: 9, color: '#2563eb', fillColor: '#3b82f6', fillOpacity: 1, weight: 3,
    }).bindPopup('<b>Base de départ</b><br>Centre de coordination').addTo(this.routeLayer);

    // Marqueur de l'animal avec l'icone publique fournie.
    const pawIcon = L.icon({
      iconUrl: '/paw-green.png',
      iconSize: [48, 30],
      iconAnchor: [24, 15],
      popupAnchor: [0, -15],
      className: 'paw-image-pin',
    });
    L.marker(target, { icon: pawIcon }).bindPopup(`<b>${d.species}</b><br>${this.getLocation(d)}`).addTo(this.routeLayer);

    // Ligne du trajet (bleu pointille)
    L.polyline([base, target], {
      color: '#2563eb', weight: 4, opacity: 0.85, dashArray: '8, 8', lineCap: 'round',
    }).addTo(this.routeLayer);

    this.map.fitBounds(L.latLngBounds([base, target]).pad(0.3));
  }

  hasGpsPosition(report: ReportDetail): boolean {
    return Number.isFinite(report.latitude)
      && Number.isFinite(report.longitude)
      && report.latitude >= -90
      && report.latitude <= 90
      && report.longitude >= -180
      && report.longitude <= 180;
  }

  loadMissions(): void {
    this.loading.set(true);
    this.loadError.set(null);
    // Le proprietaire ne suit que les missions liees a ses propres signalements ;
    // le veterinaire voit toutes les missions ouvertes pour intervenir.
    const source = this.isOwner()
      ? this.reportService.mine()
      : forkJoin({
          active: this.reportService.list(),
          completed: this.reportService.list({ statuses: ['TERMINE'] }).pipe(catchError(() => of([] as ReportSummary[]))),
        }).pipe(
          map(({ active, completed }) => {
            const seen = new Set<number>();
            return [...active, ...completed].filter(r => {
              if (seen.has(r.id)) return false;
              seen.add(r.id);
              return true;
            });
          })
        );
    source.pipe(
      catchError(error => {
        this.loadError.set(apiErrorMessage(error));
        return of(null as ReportSummary[] | null);
      }),
      switchMap(summaries => {
        if (summaries === null) return of(null);
        if (summaries.length === 0) {
          return of({ summaries, details: [] as Array<ReportDetail | null> });
        }

        const detailCalls = summaries.map(summary =>
          this.reportService.get(summary.id).pipe(catchError(error => {
            this.loadError.set(apiErrorMessage(error));
            return of(null);
          }))
        );
        return forkJoin(detailCalls).pipe(map(details => ({ summaries, details })));
      }),
      finalize(() => this.loading.set(false))
    ).subscribe(result => {
      if (result === null) return;

      const views: MissionView[] = result.summaries.map((summary, index) => ({
        summary,
        detail: result.details[index] ?? undefined,
      }));
      this.missions.set(views);

      const currentId = this.selectedId();
      const selected = currentId === null
        ? undefined
        : views.find(view => view.summary.id === currentId);

      if (!selected) {
        this.clearSelectedMission();
        return;
      }

      this.selectedDetail.set(selected.detail ?? null);
      this.detailLoading.set(false);
      this.detailError.set(selected.detail ? null : this.loadError());
      if (selected.detail) this.loadHistory(selected.summary.id, selected.detail.history);
      this.renderRouteForSelected();
    });
  }

  toggleAutoRefresh(): void {
    const enabled = !this.autoRefreshEnabled();
    this.autoRefreshEnabled.set(enabled);
    if (enabled && !document.hidden && !this.loading()) this.loadMissions();
  }

  selectMission(id: number): void {
    this.selectedId.set(id);
    this.selectedHistory.set([]);
    this.detailError.set(null);
    const view = this.missions().find(m => m.summary.id === id);
    if (view?.detail) {
      this.detailLoading.set(false);
      this.selectedDetail.set(view.detail);
      this.loadHistory(id, view.detail.history);
      this.renderRouteForSelected();
    } else {
      this.selectedDetail.set(null);
      this.loadSelectedDetail(id);
    }
  }

  private loadSelectedDetail(id: number): void {
    this.detailLoading.set(true);
    this.reportService.get(id).pipe(
      catchError(error => {
        if (this.selectedId() === id) this.detailError.set(apiErrorMessage(error));
        return of(null);
      }),
      finalize(() => {
        if (this.selectedId() === id) this.detailLoading.set(false);
      })
    ).subscribe(detail => {
      if (!detail || this.selectedId() !== id) return;
      this.selectedDetail.set(detail);
      this.missions.update(list => list.map(m => m.summary.id === id ? { ...m, detail } : m));
      this.loadHistory(id, detail.history);
      this.renderRouteForSelected();
    });
  }

  retrySelectedMission(): void {
    const id = this.selectedId();
    if (id === null) return;
    this.detailError.set(null);
    this.loadSelectedDetail(id);
  }

  private clearSelectedMission(): void {
    this.selectedId.set(null);
    this.selectedDetail.set(null);
    this.selectedHistory.set([]);
    this.detailLoading.set(false);
    this.detailError.set(null);
    this.renderRouteForSelected();
  }

  /**
   * US24 : charge l'historique (report_status_history) du signalement selectionne.
   * L'endpoint le detaille deja pour l'auteur/l'intervenant ; on l'utilise sinon en repli.
   */
  private loadHistory(id: number, fallback?: StatusHistory[] | null): void {
    if (fallback && fallback.length > 0) {
      this.selectedHistory.set(fallback);
      return;
    }
    this.reportService.history(id).pipe(catchError(() => of([] as StatusHistory[]))).subscribe(history => {
      if (this.selectedId() === id) this.selectedHistory.set(history);
    });
  }

  statusLabel(status: ReportStatus): string {
    return STATUS_LABELS[status];
  }

  setTab(tab: 'all' | 'mine' | 'in_progress' | 'completed'): void {
    this.activeTab.set(tab);
    this.clearSelectionIfFilteredOut();
  }

  setFilterLocation(value: string): void {
    this.filterLocation.set(value);
    this.clearSelectionIfFilteredOut();
  }

  setFilterType(value: string): void {
    this.filterType.set(value);
    this.clearSelectionIfFilteredOut();
  }

  setFilterUrgency(value: string): void {
    this.filterUrgency.set(value);
    this.clearSelectionIfFilteredOut();
  }

  setSortBy(value: string): void {
    this.sortBy.set(value === 'urgent' ? 'urgent' : 'recent');
  }

  categoryLabel(category: ReportCategory): string {
    return CATEGORY_LABELS[category];
  }

  private clearSelectionIfFilteredOut(): void {
    const selectedId = this.selectedId();
    if (selectedId !== null && !this.filteredMissions().some(m => m.summary.id === selectedId)) {
      this.clearSelectedMission();
    }
  }

  /** Un signalement NOUVEAU doit d'abord etre qualifie avant de pouvoir etre accepte. */
  canQualify(report: ReportSummary | ReportDetail): boolean {
    return (report as any).status === 'NOUVEAU';
  }

  canAccept(report: ReportSummary | ReportDetail): boolean {
    return (report as any).status === 'QUALIFIE';
  }

  /** Refus possible tant que la mission n'est pas attribuee (NOUVEAU / QUALIFIE). */
  canRefuse(report: ReportSummary | ReportDetail): boolean {
    const status = (report as any).status as ReportStatus;
    return status === 'NOUVEAU' || status === 'QUALIFIE';
  }

  isMissionActive(report: ReportSummary | ReportDetail): boolean {
    const s = (report as any).status as ReportStatus;
    return s === 'ATTRIBUE' || s === 'EN_COURS' || s === 'TERMINE';
  }

  private isAssignedToCurrentVet(target: MissionView | ReportSummary | ReportDetail): boolean {
    const detail = (target as MissionView).detail ?? (target as ReportDetail);
    const assigneeId = detail?.assigneeId;
    return assigneeId != null && Number(assigneeId) === this.currentUserId();
  }

  canStartIntervention(target: MissionView | ReportSummary | ReportDetail): boolean {
    const status = ((target as MissionView).summary?.status ?? (target as any).status) as ReportStatus;
    return status === 'ATTRIBUE' && this.isAssignedToCurrentVet(target);
  }

  canCompleteMission(target: MissionView | ReportSummary | ReportDetail): boolean {
    const status = ((target as MissionView).summary?.status ?? (target as any).status) as ReportStatus;
    return status === 'EN_COURS' && this.isAssignedToCurrentVet(target);
  }

  startMission(id: number): void {
    this.reportService.changeStatus(id, 'EN_COURS', 'Intervention démarrée par le vétérinaire').pipe(
      catchError(() => {
        this.showToast('Démarrage impossible. Réessayez.', 'error');
        return of(null);
      })
    ).subscribe(res => {
      if (res) {
        this.showToast('Intervention démarrée.', 'success');
        this.missions.update(list => list.map(m =>
          m.summary.id === id
            ? { summary: { ...m.summary, status: 'EN_COURS' as ReportStatus }, detail: res as ReportDetail }
            : m
        ));
        if (this.selectedId() === id) {
          this.selectedDetail.set(res as ReportDetail);
          this.loadHistory(id, res.history);
        }
      }
    });
  }

  completeMission(id: number): void {
    this.reportService.changeStatus(id, 'TERMINE', 'Mission clôturée par le vétérinaire').pipe(
      catchError(() => {
        this.showToast('Clôture impossible. Réessayez.', 'error');
        return of(null);
      })
    ).subscribe(res => {
      if (res) {
        this.showToast('Mission clôturée.', 'success');
        this.missions.update(list => list.map(m =>
          m.summary.id === id
            ? { summary: { ...m.summary, status: 'TERMINE' as ReportStatus }, detail: res as ReportDetail }
            : m
        ));
        if (this.selectedId() === id) {
          this.selectedDetail.set(res as ReportDetail);
          this.loadHistory(id, res.history);
        }
      }
    });
  }

  qualifyMission(id: number): void {
    this.reportService.changeStatus(id, 'QUALIFIE', 'Qualification pour prise en charge').pipe(
      catchError(() => {
        this.showToast('Qualification impossible. Réessayez.', 'error');
        return of(null);
      })
    ).subscribe(res => {
      if (res) {
        this.showToast('Signalement qualifié.', 'success');
        this.missions.update(list => list.map(m =>
          m.summary.id === id
            ? { summary: { ...m.summary, status: 'QUALIFIE' as ReportStatus }, detail: res as ReportDetail }
            : m
        ));
        if (this.selectedId() === id) this.selectedDetail.set(res as ReportDetail);
      }
    });
  }

  refuseMission(id: number): void {
    this.reportService.changeStatus(id, 'REJETE', 'Signalement refusé par le vétérinaire').pipe(
      catchError(() => {
        this.showToast('Refus impossible. Réessayez.', 'error');
        return of(null);
      })
    ).subscribe(res => {
      if (res) {
        this.showToast('Signalement refusé.', 'success');
        this.missions.update(list => list.map(m =>
          m.summary.id === id
            ? { summary: { ...m.summary, status: 'REJETE' as ReportStatus }, detail: res as ReportDetail }
            : m
        ));
        if (this.selectedId() === id) {
          this.selectedDetail.set(res as ReportDetail);
          this.loadHistory(id, res.history);
        }
      }
    });
  }

  acceptMission(id: number): void {
    this.reportService.accept(id).pipe(
      catchError(() => {
        this.showToast('Cette mission est déjà attribuée.', 'error');
        return of(null);
      })
    ).subscribe(res => {
      if (res) {
        this.showToast('Mission acceptée.', 'success');
        this.missions.update(list => list.map(m =>
          m.summary.id === id
            ? { summary: { ...m.summary, status: 'ATTRIBUE' as ReportStatus }, detail: res as ReportDetail }
            : m
        ));
        if (this.selectedId() === id) this.selectedDetail.set(res as ReportDetail);
      }
    });
  }

  getTitle(report: ReportSummary | ReportDetail): string {
    const species = (report.species || 'Animal').toLowerCase();
    const cat = report.category;
    const catLabel = CATEGORY_LABELS[cat as ReportCategory] || 'Signalement';
    return `${species.charAt(0).toUpperCase() + species.slice(1)} ${catLabel.toLowerCase()}`;
  }

  getLocation(report: ReportSummary | ReportDetail): string {
    const lat = (report as any).latitude;
    const lng = (report as any).longitude;
    if (lat != null && lng != null) {
      return nearestCity(lat, lng);
    }
    return 'Tunisie';
  }

  getBadgeLabel(report: ReportSummary | ReportDetail): string {
    const sev = report.severity;
    const status = (report as any).status as ReportStatus;
    if (sev >= 4 && status !== 'EN_COURS' && status !== 'TERMINE') return '⚠ Urgente';
    if (status === 'EN_COURS') return '▶ En cours';
    if (status === 'TERMINE') return '✓ Terminée';
    if (status === 'ATTRIBUE') return '▶ En cours';
    if (status === 'QUALIFIE') return '⏳ En attente';
    return '★ Nouvelle';
  }

  getBadgeClass(report: ReportSummary | ReportDetail): string {
    const sev = report.severity;
    const status = (report as any).status as ReportStatus;
    if (sev >= 4 && status !== 'EN_COURS' && status !== 'TERMINE') return 'urgent';
    if (status === 'EN_COURS' || status === 'ATTRIBUE') return 'in_progress';
    if (status === 'TERMINE') return 'completed';
    if (status === 'QUALIFIE') return 'pending';
    return 'new';
  }

  getDescription(m: MissionView): string {
    return m.detail?.description || `${CATEGORY_LABELS[m.summary.category as ReportCategory] || 'Animal'} à ${this.getLocation(m.summary)}.`;
  }

  timeAgo(iso: string): string {
    return timeAgo(iso);
  }

  onAvatarErr(event: Event): void {
    (event.target as HTMLImageElement).src = 'assets/images/buddy-avatar.png';
  }

  onHeroErr(event: Event): void {
    (event.target as HTMLImageElement).style.display = 'none';
  }

  private showToast(msg: string, type: 'success' | 'error'): void {
    this.toastMsg.set(msg);
    this.toastType.set(type);
    setTimeout(() => this.toastMsg.set(''), 3500);
  }
}
