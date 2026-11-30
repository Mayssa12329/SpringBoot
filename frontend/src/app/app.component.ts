import { Component, ViewChild, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { HeaderComponent } from './components/layout/header/header.component';
import { NavTab, SidebarComponent } from './components/layout/sidebar/sidebar.component';
import { AuthService } from './services/auth.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, SidebarComponent, HeaderComponent],
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss']
})
export class AppComponent {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  @ViewChild(HeaderComponent) private header?: HeaderComponent;

  readonly showAppShell = signal(false);
  readonly activeTab = signal<NavTab>('petpass');
  readonly isAdmin = computed(() => {
    const role = (this.auth.currentUser()?.role || this.auth.userRole() || '').toUpperCase();
    return role === 'ADMINISTRATEUR' || role === 'ADMIN';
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

    if (tab === 'notifications') {
      this.header?.toggleNotifications();
      return;
    }

    const routes: Partial<Record<NavTab, string>> = {
      dashboard:        '/dashboard',
      petpass:          '/pets',
      vetbooking:       '/booking',
      helpanimal:       '/helpanimal',
      rescuecoordination: '/rescuecoordination',
      adoptanimal:      '/adoptanimal',
      vetpharma:        '/vetpharma',
      perfil:           '/profile',
      settings:         '/profile',
      'mes-patients':   '/vet-patients',
      'demandes-acces': '/vet-patients',
      consultations:    '/dashboard',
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
      'candidatures':   '/adoptanimal',
    };

    const route = routes[tab];
    if (route) {
      this.router.navigateByUrl(route);
    }
  }

  private updateRouteState(): void {
    const path = this.router.url.split('?')[0].split('#')[0] || '/';
    const publicPaths = ['/', '/login', '/register', '/auth/login', '/auth/register'];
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
      '/vet-schedule':       'vetbooking',
      '/agenda':             'vetbooking',
      '/rescue-missions':    'missions-sauvetage',
      '/missions-sauvetage': 'missions-sauvetage',
    };
    this.activeTab.set(tabsByPath[path] || 'petpass');
  }
}
