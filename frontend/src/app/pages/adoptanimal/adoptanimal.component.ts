import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { AdoptAnimalService } from './core/adopt-animal.service';
import { Annonce, ApiError } from './core/models';
import { SearchService } from '../../services/search.service';
import { AdoptionDialogComponent } from './shared/adoption-dialog.component';
import { AnimalCardComponent } from './shared/animal-card.component';
import { KNOWN_SPECIES } from './shared/animal-utils';
import { IconComponent } from './shared/icon.component';

type Category = 'all' | 'chien' | 'chat' | 'lapin' | 'others';

@Component({
  selector: 'app-adoptanimal',
  standalone: true,
  imports: [AnimalCardComponent, AdoptionDialogComponent, IconComponent],
  templateUrl: './adoptanimal.component.html',
  styleUrl: './adoptanimal.component.scss'
})
export class AdoptAnimalComponent implements OnInit {
  private readonly api = inject(AdoptAnimalService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searchService = inject(SearchService);

  protected readonly categories: { key: Category; label: string; emoji: string }[] = [
    { key: 'all', label: 'All Animals', emoji: '🐾' },
    { key: 'chien', label: 'Dogs', emoji: '🐶' },
    { key: 'chat', label: 'Cats', emoji: '🐱' },
    { key: 'lapin', label: 'Rabbits', emoji: '🐰' },
    { key: 'others', label: 'Others', emoji: '🐹' }
  ];
  protected readonly ageOptions = [
    { label: 'All', value: null }, { label: 'Up to 1 year', value: 1 }, { label: 'Up to 2 years', value: 2 },
    { label: 'Up to 5 years', value: 5 }, { label: 'Up to 10 years', value: 10 }
  ];
  protected readonly category = signal<Category>('all');
  protected readonly ageMax = signal<number | null>(null);
  protected readonly location = signal('');

  protected readonly annonces = signal<Annonce[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly selected = signal<Annonce | null>(null);
  private readonly seenLocations = signal<string[]>([]);

  protected readonly locations = computed(() =>
    [...new Set(this.seenLocations())].sort((a, b) => a.localeCompare(b)));

  /** Filtres non gérés par l'API : "Others" et recherche textuelle. */
  protected readonly visible = computed(() => {
    const term = this.searchService.query().trim().toLowerCase();
    return this.annonces().filter(a => {
      if (this.category() === 'others' && (KNOWN_SPECIES as readonly string[]).includes(a.espece.trim().toLowerCase())) return false;
      if (!term) return true;
      return [a.nom, a.espece, a.localisation ?? ''].some(v => v.toLowerCase().includes(term));
    });
  });

  private request?: Subscription;
  private detailRequest?: Subscription;

  ngOnInit(): void {
    this.load();
  }

  protected pick(c: Category): void {
    this.category.set(c);
    this.load();
  }

  protected onAge(event: Event): void {
    const v = (event.target as HTMLSelectElement).value;
    this.ageMax.set(v === '' ? null : Number(v));
    this.load();
  }

  protected onLocation(event: Event): void {
    this.location.set((event.target as HTMLSelectElement).value);
    this.load();
  }

  protected load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    const cat = this.category();
    this.request = this.api.rechercher({
      espece: cat === 'all' || cat === 'others' ? undefined : cat,
      localisation: this.location() || undefined,
      ageMax: this.ageMax() ?? undefined
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => {
        this.annonces.set(list);
        const locs = list.map(a => a.localisation?.trim()).filter((l): l is string => !!l);
        this.seenLocations.update(prev => [...new Set([...prev, ...locs])]);
        this.loading.set(false);
      },
      error: (e: HttpErrorResponse) => {
        this.annonces.set([]);
        this.error.set((e.error as Partial<ApiError> | null)?.message
          ?? (e.status === 0 ? 'Cannot reach the adoption service.' : 'Unable to load animals.'));
        this.loading.set(false);
      }
    });
  }

  /** Étape 6 : ouvre le détail via GET /api/v1/annonces/{id} (repli sur l'élément de liste en cas d'échec). */
  protected open(a: Annonce): void {
    this.detailRequest?.unsubscribe();
    this.detailRequest = this.api.trouver(a.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: detail => this.selected.set(detail),
        error: () => this.selected.set(a)
      });
  }

  protected closeDialog(): void { this.selected.set(null); }
}
