import { Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { HeaderComponent } from './components/layout/header/header.component';
import { NavTab, SidebarComponent } from './components/layout/sidebar/sidebar.component';
import { ToastContainerComponent } from './components/ui/toast/toast-container.component';
import { AuthService } from './services/auth.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, SidebarComponent, HeaderComponent, ToastContainerComponent],
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss']
})
export class AppComponent {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  readonly showAppShell = signal(false);
  readonly activeTab = signal<NavTab>('petpass');
  readonly isAdmin = computed(() => {
    const role = (this.auth.currentUser()?.role || this.auth.userRole() || '').toUpperCase();
    return role === 'ADMINISTRATEUR' || role === 'ADMIN';
  });
  readonly isPharmacien = computed(() => {
    const role = (this.auth.currentUser()?.role || this.auth.userRole() || '').toUpperCase();
    return role === 'PHARMACIE' || role === 'PHARMACIEN';
  });
  readonly isVet = computed(() => {
    const role = (this.auth.currentUser()?.role || this.auth.userRole() || '').toUpperCase();
    return role === 'VETERINAIRE' || role === 'VET';
  });

  constructor() {
    this.updateRouteState();
    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(() => this.updateRouteState());
  }

  onSidebarTabChanged(tab: NavTab): void {
    // Admin
    if (this.isAdmin()) {
      if (tab === 'dashboard') { this.router.navigateByUrl('/admin/dashboard'); return; }
      if (tab === 'admin-roles') { this.router.navigateByUrl('/admin/roles'); return; }
      if (tab === 'perfil') { this.router.navigateByUrl('/profile'); return; }
    }
    // Pharmacie
    if (this.isPharmacien() && tab === 'dashboard') {
      this.router.navigateByUrl('/vetpharma/stocks');
      return;
    }
    // Vétérinaire
    if (this.isVet()) {
      if (tab === 'dashboard') { this.router.navigateByUrl('/dashboard'); return; }
      if (tab === 'vetbooking') { this.router.navigateByUrl('/vet-schedule'); return; }
      if (tab === 'consultations') { this.router.navigateByUrl('/vet-consultations'); return; }
    }

    const routes: Partial<Record<NavTab, string>> = {
      dashboard:        '/pets?view=home',
      petpass:          '/pets?view=all-pets',
      vetbooking:       '/booking',
      helpanimal:       '/helpanimal',
      rescuecoordination: '/rescuecoordination',
      adoptanimal:      '/adoptanimal',
      vetpharma:        '/vetpharma',
      perfil:           '/profile',
      settings:         '/profile',
      'mes-patients':   '/vet-patients',
      'demandes-acces': '/vet-patients?tab=demandes',
      consultations:    '/pets?view=consultations',
      vaccinations:     '/dashboard',
      'missions-sauvetage': '/rescue-missions',
      // PHARMACIE
      'pharmacie-stocks': '/vetpharma/stocks',
      'pharmacie-reservations': '/vetpharma/reservations-medicaments',
      // BENEVOLE
      'signalements':   '/helpanimal',
      'mes-missions':   '/rescue-missions',
      // REFUGE
      'annonces-adoption': '/adoptanimal',
      'candidatures':   '/mes-candidatures',
    };

    if (this.isVet()) {
      routes['consultations'] = '/vet-consultations';
      routes['demandes-acces'] = '/vet-patients?tab=demandes';
      routes['mes-patients'] = '/vet-patients?tab=patients';
      routes['dashboard'] = '/dashboard';
      routes['vaccinations'] = '/vet-vaccinations';
    }

    const route = routes[tab];
    if (route) {
      this.router.navigateByUrl(route);
    }
  }

  private updateRouteState(): void {
    const path = this.router.url.split('?')[0].split('#')[0] || '/';
    const view = new URLSearchParams(this.router.url.split('?')[1]?.split('#')[0] || '').get('view')?.toLowerCase();
    const publicPaths = [
      '/', '/login', '/register', '/auth/login', '/auth/register',
      '/forgot-password', '/auth/forgot-password'
    ];
    const standaloneAdminPaths = [
      '/admin/dashboard',
      '/admin/dashboard-preview',
      '/admin/moderation',
      '/admin/roles',
      '/admin/moderation-preview',
      '/admin-roles'
    ];
    this.showAppShell.set(!publicPaths.includes(path) && !standaloneAdminPaths.includes(path));

    const tabsByPath: Record<string, NavTab> = {
      '/dashboard':          'dashboard',
      '/pets':               'petpass',
      '/booking':            'vetbooking',
      '/helpanimal':         'helpanimal',
      '/rescuecoordination': 'rescuecoordination',
      '/rescue':             'rescuecoordination',
      '/adoptanimal':        'adoptanimal',
      '/mes-candidatures':   'candidatures',
      '/vetpharma':          'vetpharma',
      '/vetpharma/catalogue':'vetpharma',
      '/vetpharma-catalogue':'vetpharma',
      '/vetpharma/pharmacies':'vetpharma',
      '/vetpharma-pharmacies':'vetpharma',
      '/vetpharma/reserver': 'vetpharma',
      '/vetpharma-reserver': 'vetpharma',
      '/vetpharma/reservation-temporaire': 'vetpharma',
      '/reservation-temporaire': 'vetpharma',
      '/vetpharma/reservations-medicaments': 'pharmacie-reservations',
      '/reservations-medicaments': 'pharmacie-reservations',
      '/vetpharma/stocks':   'pharmacie-stocks',
      '/gestion-stocks':     'pharmacie-stocks',
      '/profile':            'perfil',
      '/vet-patients':       'mes-patients',
      '/mes-patients':       'mes-patients',
      '/vet-consultations':  'consultations',
      '/vet-schedule':       'vetbooking',
      '/agenda':             'vetbooking',
      '/vet-vaccinations':   'vaccinations',
      '/vaccinations-traitements': 'vaccinations',
      '/rescue-missions':    'missions-sauvetage',
      '/missions-sauvetage': 'missions-sauvetage',
    };
    if (path === '/vet-patients') {
      const tab = new URLSearchParams(this.router.url.split('?')[1]?.split('#')[0] || '').get('tab');
      this.activeTab.set(tab === 'demandes' ? 'demandes-acces' : 'mes-patients');
      return;
    }
    if (path === '/pets') {
      if (view === 'consultations' || view === 'visits') {
        this.activeTab.set(this.isVet() ? 'dashboard' : 'consultations');
      } else if (view === 'all-pets' || view === 'all' || view === 'animaux' || view === 'carnet' || view === 'vaccinations') {
        this.activeTab.set('petpass');
      } else {
        this.activeTab.set(this.isVet() ? 'dashboard' : 'dashboard');
      }
      return;
    }
    if (path === '/vet-schedule' || path === '/agenda') {
      this.activeTab.set('vetbooking');
      return;
    }
    this.activeTab.set(tabsByPath[path] || 'petpass');
  }
}
