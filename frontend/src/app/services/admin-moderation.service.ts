import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of } from 'rxjs';
import { User } from '../models/user.model';
import { AuthService } from './auth.service';

export interface ModerationUser extends User {
  dateCreation?: string | null;
}

export interface ModerationReport {
  id: number;
  species: string;
  category: string;
  severity: number;
  status: string;
  photoUrl?: string | null;
  createdAt?: string | null;
}

export interface ModerationListing {
  id: number;
  nom?: string | null;
  espece?: string | null;
  statut: string;
  photoUrl?: string | null;
  createdAt?: string | null;
}

export interface AdminAuditEntry {
  id: number;
  action: string;
  targetType: string;
  targetId: number;
  actorId: number;
  details?: string | null;
  createdAt: string;
}

export interface AdminDataSource<T> {
  items: T[];
  available: boolean;
}

export interface AdminModerationData {
  users: AdminDataSource<ModerationUser>;
  reports: AdminDataSource<ModerationReport>;
  listings: AdminDataSource<ModerationListing>;
  audit: AdminDataSource<AdminAuditEntry>;
}

interface AdminOverviewResponse {
  users: AdminDataSource<ModerationUser>;
  reports: AdminDataSource<ModerationReport>;
  announcements: AdminDataSource<ModerationListing>;
  auditLogs: AdminDataSource<AdminAuditEntry>;
}

@Injectable({ providedIn: 'root' })
export class AdminModerationService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  loadData(): Observable<AdminModerationData> {
    const headers = this.authHeaders();
    return this.http.get<AdminOverviewResponse>('/api/v1/admin/overview', { headers }).pipe(
      map(snapshot => ({
        users: snapshot.users,
        reports: snapshot.reports,
        listings: snapshot.announcements,
        audit: snapshot.auditLogs
      })),
      catchError(error => {
        console.warn('Impossible de charger les données de modération.', error);
        const unavailable = { items: [], available: false };
        return of({
          users: unavailable,
          reports: unavailable,
          listings: unavailable,
          audit: unavailable
        });
      })
    );
  }

  updateUserRole(userId: number, role: ModerationUser['role']): Observable<unknown> {
    return this.http.put(
      `/api/v1/admin/users/${userId}/role`,
      { role },
      { headers: this.authHeaders() }
    );
  }

  downloadProfessionalDocument(userId: number): Observable<Blob> {
    return this.http.get(`/api/utilisateurs/${userId}/justificatif-professionnel`, {
      headers: this.authHeaders(),
      responseType: 'blob'
    });
  }

  updateReportStatus(
    reportId: number,
    status: 'QUALIFIE' | 'REJETE',
    comment: string
  ): Observable<unknown> {
    return this.http.patch(
      `/api/v1/admin/reports/${reportId}/status`,
      { status, comment },
      { headers: this.authHeaders() }
    );
  }

  private authHeaders(): HttpHeaders {
    const token = this.auth.token() ||
      (typeof localStorage !== 'undefined' ? localStorage.getItem('medivet_token') : null);
    return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
  }

}
