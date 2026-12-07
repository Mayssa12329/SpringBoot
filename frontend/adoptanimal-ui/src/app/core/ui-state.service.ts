import { Injectable, signal } from '@angular/core';

/** État partagé entre la barre du haut et les pages. */
@Injectable({ providedIn: 'root' })
export class UiStateService {
  /** Texte de la recherche globale ("Search for an animal…"). */
  readonly searchTerm = signal('');
  /** TODO : alimenter depuis NotificationService (valeur fictive en attendant). */
  readonly notifications = signal(3);
}
