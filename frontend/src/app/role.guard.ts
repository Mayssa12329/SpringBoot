import { Injectable } from '@angular/core';
import {
  ActivatedRouteSnapshot,
  CanActivate,
  Router,
  RouterStateSnapshot,
  UrlTree
} from '@angular/router';
import { AuthService } from './services/auth.service';

type AccountRole = 'ADMINISTRATEUR' | 'VETERINAIRE' | 'UTILISATEUR' | 'PHARMACIE' | 'BENEVOLE' | 'REFUGE';

@Injectable({ providedIn: 'root' })
export class RoleGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    private readonly router: Router
  ) {}

  canActivate(route: ActivatedRouteSnapshot, state: RouterStateSnapshot): boolean | UrlTree {
    if (!this.auth.isLoggedIn()) {
      return this.router.createUrlTree(['/auth/login'], {
        queryParams: { returnUrl: state.url }
      });
    }

    const role = this.normalizeRole(this.auth.currentUser()?.role || this.auth.userRole());
    const allowedRoles = (route.data['roles'] as string[] | undefined)
      ?.map(value => this.normalizeRole(value)) ?? [];

    if (role && allowedRoles.includes(role)) {
      return true;
    }

    if (!role) {
      return this.router.createUrlTree(['/auth/login']);
    }

    return this.router.parseUrl(this.homeForRole(role));
  }

  private normalizeRole(value: string | undefined): AccountRole | null {
    switch ((value || '').trim().toUpperCase()) {
      case 'ADMIN':
      case 'ADMINISTRATEUR':
        return 'ADMINISTRATEUR';
      case 'VET':
      case 'VETERINAIRE':
        return 'VETERINAIRE';
      case 'PROPRIETAIRE':
      case 'PARTICULIER':
      case 'UTILISATEUR':
        return 'UTILISATEUR';
      case 'PHARMACIE':
      case 'PHARMACIEN':
        return 'PHARMACIE';
      case 'BENEVOLE':
      case 'INTERVENANT':
        return 'BENEVOLE';
      case 'REFUGE':
      case 'ASSOCIATION':
        return 'REFUGE';
      default:
        return null;
    }
  }

  private homeForRole(role: AccountRole | null): string {
    switch (role) {
      case 'ADMINISTRATEUR':
        return '/admin/dashboard';
      case 'VETERINAIRE':
        return '/dashboard';
      case 'PHARMACIE':
        return '/vetpharma/stocks';
      case 'BENEVOLE':
        return '/helpanimal';
      case 'REFUGE':
        return '/adoptanimal';
      case 'UTILISATEUR':
      default:
        return '/pets';
    }
  }
}
