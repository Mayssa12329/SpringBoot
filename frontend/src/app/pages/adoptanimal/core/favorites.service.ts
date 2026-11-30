import { Injectable, signal } from '@angular/core';

/** Favoris (cœur sur les cartes) gardés dans le navigateur. */
@Injectable({ providedIn: 'root' })
export class FavoritesService {
  private readonly key = 'medivet.adopt.favorites';
  readonly ids = signal<Set<number>>(this.load());

  isFavorite(id: number): boolean {
    return this.ids().has(id);
  }

  toggle(id: number): void {
    const next = new Set(this.ids());
    if (next.has(id)) next.delete(id); else next.add(id);
    this.ids.set(next);
    try {
      localStorage.setItem(this.key, JSON.stringify([...next]));
    } catch { /* stockage indisponible : l'état reste en mémoire */ }
  }

  private load(): Set<number> {
    try {
      return new Set<number>(JSON.parse(localStorage.getItem(this.key) ?? '[]'));
    } catch {
      return new Set<number>();
    }
  }
}
