import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { User } from '../models/user.model';
import { AuthService } from './auth.service';

export interface AdminDashboardUser extends User {
  dateCreation?: string | null;
}

export interface AdminDashboardReport {
  id: number;
  species?: string | null;
  status?: string | null;
  createdAt?: string | null;
}

export interface AdminDashboardMission {
  id: number;
  title?: string | null;
  species?: string | null;
  status?: string | null;
  timeAgo?: string | null;
}

export interface AdminDashboardMissionEvent {
  id: number;
  title?: string | null;
  desc?: string | null;
  time?: string | null;
  occurredAt?: string | null;
}

export interface AdminDashboardAnnouncement {
  id: number;
  nom?: string | null;
  espece?: string | null;
  statut?: string | null;
  createdAt?: string | null;
}

export interface AdminDashboardAuditLog {
  id: number;
  action?: string | null;
  targetType?: string | null;
  targetId?: number | null;
  details?: string | null;
  createdAt?: string | null;
}

export interface ApiCollection<T> {
  items: T[];
  available: boolean;
}

export interface AdminNotificationStats {
  total: number;
  read: number;
  unread: number;
  available: boolean;
}

export interface AdminDashboardSnapshot {
  users: ApiCollection<AdminDashboardUser>;
  reports: ApiCollection<AdminDashboardReport>;
  missions: ApiCollection<AdminDashboardMission>;
  missionEvents: ApiCollection<AdminDashboardMissionEvent>;
  announcements: ApiCollection<AdminDashboardAnnouncement>;
  auditLogs: ApiCollection<AdminDashboardAuditLog>;
  notifications: AdminNotificationStats;
}

@Injectable({ providedIn: 'root' })
export class AdminDashboardService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  loadSnapshot(): Observable<AdminDashboardSnapshot> {
    return this.http.get<AdminDashboardSnapshot>('/api/v1/admin/overview', {
      headers: this.authHeaders()
    });
  }

  private authHeaders(): HttpHeaders {
    const token = this.auth.token() ||
      (typeof localStorage !== 'undefined' ? localStorage.getItem('medivet_token') : null);
    return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
  }

}
