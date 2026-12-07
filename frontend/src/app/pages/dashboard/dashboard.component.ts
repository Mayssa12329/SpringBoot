import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { catchError, forkJoin, of } from 'rxjs';
import { RescueService } from '../../services/rescue.service';
import { AuthService } from '../../services/auth.service';

interface VetAppointment {
  id: number;
  time: string;
  timeTheme: 'mint' | 'blue' | 'indigo';
  petName: string;
  gender: '♀' | '♂';
  reason: string;
  status: 'Confirmé' | 'En cours' | 'À venir' | 'Terminé' | 'Annulé' | 'Refusé' | 'En attente';
  statusType: 'confirmed' | 'in-progress' | 'upcoming';
  avatar: string;
}

interface VetAlert {
  id: number;
  title: string;
  subtitle?: string;
  timeAgo: string;
  type: 'orange' | 'pink' | 'blue' | 'green';
}

interface CareItem {
  id: string;
  petName: string;
  kind: 'Vaccination' | 'Traitement';
  label: string;
  dueLabel: string;
  overdue: boolean;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="vet-dash">

      <!-- ══════════════ 1. HERO BANNER — style PetPass avec fond vagues ══════════════ -->
      <section class="petpass-banner">
        <!-- Fond SVG vagues vertes identique à PetPass -->
        <div class="banner-bg-decor" aria-hidden="true">
          <svg class="organic-waves" viewBox="0 0 1000 240" preserveAspectRatio="none">
            <path d="M0,0 L1000,0 L1000,240 L0,240 Z" fill="url(#dashBannerGrad)" />
            <!-- Vagues douces -->
            <path d="M420,240 C530,170 590,90 710,75 C820,60 920,115 1000,105 L1000,240 Z" fill="#9de6c6" opacity="0.55"/>
            <path d="M520,240 C630,195 700,135 830,128 C920,120 970,155 1000,155 L1000,240 Z" fill="#75dab1" opacity="0.45"/>
            <path d="M360,240 C440,190 510,180 620,210 C700,230 840,240 1000,225 L1000,240 Z" fill="#60ce9f" opacity="0.35"/>
            <defs>
              <linearGradient id="dashBannerGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#def7ec"/>
                <stop offset="35%" stop-color="#d0f4e5"/>
                <stop offset="65%" stop-color="#ddf7ee"/>
                <stop offset="85%" stop-color="#c1edd8"/>
                <stop offset="100%" stop-color="#b6ead2"/>
              </linearGradient>
            </defs>
          </svg>
        </div>

        <!-- Patte 3D décorative -->
        <div class="paw-3d-wrap" aria-hidden="true">
          <img src="assets/images/green-paw-3d.png" alt="" class="paw-3d-img"
               (error)="onPawErr($event)" />
        </div>

        <!-- Contenu texte gauche — style identique au PetPass -->
        <div class="banner-content">
          <h1 class="banner-title">
            @if (vetFirstName()) {
              <span class="title-dark">Bonjour </span>Dr. {{ vetFirstName() }} <span class="wave-hand">👋</span>
            } @else {
              <span class="title-dark">Bonjour</span> <span class="wave-hand">👋</span>
            }
          </h1>
          <h2 class="banner-subtitle">Prenez soin de nos compagnons à quatre pattes</h2>
          <p class="banner-desc">
            Gérez vos rendez-vous, dossiers médicaux<br/>
            et missions de sauvetage, tout au même endroit.
          </p>
          <button class="btn-banner-cta" (click)="goTo('/vet-schedule')">
            <span>Voir mon agenda</span>
            <svg class="arrow-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
              <line x1="5" y1="12" x2="19" y2="12"></line>
              <polyline points="12 5 19 12 12 19"></polyline>
            </svg>
          </button>
        </div>

        <!-- Image chien + chat à droite -->
        <div class="banner-illustration-wrap">
          <img
            src="assets/images/vet-hero-pets-clean.png"
            alt="Compagnons"
            class="banner-pets-img"
            (error)="onHeroImgErr($event)"
          />
        </div>
      </section>

      <!-- ══════════════ 2. KPI STATS ROW — données réelles PostgreSQL ══════════════ -->
      <div class="stats-row">

        <!-- 1. Tous mes rendez-vous -->
        <div class="stat-card" (click)="goTo('/vet-schedule')" style="cursor: pointer;">
          <div class="stat-icon-wrap">
            <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" stroke-linecap="round" width="34" height="34">
              <rect x="3" y="4" width="18" height="18" rx="2"/>
              <line x1="16" y1="2" x2="16" y2="6"/>
              <line x1="8" y1="2" x2="8" y2="6"/>
              <line x1="3" y1="10" x2="21" y2="10"/>
              <rect x="7" y="13" width="3" height="3" rx="0.5" fill="#059669" stroke="none"/>
              <rect x="12" y="13" width="3" height="3" rx="0.5" fill="#059669" stroke="none"/>
            </svg>
          </div>
          <div class="stat-info">
            <span class="stat-number">{{ stats().todayAppointments }}</span>
            <span class="stat-label">Tous mes rendez-vous</span>
          </div>
          <div class="stat-arrow-btn">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="13" height="13">
              <line x1="5" y1="12" x2="19" y2="12"></line>
              <polyline points="12 5 19 12 12 19"></polyline>
            </svg>
          </div>
        </div>

        <!-- 2. Dossiers autorisés -->
        <div class="stat-card">
          <div class="stat-icon-wrap">
            <svg viewBox="0 0 24 24" fill="#059669" width="34" height="34">
              <path d="M10 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/>
            </svg>
          </div>
          <div class="stat-info">
            <span class="stat-number">{{ stats().authorizedRecords }}</span>
            <span class="stat-label">Dossiers autorisés</span>
          </div>
          <div class="stat-arrow-btn">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="13" height="13">
              <line x1="5" y1="12" x2="19" y2="12"></line>
              <polyline points="12 5 19 12 12 19"></polyline>
            </svg>
          </div>
        </div>

        <!-- 3. Demandes en attente -->
        <div class="stat-card">
          <div class="stat-icon-wrap">
            <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" stroke-linecap="round" width="34" height="34">
              <circle cx="12" cy="12" r="9"/>
              <polyline points="12 7 12 12 15.5 14"/>
            </svg>
          </div>
          <div class="stat-info">
            <span class="stat-number">{{ stats().pendingRequests }}</span>
            <span class="stat-label">
              <span class="amber-dot-inline"></span>
              Demandes en attente
            </span>
          </div>
          <div class="stat-arrow-btn">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="13" height="13">
              <line x1="5" y1="12" x2="19" y2="12"></line>
              <polyline points="12 5 19 12 12 19"></polyline>
            </svg>
          </div>
        </div>

