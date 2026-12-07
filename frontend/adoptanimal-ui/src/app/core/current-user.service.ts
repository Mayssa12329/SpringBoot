import { HttpInterceptorFn } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { CurrentUser } from './models';

/**
 * Utilisateur courant (simulé). À remplacer par le vrai utilisateur issu du JWT / du service d'identité.
 * Son id est envoyé au backend dans l'en-tête X-User-Id et utilisé comme candidatId.
 */
@Injectable({ providedIn: 'root' })
export class CurrentUserService {
  readonly user = signal<CurrentUser>({ id: 100, name: 'Mayssa BEN AMOR', role: 'Adopter' });
}

export const userIdInterceptor: HttpInterceptorFn = (req, next) => {
  const user = inject(CurrentUserService).user();
  return next(req.clone({ setHeaders: { 'X-User-Id': String(user.id) } }));
};
