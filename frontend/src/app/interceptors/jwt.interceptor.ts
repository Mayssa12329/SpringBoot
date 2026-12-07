import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from '../services/auth.service';

/**
 * Interceptor JWT global : ajoute automatiquement l'en-tête Authorization
 * (Bearer <token>) à toutes les requêtes sortantes lorsque l'utilisateur
 * est authentifié. Cela garantit que les appels des composants VetPharma
 * (et des autres espaces) sont bien authentifiés côté microservices.
 */
export const jwtInterceptor: HttpInterceptorFn = (req, next) => {
  const token = inject(AuthService).token();

  // Ne pas écraser un en-tête Authorization déjà positionné explicitement.
  if (!token || req.headers.has('Authorization')) {
    return next(req);
  }

  const authReq = req.clone({
    setHeaders: { Authorization: `Bearer ${token}` }
  });
  return next(authReq);
};
