import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NgFor, NgIf, NgSwitch, NgSwitchCase } from '@angular/common';
import { AuthService } from '../../services/auth.service';

interface NavItem {
  label: string;
  icon: string;
  route: string;
  queryParams?: Record<string, string>;
  badge?: number;
  roles: string[];
}

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, NgFor, NgIf, NgSwitch, NgSwitchCase],
  templateUrl: './sidebar.component.html',
  styleUrls: ['./sidebar.component.scss']
})
export class SidebarComponent {
  private authService = inject(AuthService);
  
  private allNavItems: NavItem[] = [
    // Pages VETERINAIRE
    { label: 'Tableau de bord', icon: 'grid', route: '/dashboard', roles: ['VETERINAIRE'] },
    { label: 'Mon agenda', icon: 'clock', route: '/agenda', roles: ['VETERINAIRE'] },
    { label: 'Mes patients', icon: 'list', route: '/mes-patients', roles: ['VETERINAIRE'] },
    { label: 'Vaccinations et traitements', icon: 'syringe', route: '/vaccinations-traitements', roles: ['VETERINAIRE'] },
    { label: 'VetPharma', icon: 'pill', route: '/vetpharma', roles: ['VETERINAIRE'] },
    { label: 'Adoption', icon: 'home', route: '/adoptanimal', roles: ['VETERINAIRE', 'REFUGE'] },
    { label: 'Catalogue de médicaments', icon: 'pill', route: '/vetpharma-catalogue', roles: ['VETERINAIRE', 'PHARMACIE'] },
    { label: 'Pharmacies', icon: 'pill', route: '/vetpharma/pharmacies', roles: ['VETERINAIRE', 'PHARMACIE'] },
    { label: 'Réserver des médicaments', icon: 'calendar', route: '/vetpharma-reserver', roles: ['VETERINAIRE'] },
    { label: 'Réservations temporaires', icon: 'clock', route: '/reservation-temporaire', roles: ['VETERINAIRE'] },
    { label: 'Mes réservations', icon: 'calendar', route: '/reservations-medicaments', roles: ['VETERINAIRE', 'PHARMACIE'] },
    { label: 'Signalements animaux', icon: 'heart', route: '/helpanimal', roles: ['VETERINAIRE', 'BENEVOLE'] },
    { label: 'Missions de sauvetage', icon: 'lifesaver', route: '/missions-sauvetage', roles: ['VETERINAIRE', 'BENEVOLE'] },
    { label: 'Mon profil', icon: 'settings', route: '/profile', roles: ['VETERINAIRE'] },
    
    // Pages UTILISATEUR
    { label: 'Mes animaux', icon: 'paw', route: '/pets', queryParams: { view: 'all-pets' }, roles: ['UTILISATEUR'] },
    { label: 'Prendre rendez-vous', icon: 'calendar', route: '/booking', roles: ['UTILISATEUR'] },
    { label: 'Adoption', icon: 'home', route: '/adoptanimal', roles: ['UTILISATEUR'] },
    { label: 'Signaler un animal', icon: 'heart', route: '/helpanimal', roles: ['UTILISATEUR'] },
    { label: 'Coordination sauvetage', icon: 'shield', route: '/rescue', roles: ['UTILISATEUR'] },
    { label: 'Missions de sauvetage', icon: 'lifesaver', route: '/missions-sauvetage', roles: ['UTILISATEUR'] },
    { label: 'Pharmacie vétérinaire', icon: 'pill', route: '/vetpharma', roles: ['UTILISATEUR'] },
    { label: 'Catalogue de médicaments', icon: 'pill', route: '/vetpharma-catalogue', roles: ['UTILISATEUR'] },
    { label: 'Mon profil', icon: 'settings', route: '/profile', roles: ['UTILISATEUR'] },
    
    // Pages PHARMACIE
    { label: 'Tableau de bord', icon: 'grid', route: '/vetpharma', roles: ['PHARMACIE'] },
    { label: 'Catalogue', icon: 'pill', route: '/vetpharma-catalogue', roles: ['PHARMACIE'] },
    { label: 'Réseau de pharmacies', icon: 'pill', route: '/vetpharma/pharmacies', roles: ['PHARMACIE'] },
    { label: 'Gestion des stocks', icon: 'pill', route: '/gestion-stocks', roles: ['PHARMACIE'] },
    { label: 'Réservations des clients', icon: 'calendar', route: '/reservations-medicaments', roles: ['PHARMACIE'] },
    { label: 'Mon profil', icon: 'settings', route: '/profile', roles: ['PHARMACIE'] },
    
    // Pages REFUGE
    { label: 'Gestion adoptions', icon: 'home', route: '/adoptanimal', roles: ['REFUGE'] },
    { label: 'Mon profil', icon: 'settings', route: '/profile', roles: ['REFUGE'] },
    
    // Pages BENEVOLE
    { label: 'Signalements', icon: 'heart', route: '/helpanimal', roles: ['BENEVOLE'] },
    { label: 'Coordination', icon: 'shield', route: '/rescue', roles: ['BENEVOLE'] },
    { label: 'Missions actives', icon: 'lifesaver', route: '/missions-sauvetage', roles: ['BENEVOLE'] },
    { label: 'Mon profil', icon: 'settings', route: '/profile', roles: ['BENEVOLE'] },
    
    // Pages ADMINISTRATEUR
    { label: 'Administration', icon: 'settings', route: '/admin/dashboard', roles: ['ADMINISTRATEUR'] },
    { label: 'Modération & Rôles', icon: 'shield', route: '/admin/moderation', roles: ['ADMINISTRATEUR'] },
    { label: 'Notifications', icon: 'bell', route: '/profile', roles: ['ADMINISTRATEUR'] },
    { label: 'Mon profil', icon: 'settings', route: '/profile', roles: ['ADMINISTRATEUR'] },
  ];

  navItems = computed(() => {
    const userRole = this.authService.userRole();
    return this.allNavItems.filter(item => item.roles.includes(userRole));
  });

  unreadCount = this.authService.unreadNotificationsCount;
}
