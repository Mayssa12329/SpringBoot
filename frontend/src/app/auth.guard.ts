import { Injectable } from '@angular/core';
import { CanActivate, ActivatedRouteSnapshot, RouterStateSnapshot, Router, UrlTree } from '@angular/router';
import { AuthService } from './services/auth.service';

@Injectable({
  providedIn: 'root'
})
export class AuthGuard implements CanActivate {
  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  canActivate(
    route: ActivatedRouteSnapshot,
    state: RouterStateSnapshot
  ): boolean | UrlTree {
    // Vérifie à la fois le signal token() et la session persistée en localStorage
    // pour gérer correctement le refresh de page.
    const hasToken = Boolean(this.authService.token());
    const isLoggedIn = this.authService.isLoggedIn();

    if (hasToken || isLoggedIn) {
      return true;
    }

    // Redirige vers la page de connexion en mémorisant l'URL demandée
    // pour y revenir automatiquement après connexion réussie.
    return this.router.createUrlTree(['/auth/login'], {
      queryParams: { returnUrl: state.url }
    });
  }
}
