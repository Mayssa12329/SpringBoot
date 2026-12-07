import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivate, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { AuthService } from './services/auth.service';

@Injectable({ providedIn: 'root' })
export class AdminGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    private readonly router: Router
  ) {}

  canActivate(_route: ActivatedRouteSnapshot, state: RouterStateSnapshot): boolean | UrlTree {
    if (!this.auth.isLoggedIn()) {
      return this.router.createUrlTree(['/auth/login'], {
        queryParams: { returnUrl: state.url }
      });
    }

    const role = (this.auth.currentUser()?.role || this.auth.userRole()).toUpperCase();
    if (role === 'ADMINISTRATEUR' || role === 'ADMIN') {
      return true;
    }

    if (role === 'VETERINAIRE' || role === 'VET') {
      return this.router.createUrlTree(['/dashboard']);
    }
    return this.router.createUrlTree(['/pets']);
  }
}
