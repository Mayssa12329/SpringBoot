import { computed, inject, Injectable } from '@angular/core';
import { AuthService as MediVetAuthService } from '../../../services/auth.service';
import { Role, Session } from './models';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly medivetAuth = inject(MediVetAuthService);

  readonly session = computed<Session | null>(() => {
    const user = this.medivetAuth.currentUser();
    const token = this.medivetAuth.token();
    if (!user || !token) return null;

    return {
      userId: user.id,
      role: user.role as Role,
      token,
      name: user.name || `${user.prenom} ${user.nom}`.trim(),
      email: user.email,
    };
  });

  readonly canSeeNearby = computed(() => {
    const role = this.session()?.role;
    return role === 'VETERINAIRE' || role === 'ADMINISTRATEUR';
  });
}
