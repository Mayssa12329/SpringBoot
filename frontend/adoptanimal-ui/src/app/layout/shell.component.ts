import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { CurrentUserService } from '../core/current-user.service';
import { UiStateService } from '../core/ui-state.service';
import { IconComponent } from '../shared/icon.component';

interface NavItem { label: string; path: string; icon: string; badge?: boolean; }

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconComponent],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss'
})
export class ShellComponent {
  protected readonly ui = inject(UiStateService);
  protected readonly user = inject(CurrentUserService).user;

  protected readonly nav: NavItem[] = [
    { label: 'Dashboard', path: '/dashboard', icon: 'grid' },
    { label: 'PetPass', path: '/petpass', icon: 'paw' },
    { label: 'VetBooking', path: '/vetbooking', icon: 'calendar' },
    { label: 'HelpAnimal', path: '/helpanimal', icon: 'heart' },
    { label: 'AdoptAnimal', path: '/adopt-animal', icon: 'home' },
    { label: 'VetPharma', path: '/vetpharma', icon: 'pill' },
    { label: 'RescueCoordination', path: '/rescuecoordination', icon: 'lifebuoy' },
    { label: 'Notifications', path: '/notifications', icon: 'bell', badge: true },
    { label: 'Settings', path: '/settings', icon: 'settings' }
  ];

  protected initials(name: string): string {
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0].toUpperCase()).join('');
  }

  protected onSearch(event: Event): void {
    this.ui.searchTerm.set((event.target as HTMLInputElement).value);
  }
}
