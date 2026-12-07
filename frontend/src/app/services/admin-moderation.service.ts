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

export interface ModerationCandidature {
  id: number;
  annonceId: number;
  annonceNom?: string | null;
  annonceEspece?: string | null;
  annoncePhotoUrl?: string | null;
  candidatId: number;
  statut: string;
  commentaire?: string | null;
  createdAt?: string | null;
}

export interface AdminAuditEntry {
  id: number;
  action: string;
  targetType: string;
  targetId: number;
  actorId: number;
  actorEmail?: string | null;
  outcome?: string | null;
  details?: string | null;
  createdAt: string;
}

export interface AdminDataSource<T> {
  items: T[];
  available: boolean;
}

export interface AdminNotificationStats {
  total: number;
  read: number;
  unread: number;
  available: boolean;
}

export interface AdminModerationData {
  users: AdminDataSource<ModerationUser>;
  reports: AdminDataSource<ModerationReport>;
  listings: AdminDataSource<ModerationListing>;
  candidatures: AdminDataSource<ModerationCandidature>;
  audit: AdminDataSource<AdminAuditEntry>;
  notifications: AdminNotificationStats;
}

interface AdminOverviewResponse {
  users: AdminDataSource<ModerationUser>;
  reports: AdminDataSource<ModerationReport>;
  announcements: AdminDataSource<ModerationListing>;
  candidatures?: AdminDataSource<ModerationCandidature>;
  auditLogs: AdminDataSource<AdminAuditEntry>;
  notifications?: AdminNotificationStats;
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
        candidatures: snapshot.candidatures ?? { items: [], available: false },
        audit: snapshot.auditLogs,
        notifications: snapshot.notifications ?? { total: 0, read: 0, unread: 0, available: false }
      })),
      catchError(error => {
        console.warn('Impossible de charger les données de modération.', error);
        const unavailable = { items: [], available: false };
        return of({
          users: unavailable,
          reports: unavailable,
          listings: unavailable,
          candidatures: unavailable,
          audit: unavailable,
          notifications: { total: 0, read: 0, unread: 0, available: false }
        });
      })
    );
  }

  updateUserRole(userId: number, role: ModerationUser['role'], reason?: string): Observable<unknown> {
    return this.http.put(
      `/api/v1/admin/users/${userId}/role`,
      reason && reason.trim() ? { role, reason: reason.trim() } : { role },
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

  hideReport(reportId: number, reason: string): Observable<unknown> {
    return this.http.patch(
      `/api/v1/admin/reports/${reportId}/hide`,
      { reason },
      { headers: this.authHeaders() }
    );
  }

  hideAnnouncement(announcementId: number, reason: string): Observable<unknown> {
    return this.http.patch(
      `/api/v1/admin/announcements/${announcementId}/hide`,
      { reason },
      { headers: this.authHeaders() }
    );
  }

  decideCandidature(
    candidatureId: number,
    statut: 'ACCEPTEE' | 'REFUSEE',
    commentaire: string
  ): Observable<unknown> {
    return this.http.patch(
      `/api/v1/admin/candidatures/${candidatureId}/decision`,
      { statut, commentaire },
      { headers: this.authHeaders() }
    );
  }

  private authHeaders(): HttpHeaders {
    const token = this.auth.token() ||
      (typeof localStorage !== 'undefined' ? localStorage.getItem('medivet_token') : null);
    return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
  }

}
