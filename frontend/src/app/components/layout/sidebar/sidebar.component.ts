import { Component, input, output, inject, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../../services/auth.service';

export type NavTab =
  | 'dashboard'
  | 'petpass'
  | 'perfil'
  | 'vetbooking'
  | 'helpanimal'
  | 'adoptanimal'
  | 'vetpharma'
  | 'rescuecoordination'
  | 'notifications'
  | 'settings'
  | 'admin-roles'
  | 'mes-patients'
  | 'demandes-acces'
  | 'consultations'
  | 'vaccinations'
  | 'missions-sauvetage'
  | 'pharmacie-stocks'
  | 'pharmacie-reservations'
  | 'signalements'
  | 'mes-missions'
  | 'annonces-adoption'
  | 'candidatures';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule],
  template: `
    <aside class="app-sidebar">
      <div class="sidebar-top-section">
        <!-- Brand -->
        <div class="sidebar-brand-top" (click)="onBrandClick()">
          <div class="brand-logo-wrap">
            <img
              src="/medivet-logo-icon.png"
              alt="Medivet Connect"
              class="medivet-logo-img"
            />
          </div>
          <div class="brand-title-wrap">
            <span class="brand-title">Medivet</span>
            <span class="brand-subtitle">Connect</span>
          </div>
        </div>

        <!-- Navigation Links -->
        <nav class="nav-menu">

          <!-- ══════ ADMIN menu ══════ -->
          @if (adminMode() || isAdmin()) {
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'dashboard'"
              (click)="selectTab('dashboard')" title="Tableau de bord">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
                <polyline points="9 22 9 12 15 12 15 22"></polyline>
              </svg>
              <span class="nav-label">Tableau de bord</span>
            </button>

            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'admin-roles'"
              (click)="selectTab('admin-roles')" title="Utilisateurs et rôles">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                <circle cx="10" cy="7" r="4"></circle>
                <path d="M20 8v6"></path>
                <path d="M23 11h-6"></path>
              </svg>
              <span class="nav-label">Utilisateurs et rôles</span>
            </button>

            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'perfil'"
              (click)="selectTab('perfil')" title="Profil">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                <circle cx="12" cy="7" r="4"></circle>
              </svg>
              <span class="nav-label">Profil</span>
            </button>

            <button type="button" class="nav-item btn-logout-nav"
              (click)="logout()" title="Déconnexion">
              <svg class="nav-icon logout-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                <polyline points="16 17 21 12 16 7"></polyline>
                <line x1="21" y1="12" x2="9" y2="12"></line>
              </svg>
              <span class="nav-label">Déconnexion</span>
            </button>

          <!-- ══════ VETERINAIRE menu ══════ -->
          } @else if (isVet()) {

            <!-- Tableau de bord -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'dashboard'"
              (click)="selectTab('dashboard')" title="Tableau de bord">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
                <polyline points="9 22 9 12 15 12 15 22"></polyline>
              </svg>
              <span class="nav-label">Tableau de bord</span>
            </button>

            <!-- Mon agenda -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'vetbooking'"
              (click)="selectTab('vetbooking')" title="Mon agenda">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                <line x1="16" y1="2" x2="16" y2="6"></line>
                <line x1="8" y1="2" x2="8" y2="6"></line>
                <line x1="3" y1="10" x2="21" y2="10"></line>
              </svg>
              <span class="nav-label">Mon agenda</span>
            </button>

            <!-- Mes patients -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'mes-patients'"
              (click)="selectTab('mes-patients')" title="Mes patients">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 11c-1.8 0-3.3 1.5-3.3 3.8 0 2.3 1.5 4.2 3.3 4.2s3.3-1.9 3.3-4.2c0-2.3-1.5-3.8-3.3-3.8zM7 9.5C5.9 9.5 5 10.4 5 11.5S5.9 13.5 7 13.5s2-.9 2-2S8.1 9.5 7 9.5zm10 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zM4.5 14C3.7 14 3 14.7 3 15.5S3.7 17 4.5 17 6 16.3 6 15.5 5.3 14 4.5 14zm15 0c-.8 0-1.5.7-1.5 1.5s.7 1.5 1.5 1.5 1.5-.7 1.5-1.5-.7-1.5-1.5-1.5z"/>
              </svg>
              <span class="nav-label">Mes patients</span>
            </button>

            <!-- Demandes d'accès -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'demandes-acces'"
              (click)="selectTab('demandes-acces')" title="Demandes d'accès">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
                <path d="m9 12 2 2 4-4"></path>
              </svg>
              <span class="nav-label">Demandes d'accès</span>
            </button>

            <!-- Consultations -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'consultations'"
              (click)="selectTab('consultations')" title="Consultations">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M22 12h-4l-3 9L9 3l-3 9H2"></path>
              </svg>
              <span class="nav-label">Consultations</span>
            </button>

            <!-- Vaccinations & traitements -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'vaccinations'"
              (click)="selectTab('vaccinations')" title="Vaccinations & traitements">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="m19 9-2-2-9.5 9.5-1.5 4 4-1.5z"></path>
                <line x1="15" y1="5" x2="19" y2="9"></line>
                <line x1="5" y1="20" x2="8.5" y2="16.5"></line>
              </svg>
              <span class="nav-label">Vaccinations &amp; traitements</span>
            </button>

            <!-- Missions de sauvetage -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'missions-sauvetage'"
              (click)="selectTab('missions-sauvetage')" title="Missions de sauvetage">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10"></circle>
                <circle cx="12" cy="12" r="4"></circle>
                <line x1="4.93" y1="4.93" x2="9.17" y2="9.17"></line>
                <line x1="14.83" y1="14.83" x2="19.07" y2="19.07"></line>
                <line x1="14.83" y1="9.17" x2="19.07" y2="4.93"></line>
                <line x1="14.83" y1="9.17" x2="18.36" y2="5.64"></line>
                <line x1="4.93" y1="19.07" x2="9.17" y2="14.83"></line>
              </svg>
              <span class="nav-label">Missions de sauvetage</span>
            </button>

            <!-- Notifications -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'notifications'"
              (click)="selectTab('notifications')" title="Notifications">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
              </svg>
              <span class="nav-label">Notifications</span>
              <span class="notif-badge">3</span>
            </button>

            <!-- Mon profil -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'perfil'"
              (click)="selectTab('perfil')" title="Mon profil">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                <circle cx="12" cy="7" r="4"></circle>
              </svg>
              <span class="nav-label">Mon profil</span>
            </button>

            <!-- Support box -->
            <div class="support-box">
              <div class="support-row">
                <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="22" height="22">
                  <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12 19.79 19.79 0 0 1 1.61 3.42C1.6 2.35 2.37 1.46 3.42 1.42H6.42a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.37 9.11a16 16 0 0 0 5.52 5.52l1.26-1.26a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7a2 2 0 0 1 1.72 2.03z"/>
                </svg>
                <div class="support-paw">
                  <svg viewBox="0 0 24 24" fill="#059669" width="18" height="18">
                    <path d="M12 11c-1.8 0-3.3 1.5-3.3 3.8 0 2.3 1.5 4.2 3.3 4.2s3.3-1.9 3.3-4.2c0-2.3-1.5-3.8-3.3-3.8zM7 9.5C5.9 9.5 5 10.4 5 11.5S5.9 13.5 7 13.5s2-.9 2-2S8.1 9.5 7 9.5zm10 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zM4.5 14C3.7 14 3 14.7 3 15.5S3.7 17 4.5 17 6 16.3 6 15.5 5.3 14 4.5 14zm15 0c-.8 0-1.5.7-1.5 1.5s.7 1.5 1.5 1.5 1.5-.7 1.5-1.5-.7-1.5-1.5-1.5z"/>
                  </svg>
                </div>
              </div>
              <div class="support-text">Besoin d'aide ?</div>
              <a class="support-link" href="mailto:support@medivet.tn">Contactez-nous →</a>
            </div>

          <!-- ══════ PHARMACIE menu ══════ -->
          } @else if (isPharmacien()) {

            <!-- Dashboard -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'dashboard'"
              (click)="selectTab('dashboard')" title="Dashboard">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
                <polyline points="9 22 9 12 15 12 15 22"></polyline>
              </svg>
              <span class="nav-label">Dashboard</span>
            </button>

            <!-- Gestion des Stocks -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'pharmacie-stocks'"
              (click)="selectTab('pharmacie-stocks')" title="Gestion des Stocks">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M20 7H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z"></path>
                <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"></path>
              </svg>
              <span class="nav-label">Gestion des Stocks</span>
            </button>

            <!-- Réservations médicaments -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'pharmacie-reservations'"
              (click)="selectTab('pharmacie-reservations')" title="Réservations médicaments">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                <polyline points="14 2 14 8 20 8"></polyline>
                <line x1="16" y1="13" x2="8" y2="13"></line>
                <line x1="16" y1="17" x2="8" y2="17"></line>
              </svg>
              <span class="nav-label">Réservations</span>
            </button>

            <!-- Notifications -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'notifications'"
              (click)="selectTab('notifications')" title="Notifications">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
              </svg>
              <span class="nav-label">Notifications</span>
              <span class="notif-badge">3</span>
            </button>

            <!-- Mon profil -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'perfil'"
              (click)="selectTab('perfil')" title="Mon profil">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                <circle cx="12" cy="7" r="4"></circle>
              </svg>
              <span class="nav-label">Mon profil</span>
            </button>

            <!-- Déconnexion -->
            <button type="button" class="nav-item btn-logout-nav"
              (click)="logout()" title="Déconnexion">
              <svg class="nav-icon logout-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                <polyline points="16 17 21 12 16 7"></polyline>
                <line x1="21" y1="12" x2="9" y2="12"></line>
              </svg>
              <span class="nav-label">Déconnexion</span>
            </button>

          <!-- ══════ BENEVOLE / INTERVENANT menu ══════ -->
          } @else if (isBenevole()) {

            <!-- Dashboard -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'dashboard'"
              (click)="selectTab('dashboard')" title="Dashboard">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
                <polyline points="9 22 9 12 15 12 15 22"></polyline>
              </svg>
              <span class="nav-label">Dashboard</span>
            </button>

            <!-- Signalements -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'signalements' || activeTab() === 'helpanimal'"
              (click)="selectTab('signalements')" title="Signalements">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                <circle cx="12" cy="10" r="3"></circle>
              </svg>
              <span class="nav-label">Signalements</span>
            </button>

            <!-- Coordination sauvetage -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'rescuecoordination'"
              (click)="selectTab('rescuecoordination')" title="Coordination sauvetage">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10"></circle>
                <circle cx="12" cy="12" r="4"></circle>
                <line x1="4.93" y1="4.93" x2="9.17" y2="9.17"></line>
                <line x1="14.83" y1="14.83" x2="19.07" y2="19.07"></line>
              </svg>
              <span class="nav-label">Coordination</span>
            </button>

            <!-- Mes missions -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'mes-missions' || activeTab() === 'missions-sauvetage'"
              (click)="selectTab('mes-missions')" title="Mes missions">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
                <path d="m9 12 2 2 4-4"></path>
              </svg>
              <span class="nav-label">Mes missions</span>
            </button>

            <!-- Notifications -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'notifications'"
              (click)="selectTab('notifications')" title="Notifications">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
              </svg>
              <span class="nav-label">Notifications</span>
              <span class="notif-badge">3</span>
            </button>

            <!-- Mon profil -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'perfil'"
              (click)="selectTab('perfil')" title="Mon profil">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                <circle cx="12" cy="7" r="4"></circle>
              </svg>
              <span class="nav-label">Mon profil</span>
            </button>

            <!-- Déconnexion -->
            <button type="button" class="nav-item btn-logout-nav"
              (click)="logout()" title="Déconnexion">
              <svg class="nav-icon logout-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                <polyline points="16 17 21 12 16 7"></polyline>
                <line x1="21" y1="12" x2="9" y2="12"></line>
              </svg>
              <span class="nav-label">Déconnexion</span>
            </button>

          <!-- ══════ REFUGE / ASSOCIATION menu ══════ -->
          } @else if (isRefuge()) {

            <!-- Dashboard -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'dashboard'"
              (click)="selectTab('dashboard')" title="Dashboard">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
                <polyline points="9 22 9 12 15 12 15 22"></polyline>
              </svg>
              <span class="nav-label">Dashboard</span>
            </button>

            <!-- Annonces d'adoption -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'annonces-adoption' || activeTab() === 'adoptanimal'"
              (click)="selectTab('annonces-adoption')" title="Annonces d'adoption">
              <svg class="nav-icon paw-icon" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 11c-1.8 0-3.3 1.5-3.3 3.8 0 2.3 1.5 4.2 3.3 4.2s3.3-1.9 3.3-4.2c0-2.3-1.5-3.8-3.3-3.8zM7 9.5C5.9 9.5 5 10.4 5 11.5S5.9 13.5 7 13.5s2-.9 2-2S8.1 9.5 7 9.5zm10 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zM4.5 14C3.7 14 3 14.7 3 15.5S3.7 17 4.5 17 6 16.3 6 15.5 5.3 14 4.5 14zm15 0c-.8 0-1.5.7-1.5 1.5s.7 1.5 1.5 1.5 1.5-.7 1.5-1.5-.7-1.5-1.5-1.5z"/>
              </svg>
              <span class="nav-label">Annonces adoption</span>
            </button>

            <!-- Candidatures -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'candidatures'"
              (click)="selectTab('candidatures')" title="Candidatures">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                <circle cx="10" cy="7" r="4"></circle>
                <path d="M20 8v6"></path>
                <path d="M23 11h-6"></path>
              </svg>
              <span class="nav-label">Candidatures</span>
            </button>

            <!-- Notifications -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'notifications'"
              (click)="selectTab('notifications')" title="Notifications">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
              </svg>
              <span class="nav-label">Notifications</span>
              <span class="notif-badge">3</span>
            </button>

            <!-- Mon profil -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'perfil'"
              (click)="selectTab('perfil')" title="Mon profil">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                <circle cx="12" cy="7" r="4"></circle>
              </svg>
              <span class="nav-label">Mon profil</span>
            </button>

            <!-- Déconnexion -->
            <button type="button" class="nav-item btn-logout-nav"
              (click)="logout()" title="Déconnexion">
              <svg class="nav-icon logout-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                <polyline points="16 17 21 12 16 7"></polyline>
                <line x1="21" y1="12" x2="9" y2="12"></line>
              </svg>
              <span class="nav-label">Déconnexion</span>
            </button>

          <!-- ══════ UTILISATEUR (Propriétaire) menu ══════ -->
          } @else {

            <!-- Dashboard -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'dashboard'"
              (click)="selectTab('dashboard')" title="Dashboard">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect>
                <rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect>
              </svg>
              <span class="nav-label">Dashboard</span>
            </button>

            <!-- Mes Animaux (PetPass) -->
            <button type="button" class="nav-item highlight-petpass"
              [class.active]="activeTab() === 'petpass'"
              (click)="selectTab('petpass')" title="Mes Animaux">
              <svg class="nav-icon paw-icon" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 11c-1.8 0-3.3 1.5-3.3 3.8 0 2.3 1.5 4.2 3.3 4.2s3.3-1.9 3.3-4.2c0-2.3-1.5-3.8-3.3-3.8zM7 9.5C5.9 9.5 5 10.4 5 11.5S5.9 13.5 7 13.5s2-.9 2-2S8.1 9.5 7 9.5zm10 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zM4.5 14C3.7 14 3 14.7 3 15.5S3.7 17 4.5 17 6 16.3 6 15.5 5.3 14 4.5 14zm15 0c-.8 0-1.5.7-1.5 1.5s.7 1.5 1.5 1.5 1.5-.7 1.5-1.5-.7-1.5-1.5-1.5z"/>
              </svg>
              <span class="nav-label">Mes Animaux</span>
            </button>

            <!-- Mes Rendez-vous (VetBooking) -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'vetbooking'"
              (click)="selectTab('vetbooking')" title="Mes Rendez-vous">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                <line x1="16" y1="2" x2="16" y2="6"></line>
                <line x1="8" y1="2" x2="8" y2="6"></line>
                <line x1="3" y1="10" x2="21" y2="10"></line>
                <circle cx="8" cy="14" r="0.9" fill="currentColor"></circle>
                <circle cx="12" cy="14" r="0.9" fill="currentColor"></circle>
                <circle cx="16" cy="14" r="0.9" fill="currentColor"></circle>
              </svg>
              <span class="nav-label">Mes Rendez-vous</span>
            </button>

            <!-- Mes Consultations -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'consultations'"
              (click)="selectTab('consultations')" title="Mes Consultations">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M22 12h-4l-3 9L9 3l-3 9H2"></path>
              </svg>
              <span class="nav-label">Mes Consultations</span>
            </button>

            <!-- VetPharma -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'vetpharma'"
              (click)="selectTab('vetpharma')" title="VetPharma">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="8.5" y1="15.5" x2="15.5" y2="8.5"></line>
                <path d="M10.5 4.5l-6 6a5 5 0 0 0 7.07 7.07l6-6a5 5 0 0 0-7.07-7.07z"></path>
              </svg>
              <span class="nav-label">VetPharma</span>
            </button>

            <!-- Notifications -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'notifications'"
              (click)="selectTab('notifications')" title="Notifications">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
              </svg>
              <span class="nav-label">Notifications</span>
              <span class="notif-badge">3</span>
            </button>

            <!-- Paramètres -->
            <button type="button" class="nav-item"
              [class.active]="activeTab() === 'settings'"
              (click)="selectTab('settings')" title="Paramètres">
              <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="3"></circle>
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
              </svg>
              <span class="nav-label">Paramètres</span>
            </button>

            <!-- Déconnexion -->
            <button type="button" class="nav-item btn-logout-nav"
              (click)="logout()" title="Déconnexion">
              <svg class="nav-icon logout-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                <polyline points="16 17 21 12 16 7"></polyline>
                <line x1="21" y1="12" x2="9" y2="12"></line>
              </svg>
              <span class="nav-label">Déconnexion</span>
            </button>
          }

        </nav>
      </div>

      <!-- Bottom promo image -->
      <div class="sidebar-promo-wrap">
        <img
          [src]="promoImage()"
          alt="Healthy Pets, Happy Lives"
          class="sidebar-promo-img"
        />
      </div>
    </aside>
  `,
  styles: [`
    :host {
      display: block;
      flex: 0 0 260px;
      width: 260px;
      min-height: 100vh;
      align-self: stretch;
    }

    .app-sidebar {
      width: 260px;
      min-height: 100vh;
      background: #ffffff;
      border-right: 1px solid #edf2f7;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 16px 14px 18px 14px;
      flex-shrink: 0;
      box-sizing: border-box;
      user-select: none;
      position: relative;
      height: 100%;
      overflow: visible;
      z-index: 40;
    }

    .sidebar-top-section {
      display: flex;
      flex-direction: column;
    }

    .sidebar-brand-top {
      padding: 6px 10px 14px 10px;
      display: flex;
      align-items: center;
      gap: 12px;
      cursor: pointer;
      transition: opacity 0.2s ease;
      &:hover { opacity: 0.85; }
    }

    .brand-logo-wrap {
      width: 46px;
      height: 46px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .medivet-logo-img {
      width: 46px;
      height: 46px;
      object-fit: contain;
    }

    .brand-title-wrap {
      display: flex;
      flex-direction: column;
      line-height: 1.15;
    }

    .brand-title, .brand-subtitle {
      font-size: 1.25rem;
      font-weight: 800;
      color: #0b3b2c;
      letter-spacing: -0.3px;
      font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
    }

    .nav-menu {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .nav-item {
      display: flex;
      align-items: center;
      gap: 12px;
      width: 100%;
      padding: 9px 16px;
      border-radius: 9999px;
      border: none;
      background: transparent;
      color: #334155;
      font-size: 0.92rem;
      font-weight: 500;
      cursor: pointer;
      transition: all 0.2s ease;
      text-align: left;
      box-sizing: border-box;

      &:hover {
        background: #f8fafc;
        color: #0f172a;
        .nav-icon { color: #0f172a; }
      }

      &.active {
        background: #e8f8f0;
        color: #059669;
        font-weight: 700;
        .nav-icon { color: #059669; }
      }

      .nav-icon {
        width: 18px;
        height: 18px;
        color: #475569;
        transition: color 0.2s ease;
        flex-shrink: 0;
      }

      .paw-icon { width: 19px; height: 19px; }

      .nav-label {
        flex: 1;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
    }

    .notif-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 20px;
      height: 20px;
      padding: 0 5px;
      border-radius: 9999px;
      background: #dc2626;
      color: #fff;
      font-size: 0.72rem;
      font-weight: 800;
      flex-shrink: 0;
    }

    .btn-logout-nav {
      margin-top: 4px;
      color: #dc2626 !important;
      .logout-icon { color: #dc2626 !important; }
      &:hover { background: #fef2f2 !important; color: #b91c1c !important; }
    }

    /* ── Support box (vet only) ── */
    .support-box {
      margin-top: 14px;
      padding: 14px 16px;
      background: #f0fdf4;
      border-radius: 16px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .support-row {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .support-paw {
      display: flex;
      align-items: center;
    }

    .support-text {
      font-size: 0.88rem;
      font-weight: 700;
      color: #0b3b2c;
    }

    .support-link {
      font-size: 0.8rem;
      color: #059669;
      font-weight: 600;
      text-decoration: none;
      &:hover { text-decoration: underline; }
    }

    /* ── Promo image ── */
    .sidebar-promo-wrap {
      margin-top: auto;
      padding-top: 16px;
      display: flex;
      justify-content: center;
      align-items: center;
      width: 100%;

      .sidebar-promo-img {
        width: 100%;
        height: auto;
        border-radius: 18px;
        display: block;
        box-shadow: 0 4px 16px rgba(16, 185, 129, 0.1);
        transition: transform 0.25s ease, box-shadow 0.25s ease;
        object-fit: cover;
        &:hover {
          transform: translateY(-2px);
          box-shadow: 0 8px 22px rgba(16, 185, 129, 0.16);
        }
      }
    }
  `]
})
export class SidebarComponent {
  private authService = inject(AuthService);
  private router = inject(Router);