        <!-- 4. Missions de sauvetage -->
        <div class="stat-card">
          <div class="stat-icon-wrap">
            <img src="assets/images/green-paw-3d.png" alt="Missions" class="kpi-paw-img"
                 (error)="onPawErr($event)" />
          </div>
          <div class="stat-info">
            <span class="stat-number">{{ stats().rescueMissions }}</span>
            <span class="stat-label">Missions de sauvetage</span>
          </div>
          <div class="stat-arrow-btn">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="13" height="13">
              <line x1="5" y1="12" x2="19" y2="12"></line>
              <polyline points="12 5 19 12 12 19"></polyline>
            </svg>
          </div>
        </div>

      </div>

      <!-- ══════════════ 3. SECTION CENTRALE (2 colonnes) ══════════════ -->
      <div class="middle-grid">

        <!-- Left: Rendez-vous du jour -->
        <div class="panel-card appointments-panel">
          <div class="panel-wave-bottom">
            <svg viewBox="0 0 500 70" preserveAspectRatio="none">
              <path d="M0,45 C140,10 310,65 500,25 L500,70 L0,70 Z" fill="rgba(16,185,129,0.1)"/>
            </svg>
          </div>

          <div class="panel-header">
            <div class="panel-title-wrap">
              <div class="panel-header-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="18" height="18">
                  <rect x="3" y="4" width="18" height="18" rx="3"/>
                  <line x1="16" y1="2" x2="16" y2="6"/>
                  <line x1="8" y1="2" x2="8" y2="6"/>
                  <line x1="3" y1="10" x2="21" y2="10"/>
                </svg>
              </div>
              <h2>Mes rendez-vous</h2>
            </div>
            <button type="button" class="btn-link" (click)="goTo('/agenda')">Voir tout →</button>
          </div>

          <div class="appt-rows">
            @for (appt of todayAppointments(); track appt.id) {
              <div class="appt-item">
                <span class="time-pill theme-{{ appt.timeTheme }}">{{ appt.time }}</span>
                <img [src]="appt.avatar" [alt]="appt.petName" class="pet-avatar"
                     (error)="onAvatarErr($event)" />
                <div class="pet-meta">
                  <div class="pet-name-line">
                    <span class="pet-name">{{ appt.petName }}</span>
                    <span class="gender-sym" [class.female]="appt.gender === '♀'" [class.male]="appt.gender === '♂'">{{ appt.gender }}</span>
                  </div>
                  <div class="pet-reason">{{ appt.reason }}</div>
                </div>
                <span class="status-pill" [class]="appt.statusType">
                  @if (appt.statusType === 'confirmed') {
                    <span class="status-check">✓</span>
                  } @else if (appt.statusType === 'in-progress') {
                    <span class="status-dot-blue"></span>
                  } @else {
                    <span class="status-clock">🕒</span>
                  }
                  {{ appt.status }}
                </span>
                <button type="button" class="row-menu-btn" (click)="goTo('/vet-schedule')" title="Voir dans l'agenda">⋮</button>
              </div>
            }
            @if (todayAppointments().length === 0) {
              <div class="empty-state">Aucun rendez-vous enregistré</div>
            }
          </div>

          <div class="panel-footer-action">
            <button type="button" class="btn-manage-agenda" (click)="goTo('/vet-schedule')">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
                <rect x="3" y="4" width="18" height="18" rx="3"/>
                <line x1="16" y1="2" x2="16" y2="6"/>
                <line x1="8" y1="2" x2="8" y2="6"/>
                <line x1="3" y1="10" x2="21" y2="10"/>
              </svg>
              Gérer mon agenda
            </button>
          </div>
        </div>

        <!-- Right: Alertes récentes -->
        <div class="panel-card alerts-panel">
          <div class="panel-header">
            <div class="panel-title-wrap">
              <div class="panel-header-icon">
                <svg viewBox="0 0 24 24" fill="#059669" width="18" height="18">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" fill="none" stroke="#059669" stroke-width="2"/>
                </svg>
              </div>
              <h2>Alertes récentes</h2>
            </div>
            <button type="button" class="btn-link" (click)="goTo('/rescuecoordination')">Voir tout →</button>
          </div>

          <div class="alert-rows">
            @for (alert of recentAlerts(); track alert.id) {
              <div class="alert-item" (click)="onAlertClick(alert)">
                <div class="alert-circle" [class]="alert.type">
                  @if (alert.type === 'orange') {
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" width="16" height="16">
                      <circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/>
                    </svg>
                  } @else if (alert.type === 'pink') {
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" width="16" height="16">
                      <path d="m18 2 4 4"/><path d="m17 7 3-3"/><path d="M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5"/><path d="m9 11 4 4"/>
                    </svg>
                  } @else if (alert.type === 'blue') {
                    <svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16">
                      <path d="M12 2L1 21h22L12 2zm1 14h-2v-2h2v2zm0-4h-2V8h2v4z"/>
                    </svg>
                  } @else {
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" width="16" height="16">
                      <polyline points="20 6 9 17 4 12"/>
                    </svg>
                  }
                </div>
                <div class="alert-text-col">
                  <div class="alert-title">{{ alert.title }}</div>
                  @if (alert.subtitle) {
                    <div class="alert-subtitle">{{ alert.subtitle }}</div>
                  }
                </div>
                <div class="alert-right">
                  <span class="alert-time">{{ alert.timeAgo }}</span>
                  <span class="alert-chevron">›</span>
                </div>
              </div>
            }
            @if (recentAlerts().length === 0) {
              <div class="empty-state">Aucune alerte récente</div>
            }
          </div>
        </div>

      </div>

      <!-- ══════════════ 3b. PROCHAINES CONSULTATIONS & SUIVI MÉDICAL ══════════════ -->
      <div class="middle-grid">

        <!-- Left: Prochaines consultations (au-delà d'aujourd'hui) -->
        <div class="panel-card appointments-panel">
          <div class="panel-header">
            <div class="panel-title-wrap">
              <div class="panel-header-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="18" height="18">
                  <circle cx="12" cy="12" r="9"/>
                  <polyline points="12 7 12 12 15.5 14"/>
                </svg>
              </div>
              <h2>Prochaines consultations</h2>
            </div>
            <button type="button" class="btn-link" (click)="goTo('/agenda')">Voir tout →</button>
          </div>

