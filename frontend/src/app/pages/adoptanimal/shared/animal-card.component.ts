import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FavoritesService } from '../core/favorites.service';
import { Annonce } from '../core/models';
import { formatAge, speciesInfo } from './animal-utils';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-animal-card',
  standalone: true,
  imports: [IconComponent],
  templateUrl: './animal-card.component.html',
  styleUrl: './animal-card.component.scss'
})
export class AnimalCardComponent {
  readonly animal = input.required<Annonce>();
  readonly adopt = output<Annonce>();

  private readonly favorites = inject(FavoritesService);
  protected readonly imageFailed = signal(false);

  protected readonly species = computed(() => speciesInfo(this.animal().espece));
  protected readonly age = computed(() => formatAge(this.animal().ageEstime));
  protected readonly isFavorite = computed(() => this.favorites.ids().has(this.animal().id));
  protected readonly showPhoto = computed(() => !!this.animal().photoUrl && !this.imageFailed());

  protected toggleFavorite(): void {
    this.favorites.toggle(this.animal().id);
  }
}