  activeTab = input<NavTab>('petpass');
  adminMode = input(false);
  promoImage = input<string>('assets/images/sidebar-healthy-pets.jpg');
  tabChanged = output<NavTab>();

  user = computed(() => this.authService.currentUser());

  readonly isAdmin = computed(() => {
    const role = (this.user()?.role || this.authService.userRole() || '').toUpperCase();
    return role === 'ADMINISTRATEUR' || role === 'ADMIN';
  });

  readonly isVet = computed(() => {
    const role = (this.user()?.role || this.authService.userRole() || '').toUpperCase();
    return role === 'VETERINAIRE' || role === 'VET';
  });

  readonly isPharmacien = computed(() => {
    const role = (this.user()?.role || this.authService.userRole() || '').toUpperCase();
    return role === 'PHARMACIE' || role === 'PHARMACIEN';
  });

  readonly isBenevole = computed(() => {
    const role = (this.user()?.role || this.authService.userRole() || '').toUpperCase();
    return role === 'BENEVOLE' || role === 'INTERVENANT';
  });

  readonly isRefuge = computed(() => {
    const role = (this.user()?.role || this.authService.userRole() || '').toUpperCase();
    return role === 'REFUGE' || role === 'ASSOCIATION';
  });

  onBrandClick(): void {
    if (this.isVet()) this.selectTab('dashboard');
    else if (this.isAdmin()) this.selectTab('dashboard');
    else if (this.isPharmacien()) this.selectTab('pharmacie-stocks');
    else if (this.isBenevole()) this.selectTab('signalements');
    else if (this.isRefuge()) this.selectTab('annonces-adoption');
    else this.selectTab('petpass');
  }

  selectTab(tab: NavTab): void {
    this.tabChanged.emit(tab);
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