          <div class="appt-rows">
            @for (appt of upcomingAppointments(); track appt.id) {
              <div class="appt-item">
                <span class="time-pill theme-{{ appt.timeTheme }}">{{ appt.time }}</span>
                <img [src]="appt.avatar" [alt]="appt.petName" class="pet-avatar"
                     (error)="onAvatarErr($event)" />
                <div class="pet-meta">
                  <div class="pet-name-line">
                    <span class="pet-name">{{ appt.petName }}</span>
                    <span class="gender-sym" [class.female]="appt.gender === '♀'" [class.male]="appt.gender === '♂'">{{ appt.gender }}</span>
                  </div>
                  <div class="pet-reason">{{ appt.reason }}</div>
                </div>
                <span class="status-pill" [class]="appt.statusType">{{ appt.status }}</span>
              </div>
            }
            @if (upcomingAppointments().length === 0) {
              <div class="empty-state">Aucune consultation à venir</div>
            }
          </div>
        </div>

        <!-- Right: Vaccinations & traitements à suivre (PetPass) -->
        <div class="panel-card care-panel">
          <div class="panel-header">
            <div class="panel-title-wrap">
              <div class="panel-header-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" width="18" height="18">
                  <path d="m18 2 4 4"/><path d="m17 7 3-3"/>
                  <path d="M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5"/>
                  <path d="m9 11 4 4"/>
                </svg>
              </div>
              <h2>Vaccinations &amp; traitements à suivre</h2>
            </div>
          </div>

          <div class="care-summary-row">
            <span class="care-chip vaccination">{{ careCounts().vaccinations }} vaccination(s)</span>
            <span class="care-chip traitement">{{ careCounts().treatments }} traitement(s)</span>
          </div>

          <div class="care-rows">
            @for (item of careItems(); track item.id) {
              <div class="care-item" [class.overdue]="item.overdue">
                <span class="care-kind" [class.vaccination]="item.kind === 'Vaccination'">{{ item.kind }}</span>
                <div class="care-info">
                  <div class="care-label">{{ item.label }}</div>
                  <div class="care-pet">{{ item.petName }}</div>
                </div>
                <span class="care-due">{{ item.dueLabel }}</span>
              </div>
            }
            @if (careItems().length === 0) {
              <div class="empty-state">Aucune vaccination ni traitement enregistré</div>
            }
          </div>
        </div>

      </div>

      <!-- ══════════════ 4. RACCOURCIS RAPIDES ══════════════ -->
      <section class="shortcuts-panel">
        <div class="shortcuts-deco-paw top-right">
          <img src="assets/images/green-paw-3d.png" alt="" (error)="onPawErr($event)" />
        </div>
        <div class="shortcuts-deco-paw bottom-right">
          <img src="assets/images/green-paw-3d.png" alt="" (error)="onPawErr($event)" />
        </div>

        <div class="shortcuts-header">
          <span class="bolt-icon">⚡</span>
          <h2>Raccourcis rapides</h2>
        </div>

        <div class="shortcuts-grid">
          <button type="button" class="shortcut-tile tile-mint" (click)="goTo('/vet-consultations')">
            <span class="tile-icon green">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" width="22" height="22">
                <path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3"/>
                <path d="M8 15v1a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6v-4"/><circle cx="20" cy="10" r="2"/>
              </svg>
            </span>
            <span class="tile-label">Nouvelle<br>consultation</span>
            <span class="tile-arrow">›</span>
          </button>

          <button type="button" class="shortcut-tile tile-blue" (click)="goTo('/vet-schedule')">
            <span class="tile-icon blue">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" width="22" height="22">
                <rect x="3" y="4" width="18" height="18" rx="3"/>
                <line x1="16" y1="2" x2="16" y2="6"/>
                <line x1="8" y1="2" x2="8" y2="6"/>
                <line x1="3" y1="10" x2="21" y2="10"/>
              </svg>
            </span>
            <span class="tile-label">Gérer mes<br>créneaux</span>
            <span class="tile-arrow">›</span>
          </button>

          <button type="button" class="shortcut-tile tile-purple" (click)="goTo('/vet-patients')">
            <span class="tile-icon purple">
              <svg viewBox="0 0 24 24" fill="currentColor" width="22" height="22">
                <path d="M10 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/>
              </svg>
            </span>
            <span class="tile-label">Voir mes patients</span>
            <span class="tile-arrow">›</span>
          </button>

          <button type="button" class="shortcut-tile tile-teal" (click)="goTo('/vet-vaccinations')">
            <span class="tile-icon green">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" width="22" height="22">
                <path d="m18 2 4 4"/><path d="m17 7 3-3"/>
                <path d="M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5"/>
                <path d="m9 11 4 4"/><path d="m5 19-3 3"/>
              </svg>
            </span>
            <span class="tile-label">Enregistrer un<br>traitement</span>
            <span class="tile-arrow">›</span>
          </button>

          <button type="button" class="shortcut-tile tile-amber" (click)="goTo('/rescuecoordination')">
            <span class="tile-icon amber-circle">
              <svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" width="18" height="18">
                <circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>
                <line x1="12" y1="3" x2="12" y2="8"/><line x1="12" y1="16" x2="12" y2="21"/>
                <line x1="3" y1="12" x2="8" y2="12"/><line x1="16" y1="12" x2="21" y2="12"/>
              </svg>
            </span>
            <span class="tile-label">Voir les missions<br>de sauvetage</span>
            <span class="tile-arrow">›</span>
          </button>
        </div>
      </section>

    </div>
  `,
  styles: [`
    .vet-dash {
      display: flex;
      flex-direction: column;
      gap: 18px;
      font-family: 'Plus Jakarta Sans', 'Inter', 'Segoe UI', sans-serif;
      color: #0f2942;
      padding-bottom: 12px;
    }

    /* ══════════════ 1. HERO BANNER — style PetPass ══════════════ */
    .petpass-banner {
      position: relative;
      border-radius: 26px;
      min-height: 230px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 34px 44px;
      margin-bottom: 4px;
      box-shadow: 0 10px 30px rgba(16, 185, 129, 0.08);
      overflow: hidden;
    }

