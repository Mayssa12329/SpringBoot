import { HttpErrorResponse } from '@angular/common/http';
import { Component, HostListener, computed, inject, input, output, signal } from '@angular/core';
import { AdoptAnimalService } from '../core/adopt-animal.service';
import { CurrentUserService } from '../core/current-user.service';
import { ApiError, Annonce, Candidature } from '../core/models';
import { formatAge, speciesInfo } from './animal-utils';
import { IconComponent } from './icon.component';

/** Étape 2 du parcours : "Fill adoption form" -> POST /annonces/{id}/candidatures. */
@Component({
  selector: 'app-adoption-dialog',
  imports: [IconComponent],
  templateUrl: './adoption-dialog.component.html',
  styleUrl: './adoption-dialog.component.scss'
})
export class AdoptionDialogComponent {
  readonly animal = input.required<Annonce>();
  readonly closed = output<void>();

  private readonly api = inject(AdoptAnimalService);
  protected readonly user = inject(CurrentUserService).user;

  protected readonly maxLength = 500;
  protected readonly commentaire = signal('');
  protected readonly submitting = signal(false);
  protected readonly errors = signal<string[]>([]);
  protected readonly result = signal<Candidature | null>(null);

  protected readonly species = computed(() => speciesInfo(this.animal().espece));
  protected readonly age = computed(() => formatAge(this.animal().ageEstime));

  @HostListener('document:keydown.escape')
  protected close(): void {
    this.closed.emit();
  }

  protected onInput(event: Event): void {
    this.commentaire.set((event.target as HTMLTextAreaElement).value);
  }

  protected submit(): void {
    if (this.submitting()) return;
    this.submitting.set(true);
    this.errors.set([]);
    const text = this.commentaire().trim();
    this.api.candidater(this.animal().id, { candidatId: this.user().id, commentaire: text || undefined })
      .subscribe({
        next: c => { this.result.set(c); this.submitting.set(false); },
        error: (e: HttpErrorResponse) => { this.errors.set(this.toMessages(e)); this.submitting.set(false); }
      });
  }

  private toMessages(e: HttpErrorResponse): string[] {
    const body = e.error as Partial<ApiError> | null;
    if (body?.message) return [body.message, ...(body.details ?? [])];
    if (e.status === 0) return ['The server is unreachable. Please try again in a moment.'];
    return ['Something went wrong. Please try again.'];
  }
}
