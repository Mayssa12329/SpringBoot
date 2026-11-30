import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { catchError, forkJoin, of } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { ReportService } from '../helpanimal/core/report.service';
import { ReportCategory, ReportDetail, ReportStatus, ReportSummary, STATUS_LABELS, CATEGORY_LABELS } from '../helpanimal/core/models';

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
          <button class="tab" [class.active]="activeTab() === 'mine'" (click)="setTab('mine')">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
            Mes missions
          </button>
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
          <span>Notifications en temps réel</span>
          <button class="toggle" [class.on]="notificationsEnabled()" (click)="notificationsEnabled.set(!notificationsEnabled())">
            <span class="toggle-knob"></span>
          </button>
        </div>
      </div>

      <!-- ══════════ FILTERS BAR ══════════ -->
      <div class="filters-bar">
        <div class="filters-left">
          <div class="filter-group">
            <span class="filter-label">Localisation :</span>
            <select class="filter-select" [(ngModel)]="filterLocation">
              <option value="">Toutes</option>
              @for (c of cities(); track c) { <option [value]="c">{{ c }}</option> }
            </select>
          </div>
          <div class="filter-group">
            <span class="filter-label">Type :</span>
            <select class="filter-select" [(ngModel)]="filterType">
              <option value="">Tous</option>
              <option value="BLESSE">Blessé</option>
              <option value="MALADE">Malade</option>
              <option value="ABANDONNE">Abandonné</option>
              <option value="PERDU">Perdu</option>
              <option value="MALTRAITE">Maltraité</option>
              <option value="AUTRE">Autre</option>
            </select>
          </div>
          <div class="filter-group">
            <span class="filter-label">Urgence :</span>
            <select class="filter-select" [(ngModel)]="filterUrgency">
              <option value="">Toutes</option>
              <option value="high">Urgente</option>
              <option value="medium">Moyenne</option>
              <option value="low">Faible</option>
            </select>
          </div>
        </div>
        <div class="filters-right">
          <span class="filter-label">Trier par :</span>
          <select class="filter-select sort-select" [(ngModel)]="sortBy">
            <option value="recent">Plus récentes</option>
            <option value="urgent">Plus urgentes</option>
          </select>
        </div>
      </div>

      <!-- ══════════ MAIN CONTENT ══════════ -->
      <div class="main-content">

        <!-- Left: Mission List -->
        <div class="missions-list">
          @if (loading()) {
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
              <div class="mission-card" [class.selected]="selectedId() === m.summary.id" (click)="selectMission(m.summary.id)">
                <div class="mission-photo-wrap">
                  <img [src]="m.summary.photoUrl || 'assets/images/buddy-avatar.png'" [alt]="m.summary.species" class="mission-photo" (error)="onAvatarErr($event)" />
                </div>
                <div class="mission-body">
                  <div class="mission-top">
                    <span class="status-badge" [class]="getBadgeClass(m.summary)">
                      {{ getBadgeLabel(m.summary) }}
                    </span>
                    <button class="check-btn" title="Marquer">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="20 6 9 17 4 12"/></svg>
                    </button>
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
                  @if (canAccept(m.summary)) {
                    <button class="btn-accept" (click)="$event.stopPropagation(); acceptMission(m.summary.id)">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="14" height="14"><polyline points="20 6 9 17 4 12"/></svg>
                      Accepter la mission
                    </button>
                  } @else {
                    <button class="btn-in-progress" disabled>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>
                      Mission en cours
                    </button>
                  }
                  <button class="btn-details" (click)="$event.stopPropagation(); selectMission(m.summary.id)">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                    Voir détails
                  </button>
                </div>
              </div>
            }
          }
        </div>

        <!-- Right: Detail Panel -->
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
                <p><strong>Contact :</strong> 98 765 432</p>
                <p><strong>Adresse :</strong> {{ getLocation(d) }}</p>
              </div>
              @if (canAccept(d)) {
                <button class="btn-accept-large" (click)="acceptMission(d.id)">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="18" height="18"><polyline points="20 6 9 17 4 12"/></svg>
                  Accepter la mission
                </button>
              } @else {
                <button class="btn-accept-large" disabled style="opacity:0.6;cursor:not-allowed;">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>
                  Mission en cours
                </button>
              }
              <button class="btn-contact">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                Contacter le demandeur
              </button>
            </div>
          } @else {
            <div class="detail-empty">
              <svg viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="1.5" width="56" height="56"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
              <p>Sélectionnez une mission</p>
              <span>pour voir les détails</span>
            </div>
          }
        </div>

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
      cursor: pointer;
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
export class RescueMissionsComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly reportService = inject(ReportService);

  // State
  readonly loading = signal(true);
  readonly missions = signal<MissionView[]>([]);
  readonly selectedId = signal<number | null>(null);
  readonly selectedDetail = signal<ReportDetail | null>(null);
  readonly notificationsEnabled = signal(true);

  // Filters
  activeTab = signal<'all' | 'mine' | 'in_progress' | 'completed'>('all');
  filterLocation = '';
  filterType = '';
  filterUrgency = '';
  sortBy = 'recent';

  // Toast
  toastMsg = signal('');
  toastType = signal<'success' | 'error'>('success');

  private currentUserId = computed(() => this.authService.currentUser()?.id ?? null);

  readonly cities = computed(() => {
    const set = new Set<string>();
    this.missions().forEach(m => set.add(this.getLocation(m.summary)));
    return Array.from(set);
  });

  readonly filteredMissions = computed(() => {
    let list = this.missions().slice();

    // Tab filter
    const tab = this.activeTab();
    if (tab === 'mine') {
      const uid = this.currentUserId();
      list = list.filter(m => m.detail?.assigneeId != null && Number(m.detail.assigneeId) === uid);
    } else if (tab === 'in_progress') {
      list = list.filter(m => m.summary.status === 'EN_COURS');
    } else if (tab === 'completed') {
      list = list.filter(m => m.summary.status === 'TERMINE');
    }

    // Location
    if (this.filterLocation) {
      list = list.filter(m => this.getLocation(m.summary) === this.filterLocation);
    }
    // Type
    if (this.filterType) {
      list = list.filter(m => m.summary.category === this.filterType);
    }
    // Urgency
    if (this.filterUrgency) {
      list = list.filter(m => {
        const sev = m.summary.severity;
        if (this.filterUrgency === 'high') return sev >= 4;
        if (this.filterUrgency === 'medium') return sev === 2 || sev === 3;
        return sev <= 1;
      });
    }

    // Sort
    if (this.sortBy === 'urgent') {
      list.sort((a, b) => b.summary.priorityScore - a.summary.priorityScore);
    } else {
      list.sort((a, b) => new Date(b.summary.createdAt).getTime() - new Date(a.summary.createdAt).getTime());
    }

    return list;
  });

  ngOnInit(): void {
    this.loadMissions();
  }

  private loadMissions(): void {
    this.loading.set(true);
    this.reportService.list().pipe(
      catchError(() => of([]))
    ).subscribe(summaries => {
      const list = summaries || [];
      // Fetch details for each to know assigneeId (for "Mes missions")
      const detailCalls = list.map(s =>
        this.reportService.get(s.id).pipe(catchError(() => of(null)))
      );

      forkJoin(detailCalls).subscribe(details => {
        const views: MissionView[] = list.map((summary, i) => ({
          summary,
          detail: details[i] || undefined
        }));
        this.missions.set(views);
        this.loading.set(false);

        // Auto-select first mission
        if (views.length > 0) {
          this.selectMission(views[0].summary.id);
        }
      });
    });
  }

  selectMission(id: number): void {
    this.selectedId.set(id);
    const view = this.missions().find(m => m.summary.id === id);
    if (view?.detail) {
      this.selectedDetail.set(view.detail);
    } else {
      // Fetch detail if not loaded
      this.reportService.get(id).pipe(catchError(() => of(null))).subscribe(d => {
        if (d) {
          this.selectedDetail.set(d);
          this.missions.update(list => list.map(m => m.summary.id === id ? { ...m, detail: d } : m));
        }
      });
    }
  }

  setTab(tab: 'all' | 'mine' | 'in_progress' | 'completed'): void {
    this.activeTab.set(tab);
  }

  canAccept(report: ReportSummary | ReportDetail): boolean {
    const s = (report as any).status as ReportStatus;
    return s === 'QUALIFIE';
  }

  acceptMission(id: number): void {
    this.reportService.accept(id).pipe(
      catchError(err => {
        const msg = err?.error?.message || 'Cette mission est déjà prise par un autre vétérinaire.';
        this.showToast(msg, 'error');
        return of(null);
      })
    ).subscribe(res => {
      if (res) {
        this.showToast('Mission acceptée avec succès !', 'success');
        // Update local state
        this.missions.update(list => list.map(m =>
          m.summary.id === id
            ? { summary: { ...m.summary, status: 'ATTRIBUE' as ReportStatus }, detail: res as ReportDetail }
            : m
        ));
        if (this.selectedId() === id) {
          this.selectedDetail.set(res as ReportDetail);
        }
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