    .banner-bg-decor {
      position: absolute;
      inset: 0;
      border-radius: 26px;
      overflow: hidden;
      pointer-events: none;
      background: linear-gradient(108deg, #def7ec 0%, #d1f4e6 28%, #dcf8ee 55%, #c6f1de 80%, #bdeed7 100%);

      .organic-waves {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
      }
    }

    .paw-3d-wrap {
      position: absolute;
      left: 49%;
      bottom: 42px;
      z-index: 3;
      pointer-events: none;

      .paw-3d-img {
        width: 76px;
        height: auto;
        transform: rotate(-14deg);
        filter: drop-shadow(0 8px 18px rgba(16, 185, 129, 0.28));
      }
    }

    /* Texte gauche — exactement comme PetPass */
    .banner-content {
      position: relative;
      z-index: 4;
      max-width: 48%;
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }

    .banner-title {
      font-family: inherit;
      font-size: 2.65rem;
      font-weight: 900;
      color: #00a65e;
      letter-spacing: -0.035em;
      line-height: 1.02;
      margin: 0;
      display: flex;
      align-items: center;
      gap: 10px;

      .title-dark { color: #002733; }

      .wave-hand {
        display: inline-block;
        animation: waveHand 2.2s infinite;
        transform-origin: 70% 70%;
        font-size: 2.4rem;
      }
    }

    @keyframes waveHand {
      0%, 100% { transform: rotate(0deg); }
      20%, 60% { transform: rotate(14deg); }
      40%, 80% { transform: rotate(-10deg); }
    }

    .banner-subtitle {
      font-family: inherit;
      font-size: 1.25rem;
      font-weight: 800;
      color: #001d36;
      margin: 12px 0 8px 0;
      letter-spacing: -0.02em;
      line-height: 1.25;
    }

    .banner-desc {
      font-family: inherit;
      font-size: 0.95rem;
      font-weight: 500;
      color: #1e2f42;
      line-height: 1.45;
      margin: 0 0 24px 0;
    }

    .btn-banner-cta {
      font-family: inherit;
      display: inline-flex;
      align-items: center;
      gap: 10px;
      background: #02965e;
      color: #ffffff;
      padding: 12px 26px;
      border-radius: 9999px;
      border: none;
      font-size: 0.95rem;
      font-weight: 700;
      cursor: pointer;
      box-shadow: 0 6px 18px rgba(2, 150, 94, 0.3);
      transition: all 0.2s ease;
      &:hover {
        background: #008350;
        transform: translateY(-2px);
        box-shadow: 0 8px 22px rgba(2, 150, 94, 0.38);
      }
      .arrow-icon { width: 18px; height: 18px; }
    }

    /* Image droite */
    .banner-illustration-wrap {
      position: absolute;
      bottom: -10px;
      right: 12px;
      height: 100%;
      max-width: 55%;
      display: flex;
      align-items: flex-end;
      justify-content: flex-end;
      z-index: 6;
      pointer-events: none;

      .banner-pets-img {
        height: 240px;
        width: auto;
        object-fit: contain;
        object-position: bottom right;
        filter: drop-shadow(0 20px 30px rgba(10, 80, 50, 0.2));
      }
    }

    /* ══════════════ 2. KPI STATS ROW — style PetPass ══════════════ */
    .stats-row {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 16px;
      margin-bottom: 4px;
    }

    .stat-card {
      background: #ffffff;
      border-radius: 18px;
      padding: 18px 22px;
      display: flex;
      align-items: center;
      gap: 16px;
      border: 1px solid #edf2f7;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.025);
      cursor: default;
      transition: all 0.25s ease;
      position: relative;
      overflow: hidden;
    }

    .stat-icon-wrap {
      width: 56px;
      height: 56px;
      border-radius: 16px;
      background: #eaf8f1;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      padding: 6px;

      .kpi-paw-img {
        width: 34px;
        height: 34px;
        object-fit: contain;
        filter: drop-shadow(0 2px 4px rgba(16,185,129,0.2));
      }
    }

    .stat-info {
      display: flex;
      flex-direction: column;
      gap: 2px;
      flex: 1;
    }

    .stat-number {
      font-size: 1.65rem;
      font-weight: 800;
      color: #002733;
      line-height: 1.1;
    }

    .stat-label {
      font-size: 0.8rem;
      font-weight: 600;
      color: #64748b;
      display: flex;
      align-items: center;
      gap: 5px;
    }

    .amber-dot-inline {
      display: inline-block;
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #f59e0b;
      flex-shrink: 0;
    }

    .stat-arrow-btn {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      border: 1.5px solid #d1fae5;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #059669;
      flex-shrink: 0;
      transition: all 0.2s ease;
    }

    /* ══════════════ 3. SECTION CENTRALE ══════════════ */
    .middle-grid {
      display: grid;
      grid-template-columns: 1.08fr 1fr;
      gap: 18px;
      align-items: stretch;
    }

    .panel-card {
      position: relative;
      background: #ffffff;
      border-radius: 20px;
      padding: 20px 22px;
      box-shadow: 0 4px 18px rgba(15, 23, 42, 0.04);
      border: 1px solid #eef2f6;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    .panel-wave-bottom {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: 68px;
      pointer-events: none;
      svg { width: 100%; height: 100%; display: block; }
    }

    .panel-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 16px;
      position: relative;
      z-index: 2;
    }

    .panel-title-wrap {
      display: flex;
      align-items: center;
      gap: 10px;
      h2 {
        font-size: 1.06rem;
        font-weight: 800;
        color: #091e3a;
        margin: 0;
      }
    }

    .panel-header-icon {
      width: 30px;
      height: 30px;
      border-radius: 9px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #e3f8ee;
    }

    .btn-link {
      background: none;
      border: none;
      color: #059669;
      font-size: 0.85rem;
      font-weight: 700;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 4px;
      transition: color 0.15s ease;
      &:hover { color: #047857; }
    }

    .appt-rows {
      display: flex;
      flex-direction: column;
      gap: 12px;
      position: relative;
      z-index: 2;
    }

    .appt-item {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 8px 10px;
      border-radius: 14px;
      background: #ffffff;
      border: 1px solid #f1f5f9;
      box-shadow: 0 2px 8px rgba(15, 23, 42, 0.02);
    }

    .time-pill {
      padding: 6px 12px;
      border-radius: 9999px;
      font-size: 0.82rem;
      font-weight: 800;
      min-width: 62px;
      text-align: center;
      flex-shrink: 0;
      &.theme-mint { background: #dcf5ea; color: #0b3b2c; }
      &.theme-blue { background: #dceafe; color: #1e3a8a; }
      &.theme-indigo { background: #e0e2fc; color: #312e81; }
    }

    .pet-avatar {
      width: 42px;
      height: 42px;
      border-radius: 50%;
      object-fit: cover;
      border: 2px solid #ffffff;
      box-shadow: 0 2px 8px rgba(0,0,0,0.08);
      flex-shrink: 0;
    }

    .pet-meta { flex: 1; min-width: 0; }
    .pet-name-line {
      display: flex;
      align-items: center;
      gap: 5px;
      .pet-name { font-size: 0.94rem; font-weight: 800; color: #091e3a; }
      .gender-sym {
        font-size: 0.9rem;
        font-weight: 800;
        &.female { color: #ec4899; }
        &.male { color: #3b82f6; }
      }
    }
    .pet-reason { font-size: 0.77rem; color: #64748b; font-weight: 500; }

    .status-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 12px;
      border-radius: 9999px;
      font-size: 0.75rem;
      font-weight: 700;
      white-space: nowrap;
      flex-shrink: 0;
      &.confirmed { background: #dcfce7; color: #166534; }
      &.in-progress { background: #dbeafe; color: #1d4ed8; }
      &.upcoming { background: #e0f2fe; color: #0369a1; }

      .status-check {
        width: 15px; height: 15px; border-radius: 50%;
        background: #16a34a; color: #fff;
        display: inline-flex; align-items: center; justify-content: center;
        font-size: 0.65rem; font-weight: 800;
      }
      .status-dot-blue {
        width: 8px; height: 8px; border-radius: 50%; background: #2563eb;
      }
    }

    .row-menu-btn {
      background: none; border: none; color: #64748b;
      font-size: 1.15rem; cursor: pointer; padding: 2px 6px; border-radius: 6px;
      &:hover { background: #f1f5f9; }
    }

    .panel-footer-action {
      margin-top: auto;
      padding-top: 16px;
      display: flex;
      justify-content: flex-end;
      position: relative;
      z-index: 2;
    }

    .btn-manage-agenda {
      background: #0d8a5e; color: #ffffff; border: none; border-radius: 12px;
      padding: 10px 18px; font-size: 0.84rem; font-weight: 700;
      display: inline-flex; align-items: center; gap: 8px; cursor: pointer;
      box-shadow: 0 4px 12px rgba(13,138,94,0.28); transition: all 0.2s;
      &:hover { background: #0a734e; transform: translateY(-1px); }
    }

    .empty-state {
      text-align: center; color: #94a3b8; font-size: 0.88rem;
      padding: 24px; font-weight: 500;
    }

    /* Alertes */
    .alert-rows { display: flex; flex-direction: column; }

    .alert-item {
      display: flex; align-items: center; gap: 14px;
      padding: 13px 6px; border-bottom: 1px solid #f1f5f9;
      cursor: pointer; transition: background 0.15s; border-radius: 10px;
      &:last-child { border-bottom: none; }
      &:hover { background: #f8fafc; }
    }

    .alert-circle {
      width: 34px; height: 34px; border-radius: 50%;
      display: flex; align-items: center; justify-content: center; flex-shrink: 0;
      &.orange { background: #ffedd5; color: #ea580c; }
      &.pink { background: #ffe4e6; color: #e11d48; }
      &.blue { background: #dbeafe; color: #2563eb; }
      &.green { background: #10b981; color: #ffffff; }
    }

    .alert-text-col {
      flex: 1; min-width: 0;
      .alert-title { font-size: 0.87rem; font-weight: 700; color: #091e3a; line-height: 1.3; }
      .alert-subtitle { font-size: 0.76rem; color: #475569; margin-top: 2px; }
    }

    .alert-right {
      display: flex; align-items: center; gap: 8px; flex-shrink: 0;
      .alert-time { font-size: 0.75rem; color: #64748b; font-weight: 500; }
      .alert-chevron { font-size: 1.15rem; color: #94a3b8; font-weight: 600; }
    }

    /* ══════════════ 3b. VACCINATIONS & TRAITEMENTS ══════════════ */
    .care-summary-row {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 12px;
      position: relative;
      z-index: 2;
    }

    .care-chip {
      font-size: 0.75rem;
      font-weight: 700;
      padding: 5px 12px;
      border-radius: 9999px;
      &.vaccination { background: #e0f2fe; color: #0369a1; }
      &.traitement { background: #fef3c7; color: #92400e; }
    }

    .care-rows {
      display: flex;
      flex-direction: column;
      gap: 10px;
      position: relative;
      z-index: 2;
    }

    .care-item {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 9px 12px;
      border-radius: 12px;
      background: #f8fafc;
      border: 1px solid #f1f5f9;

      &.overdue {
        background: #fff1f2;
        border-color: #fecdd3;
      }
    }

    .care-kind {
      font-size: 0.68rem;
      font-weight: 800;
      padding: 4px 9px;
      border-radius: 9999px;
      flex-shrink: 0;
      background: #fef3c7;
      color: #92400e;
      &.vaccination { background: #e0f2fe; color: #0369a1; }
    }

    .care-info { flex: 1; min-width: 0; }
    .care-label { font-size: 0.86rem; font-weight: 700; color: #091e3a; }
    .care-pet { font-size: 0.74rem; color: #64748b; font-weight: 500; margin-top: 1px; }

    .care-due {
      font-size: 0.74rem;
      font-weight: 700;
      color: #475569;
      text-align: right;
      flex-shrink: 0;
    }
    .care-item.overdue .care-due { color: #be123c; }

    /* ══════════════ 4. RACCOURCIS RAPIDES ══════════════ */
    .shortcuts-panel {
      position: relative;
      background: linear-gradient(180deg, #ffffff 0%, #eaf9f2 100%);
      border-radius: 20px;
      padding: 18px 22px 22px 22px;
      box-shadow: 0 4px 18px rgba(15,23,42,0.04);
      border: 1px solid #e6f4ed;
      overflow: hidden;
    }

    .shortcuts-deco-paw {
      position: absolute; pointer-events: none; opacity: 0.85;
      img { width: 100%; height: 100%; object-fit: contain; }
      &.top-right { top: 12px; right: 18px; width: 28px; height: 28px; transform: rotate(-12deg); }
      &.bottom-right { bottom: 10px; right: 22px; width: 32px; height: 32px; transform: rotate(15deg); }
    }

    .shortcuts-header {
      display: flex; align-items: center; gap: 8px; margin-bottom: 14px;
      .bolt-icon { font-size: 1.05rem; }
      h2 { font-size: 1.04rem; font-weight: 800; color: #091e3a; margin: 0; }
    }

    .shortcuts-grid {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 14px;
      position: relative;
      z-index: 2;
    }

    .shortcut-tile {
      display: flex; align-items: center; gap: 12px; padding: 14px;
      border-radius: 14px; border: 1px solid rgba(15,23,42,0.05);
      cursor: pointer; text-align: left; transition: all 0.2s ease;
      box-shadow: 0 2px 10px rgba(15,23,42,0.03);
      &:hover { transform: translateY(-2px); box-shadow: 0 6px 16px rgba(15,23,42,0.08); }
      &.tile-mint { background: #effaf4; }
      &.tile-blue { background: #eff6ff; }
      &.tile-purple { background: #f5f3ff; }
      &.tile-teal { background: #ecfbf5; }
      &.tile-amber { background: #fff4e8; }
    }

    .tile-icon {
      width: 38px; height: 38px; border-radius: 11px;
      display: flex; align-items: center; justify-content: center; flex-shrink: 0;
      &.green { color: #059669; background: rgba(16,185,129,0.12); }
      &.blue { color: #2563eb; background: rgba(37,99,235,0.12); }
      &.purple { color: #7c3aed; background: rgba(124,58,237,0.12); }
      &.amber-circle { background: #f59e0b; border-radius: 50%; }
    }

    .tile-label { flex: 1; font-size: 0.8rem; font-weight: 700; color: #091e3a; line-height: 1.28; }
    .tile-arrow { font-size: 1.15rem; color: #64748b; font-weight: 600; }

    /* ══════════════ RESPONSIVE ══════════════ */
    @media (max-width: 1200px) {
      .stats-row { grid-template-columns: repeat(2, 1fr); }
      .shortcuts-grid { grid-template-columns: repeat(3, 1fr); }
    }
    @media (max-width: 960px) {
      .middle-grid { grid-template-columns: 1fr; }
      .petpass-banner { flex-direction: column; align-items: flex-start; padding: 28px 24px; }
      .banner-content { max-width: 100%; }
      .banner-illustration-wrap { position: relative; right: 0; bottom: 0; max-width: 100%; }
      .shortcuts-grid { grid-template-columns: repeat(2, 1fr); }
    }
  `]
})
export class DashboardComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);
  private readonly rescueService = inject(RescueService);

  /* ── Nom du vétérinaire depuis la session réelle ── */
  readonly vetFirstName = computed(() => {
    const user = this.authService.currentUser();
    if (user?.prenom) return user.prenom;
    if (user?.nom) return user.nom.split(' ')[0];
    return '';
  });

  /* ── KPIs depuis PostgreSQL ── */
  readonly stats = signal({
    todayAppointments: 0,
    authorizedRecords: 0,
    pendingRequests: 0,
    rescueMissions: 0,
  });

  /* ── Rendez-vous du jour (données réelles PostgreSQL uniquement) ── */
  readonly todayAppointments = signal<VetAppointment[]>([]);

  /* ── Alertes récentes (données réelles PostgreSQL uniquement) ── */
  readonly recentAlerts = signal<VetAlert[]>([]);

  /* ── Prochaines consultations (au-delà d'aujourd'hui) ── */
  readonly upcomingAppointments = signal<VetAppointment[]>([]);

  /* ── Vaccinations & traitements à suivre (PetPass) ── */
  readonly careItems = signal<CareItem[]>([]);
  readonly careCounts = signal({ vaccinations: 0, treatments: 0 });

  private formatConsultationType(type: string): string {
    const labels: Record<string, string> = {
      GENERAL: 'Contrôle général',
      SURGERY: 'Chirurgie',
      DERMATOLOGY: 'Dermatologie',
      CARDIOLOGY: 'Cardiologie',
      ORTHOPEDICS: 'Orthopédie',
      OPHTHALMOLOGY: 'Ophtalmologie',
      DENTISTRY: 'Dentisterie',
      EMERGENCY: 'Urgence',
      VACCINATION: 'Vaccination'
    };
    return labels[type.toUpperCase()] || type;
  }

  ngOnInit(): void {
    const userId = this.authService.currentUser()?.id;
    const token = this.authService.token();
    const headers = token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
    const nowLocal = new Date();
    const today = `${nowLocal.getFullYear()}-${String(nowLocal.getMonth() + 1).padStart(2, '0')}-${String(nowLocal.getDate()).padStart(2, '0')}`;

    forkJoin({
      vets: this.http.get<any[]>('/api/v1/vets', { headers }).pipe(catchError(() => of([]))),
      rescueKpis: this.rescueService.getKpis().pipe(
        catchError(() => of({ activeMissions: 0, respondersAvailable: 0, rescuedToday: 0, avgResponseTime: '--' }))
      ),
      missions: this.rescueService.getMissions().pipe(catchError(() => of([]))),
      events: this.rescueService.getEvents().pipe(catchError(() => of([]))),
      reports: this.http.get<any[]>('/api/v1/reports', { headers }).pipe(catchError(() => of([]))),
      animals: this.http.get<any[]>('/api/v1/animals', { headers }).pipe(catchError(() => of([]))),
    }).subscribe(({ vets, rescueKpis, missions, events, reports, animals }) => {
      const userEmail = (this.authService.userEmail() || '').toLowerCase();
      const currUser = this.authService.currentUser();
      const userFullName = `${currUser?.prenom || ''} ${currUser?.nom || ''}`.trim().toLowerCase();
      const matchedVet = userEmail
        ? (vets as any[]).find(v => (v.email || '').toLowerCase() === userEmail)
        : undefined;
      const fallbackVet = !matchedVet && userFullName
        ? (vets as any[]).find(v => `${v.firstName || ''} ${v.lastName || ''}`.trim().toLowerCase() === userFullName)
        : undefined;
      const resolvedVet = matchedVet || fallbackVet;

      const animalMap = new Map<number, any>((animals as any[]).map(a => [a.id, a]));
      const themes: Array<'mint' | 'blue' | 'indigo'> = ['mint', 'blue', 'indigo'];

      const mapToVetAppointment = (a: any, i: number): VetAppointment => {
        const pet = a.petId ? animalMap.get(a.petId) : null;
        const rawTime = a.slotStartTime || a.appointmentTime || '';
        const datePart = rawTime.includes('T')
          ? `${rawTime.slice(8, 10)}/${rawTime.slice(5, 7)} • `
          : '';
        const timePart = rawTime.includes('T')
          ? rawTime.split('T')[1].slice(0, 5)
          : (rawTime ? rawTime.slice(0, 5) : '--:--');
        const formattedTime = `${datePart}${timePart}`;
        const statusRaw = (a.status || '').toUpperCase();
        return {
          id: a.id,
          time: formattedTime,
          timeTheme: themes[i % 3],
          petName: pet?.name || a.patientName || a.animalName || 'Animal sans nom',
          gender: (pet?.gender === 'F' || pet?.gender === 'Femelle') ? '♀' : '♂',
          reason: a.consultationType
            ? this.formatConsultationType(a.consultationType)
            : a.notes || a.reason || 'Consultation',
          status: statusRaw === 'CONFIRMED' || statusRaw === 'CHECKED_IN'
            ? 'Confirmé'
            : statusRaw === 'IN_PROGRESS'
              ? 'En cours'
              : statusRaw === 'COMPLETED'
                ? 'Terminé'
                : statusRaw === 'CANCELLED' || statusRaw === 'LATE_CANCELLED'
                  ? 'Annulé'
                  : statusRaw === 'REJECTED'
                    ? 'Refusé'
                    : 'En attente',
          statusType: statusRaw === 'CONFIRMED' || statusRaw === 'CHECKED_IN'
            ? 'confirmed'
            : statusRaw === 'IN_PROGRESS' || statusRaw === 'COMPLETED'
              ? 'in-progress'
              : 'upcoming',
          avatar: this.fixPhotoUrl(pet?.photoUrl) || 'assets/images/buddy-avatar.png',
        };
      };

      const applyAppointments = (appts: any[], authorizedCount: number) => {
        const todayAppts = appts.filter((a: any) => {
          const d = a.slotStartTime || a.appointmentDate || a.date || '';
          const s = (a.status || '').toUpperCase();
          return d.startsWith(today) && !['CANCELLED', 'LATE_CANCELLED', 'REJECTED'].includes(s);
        });

        // Tous les rendez-vous de ce vétérinaire depuis PostgreSQL (du jour et à venir en priorité, puis passés)
        const sortedAll = [...appts].sort((a: any, b: any) => {
          const da = String(a.slotStartTime || a.appointmentDate || '');
          const db = String(b.slotStartTime || b.appointmentDate || '');
          const aUpcoming = da >= today ? 0 : 1;
          const bUpcoming = db >= today ? 0 : 1;
          if (aUpcoming !== bUpcoming) return aUpcoming - bUpcoming;
          return aUpcoming === 0 ? da.localeCompare(db) : db.localeCompare(da);
        });

        this.todayAppointments.set(sortedAll.map(mapToVetAppointment));

        this.stats.set({
          todayAppointments: appts.length,
          authorizedRecords: authorizedCount,
          pendingRequests: appts.filter((a: any) => {
            const s = (a.status || '').toUpperCase();
            return s === 'PENDING' || s === 'EN_ATTENTE';
          }).length,
          rescueMissions: rescueKpis.activeMissions ?? (missions as any[]).length,
        });
      };

      const effectiveVetId = resolvedVet?.id || null;
      if (effectiveVetId || userId) {
        const authChecks$ = (animals as any[]).length > 0
          ? forkJoin((animals as any[]).map(a =>
              this.http.get<any[]>(`/api/v1/animals/${a.id}/authorizations`, { headers }).pipe(catchError(() => of([])))
            ))
          : of([]);

        forkJoin({
          vetAppts: effectiveVetId
            ? this.http.get<any[]>(`/api/v1/appointments/vet/${effectiveVetId}`, { headers }).pipe(catchError(() => of([])))
            : of([]),
          authsPerAnimal: authChecks$,
        }).subscribe(({ vetAppts, authsPerAnimal }) => {
          const todayIso = today;
          const isAuthorized = (a: any) => {
            const idMatch = (effectiveVetId != null && a.veterinarianId === effectiveVetId) || (userId != null && a.veterinarianId === userId);
            const emailMatch = !!userEmail && !!a.veterinarianEmail && a.veterinarianEmail.toLowerCase() === userEmail;
            const exp = (a.expiryDate || a.expiresAt || '').split('T')[0];
            const notExpired = a.expired !== true && (!exp || exp >= todayIso);
            return (idMatch || emailMatch) && notExpired && ['APPROVED', 'ACTIVE', 'ACTIF'].includes((a.status || '').toUpperCase());
          };

          const authorizedAnimalIds: number[] = [];
          (authsPerAnimal as any[][]).forEach((auths, idx) => {
            const animal = (animals as any[])[idx];
            if (animal && (auths || []).some(isAuthorized)) authorizedAnimalIds.push(animal.id);
          });

          applyAppointments(vetAppts || [], authorizedAnimalIds.length);

          /* Prochaines consultations (au-delà d'aujourd'hui) */
          const upcoming = (vetAppts || [])
            .filter((a: any) => {
              const d = ((a.slotStartTime || '').split('T')[0]) || '';
              const s = (a.status || '').toUpperCase();
              return d > todayIso && !['CANCELLED', 'LATE_CANCELLED', 'COMPLETED', 'REJECTED'].includes(s);
            })
            .sort((a: any, b: any) => (a.slotStartTime || '').localeCompare(b.slotStartTime || ''))
            .slice(0, 5);
          this.upcomingAppointments.set(upcoming.map(mapToVetAppointment));

          /* Vaccinations & traitements des patients autorisés (PetPass) */
          this.loadCareItems(authorizedAnimalIds, animalMap, headers);
        });
      } else {
        applyAppointments([], 0);
        this.loadCareItems([], animalMap, headers);
      }

      /* ── Alertes récentes depuis PostgreSQL uniquement ── */
      const alerts: VetAlert[] = [];

      (reports as any[]).slice(0, 3).forEach((r: any, idx: number) => {
        alerts.push({
          id: 1000 + (r.id ?? idx),
          title: `Signalement : ${r.species || 'Animal'} (${r.category || 'Urgence'})`,
          subtitle: r.status ? `Statut : ${r.status}` : undefined,
          timeAgo: this.formatRelativeTime(r.createdAt),
          type: 'blue',
        });
      });

      (events as any[]).slice(0, 3).forEach((e: any, idx: number) => {
        alerts.push({
          id: 2000 + (e.id ?? idx),
          title: e.message || e.title || e.eventType || 'Événement mission',
          timeAgo: e.timeAgo || this.formatRelativeTime(e.createdAt),
          type: e.type === 'MISSION_COMPLETED' || e.status === 'COMPLETED' ? 'green' : 'orange',
        });
      });

      this.recentAlerts.set(alerts.slice(0, 4));
    });
  }

  /**
   * Charge les vaccinations et traitements à suivre des patients autorisés (PetPass).
   */
  private loadCareItems(animalIds: number[], animalMap: Map<number, any>, headers: HttpHeaders): void {
    const targets = animalIds;
    if (targets.length === 0) {
      this.careItems.set([]);
      this.careCounts.set({ vaccinations: 0, treatments: 0 });
      return;
    }

    const vaccReqs = targets.map(id =>
      this.http.get<any[]>(`/api/v1/animals/${id}/vaccinations`, { headers }).pipe(catchError(() => of([])))
    );
    const medReqs = targets.map(id =>
      this.http.get<any[]>(`/api/v1/animals/${id}/medications`, { headers }).pipe(catchError(() => of([])))
    );

    forkJoin({ vaccinations: forkJoin(vaccReqs), medications: forkJoin(medReqs) })
      .subscribe(({ vaccinations, medications }) => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const dueLabel = (d?: string): { label: string; overdue: boolean } => {
          if (!d) return { label: 'À jour', overdue: false };
          const dt = new Date(d);
          if (Number.isNaN(dt.getTime())) return { label: 'À jour', overdue: false };
          const days = Math.round((dt.getTime() - today.getTime()) / 86400000);
          if (days < 0) return { label: `En retard — ${d}`, overdue: true };
          if (days === 0) return { label: `Aujourd'hui — ${d}`, overdue: false };
          return { label: `Dans ${days} j — ${d}`, overdue: false };
        };

        const items: CareItem[] = [];

        (vaccinations as any[][]).forEach((list, idx) => {
          const animal = animalMap.get(targets[idx]);
          const name = animal?.name || 'Animal sans nom';
          const rows = list || [];
          if (rows.length > 0) {
            rows.forEach(v => {
              const due = dueLabel(v.nextDueDate);
              items.push({
                id: `v-${v.id}`,
                petName: name,
                kind: 'Vaccination',
                label: v.vaccineName || 'Vaccin',
                dueLabel: due.label,
                overdue: due.overdue,
              });
            });
          } else if (animal?.declaredVaccines && String(animal.declaredVaccines).trim()) {
            String(animal.declaredVaccines).split(/[,;]+/).map(s => s.trim()).filter(Boolean).forEach((vName, vIdx) => {
              items.push({
                id: `vd-${targets[idx]}-${vIdx}`,
                petName: name,
                kind: 'Vaccination',
                label: vName,
                dueLabel: animal.vaccinationStatus === 'UP_TO_DATE' ? 'À jour' : 'Déclaré',
                overdue: false,
              });
            });
          }
        });

        (medications as any[][]).forEach((list, idx) => {
          const animal = animalMap.get(targets[idx]);
          const name = animal?.name || 'Animal sans nom';
          const rows = list || [];
          if (rows.length > 0) {
            rows.forEach(m => {
              const due = m.nextDoseDate
                ? dueLabel(m.nextDoseDate)
                : { label: m.status || 'En cours', overdue: false };
              items.push({
                id: `m-${m.id}`,
                petName: name,
                kind: 'Traitement',
                label: m.medicationName || 'Traitement',
                dueLabel: due.label,
                overdue: due.overdue,
              });
            });
          } else if (animal?.currentMedications && String(animal.currentMedications).trim() && String(animal.currentMedications).trim().toLowerCase() !== 'aucun') {
            String(animal.currentMedications).split(/[,;]+/).map(s => s.trim()).filter(Boolean).forEach((mName, mIdx) => {
              items.push({
                id: `md-${targets[idx]}-${mIdx}`,
                petName: name,
                kind: 'Traitement',
                label: mName,
                dueLabel: 'En cours',
                overdue: false,
              });
            });
          }
        });

        items.sort((a, b) => Number(b.overdue) - Number(a.overdue));

        this.careItems.set(items.slice(0, 12));
        this.careCounts.set({
          vaccinations: items.filter(i => i.kind === 'Vaccination').length,
          treatments: items.filter(i => i.kind === 'Traitement').length,
        });
      });
  }

  private fixPhotoUrl(raw: any): string {
    const clean = String(raw || '').split('#')[0].trim();
    if (!clean) return '';
    if (/^data:(application\/octet-stream|);base64,/i.test(clean)) {
      const b64 = (clean.split(',')[1] || '').replace(/\s/g, '');
      const mime = b64.startsWith('iVBOR') ? 'image/png' : b64.startsWith('R0lGOD') ? 'image/gif' : b64.startsWith('UklGR') ? 'image/webp' : 'image/jpeg';
      return `data:${mime};base64,${b64}`;
    }
    if (/^[A-Za-z0-9+/=\r\n]+$/.test(clean) && clean.length > 128) {
      const b64 = clean.replace(/\s/g, '');
      const mime = b64.startsWith('iVBOR') ? 'image/png' : b64.startsWith('R0lGOD') ? 'image/gif' : b64.startsWith('UklGR') ? 'image/webp' : 'image/jpeg';
      return `data:${mime};base64,${b64}`;
    }
    return clean;
  }

  private formatRelativeTime(iso?: string): string {
    if (!iso) return 'Récent';
    const diffMs = Date.now() - new Date(iso).getTime();
    if (Number.isNaN(diffMs) || diffMs < 0) return 'Récent';
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return "À l'instant";
    if (mins < 60) return `Il y a ${mins} min`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `Il y a ${hours} h`;
    const days = Math.floor(hours / 24);
    return `Il y a ${days} j`;
  }

  goTo(path: string): void {
    this.router.navigateByUrl(path);
  }

  onAlertClick(alert: VetAlert): void {
    if (alert.type === 'blue' || alert.type === 'green' || alert.type === 'orange') {
      this.router.navigate(['/rescuecoordination']);
    } else {
      // /pets est réservé au rôle UTILISATEUR ; le vétérinaire est renvoyé vers sa liste de patients.
      this.router.navigate(['/vet-patients']);
    }
  }

  onHeroImgErr(event: Event): void {
    (event.target as HTMLImageElement).src = 'assets/images/dogcat.png';
  }

  onAvatarErr(event: Event): void {
    (event.target as HTMLImageElement).src = 'assets/images/buddy-avatar.png';
  }

  onPawErr(event: Event): void {
    (event.target as HTMLImageElement).style.display = 'none';
  }
}
