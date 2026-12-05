import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Annonce, AnnonceFilters, Candidature, CandidatureRequest, SuiviCandidature } from './models';

/** Client de AdoptAnimalService (/api/v1). Le proxy dev redirige /api/v1/annonces vers le backend (port 8085). */
@Injectable({ providedIn: 'root' })
export class AdoptAnimalService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1';

  rechercher(filters: AnnonceFilters = {}): Observable<Annonce[]> {
    let params = new HttpParams();
    if (filters.espece) params = params.set('espece', filters.espece);
    if (filters.localisation) params = params.set('localisation', filters.localisation);
    if (filters.ageMax != null) params = params.set('ageMax', filters.ageMax);
    return this.http.get<Annonce[]>(`${this.base}/annonces`, { params });
  }

  trouver(id: number): Observable<Annonce> {
    return this.http.get<Annonce>(`${this.base}/annonces/${id}`);
  }

  candidater(annonceId: number, body: CandidatureRequest): Observable<Candidature> {
    return this.http.post<Candidature>(`${this.base}/annonces/${annonceId}/candidatures`, body);
  }

  /** Scénario 3 : suivi des candidatures du propriétaire connecté. */
  suivreCandidatures(candidatId: number): Observable<SuiviCandidature[]> {
    const params = new HttpParams().set('candidatId', candidatId);
    return this.http.get<SuiviCandidature[]>(`${this.base}/candidatures`, { params });
  }
}
