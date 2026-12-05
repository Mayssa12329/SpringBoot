import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { AuthService as MediVetAuthService } from '../../../services/auth.service';
import {
  Coordinates,
  ReportCategory,
  ReportDetail,
  ReportStatus,
  ReportSummary,
  StatusHistory,
} from './models';

const API = '/api/v1/reports';

export interface MapFilters {
  statuses?: ReportStatus[];
  species?: string;
  /** minLat,minLng,maxLat,maxLng */
  bbox?: string | null;
}

export interface NewReport {
  species: string;
  category: ReportCategory;
  description: string;
  severity: number;
  position: Coordinates;
  photo: File;
}

/** Acces a l'API REST des signalements (US19 a US25). */
@Injectable({ providedIn: 'root' })
export class ReportService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(MediVetAuthService);

  private authHeaders(): HttpHeaders {
    const token = this.auth.token();
    return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
  }

  list(filters: MapFilters = {}): Observable<ReportSummary[]> {
    let params = new HttpParams();
    filters.statuses?.forEach((status) => (params = params.append('status', status)));
    if (filters.species?.trim()) params = params.set('species', filters.species.trim());
    if (filters.bbox) params = params.set('bbox', filters.bbox);
    return this.http.get<ReportSummary[]>(API, { params, headers: this.authHeaders() });
  }

  mine(): Observable<ReportSummary[]> {
    return this.http.get<ReportSummary[]>(`${API}/mine`, { headers: this.authHeaders() });
  }

  nearby(
    center: Coordinates,
    radiusKm: number,
    status: ReportStatus | null,
  ): Observable<ReportSummary[]> {
    let params = new HttpParams()
      .set('lat', center.lat)
      .set('lng', center.lng)
      .set('radiusKm', radiusKm);
    if (status) params = params.set('status', status);
    return this.http.get<ReportSummary[]>(`${API}/nearby`, {
      params,
      headers: this.authHeaders(),
    });
  }

  get(id: number): Observable<ReportDetail> {
    return this.http.get<ReportDetail>(`${API}/${id}`, { headers: this.authHeaders() });
  }

  /** US24 : historique des changements d'etat (report_status_history). */
  history(id: number): Observable<StatusHistory[]> {
    return this.http.get<StatusHistory[]>(`${API}/${id}/history`, {
      headers: this.authHeaders(),
    });
  }

  create(report: NewReport): Observable<ReportDetail> {
    const form = new FormData();
    form.append('species', report.species);
    form.append('category', report.category);
    form.append('description', report.description);
    form.append('severity', String(report.severity));
    form.append('latitude', String(report.position.lat));
    form.append('longitude', String(report.position.lng));
    form.append('photo', report.photo);
    return this.http.post<ReportDetail>(API, form, { headers: this.authHeaders() });
  }

  updateLocation(id: number, position: Coordinates): Observable<ReportDetail> {
    return this.http.patch<ReportDetail>(`${API}/${id}/location`, {
      latitude: position.lat,
      longitude: position.lng,
    }, { headers: this.authHeaders() });
  }

  changeStatus(id: number, status: ReportStatus, comment: string): Observable<ReportDetail> {
    return this.http.patch<ReportDetail>(
      `${API}/${id}/status`,
      { status, comment },
      { headers: this.authHeaders() },
    );
  }

  accept(id: number): Observable<ReportDetail> {
    return this.http.post<ReportDetail>(`${API}/${id}/accept`, null, {
      headers: this.authHeaders(),
    });
  }

  hide(id: number, reason: string): Observable<ReportDetail> {
    return this.http.patch<ReportDetail>(
      `/api/v1/admin/reports/${id}/hide`,
      { reason },
      { headers: this.authHeaders() },
    );
  }
}

/** Message lisible a partir d'une erreur de l'API (format ApiError). */
export function apiErrorMessage(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) return 'Une erreur inattendue est survenue.';
  if (error.status === 0) return 'Le serveur HelpAnimal est injoignable.';
  const fields = error.error?.details?.fields as Record<string, string> | undefined;
  if (fields) return Object.values(fields).join(' · ');
  return error.error?.message ?? `Erreur ${error.status}`;
}

/** RM02 : identifiant du signalement existant renvoye avec un 409. */
export function existingReportId(error: unknown): number | null {
  return error instanceof HttpErrorResponse
    ? (error.error?.details?.existingReportId ?? null)
    : null;
}
