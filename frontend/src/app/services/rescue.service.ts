import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AuthService } from './auth.service';
import { RescueMission, Responder, TimelineEvent } from '../pages/rescuecoordination/rescue-coordination.component';

export interface KpiStats {
  activeMissions: number;
  respondersAvailable: number;
  rescuedToday: number;
  avgResponseTime: string;
}

export interface MissionCreateRequest {
  title: string;
  location: string;
  priority: string;
  responderId: number | null;
  description: string;
  latitude: number;
  longitude: number;
  species: string;
}

@Injectable({
  providedIn: 'root'
})
export class RescueService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly baseUrl = '/api/v1/missions';

  private requestOptions() {
    const token = this.auth.token();
    return {
      headers: token
        ? new HttpHeaders({ Authorization: `Bearer ${token}` })
        : new HttpHeaders(),
    };
  }

  getMissions(): Observable<RescueMission[]> {
    return this.http.get<RescueMission[]>(this.baseUrl, this.requestOptions());
  }

  getKpis(): Observable<KpiStats> {
    return this.http.get<KpiStats>(`${this.baseUrl}/kpis`, this.requestOptions());
  }

  getResponders(): Observable<Responder[]> {
    return this.http.get<Responder[]>(`${this.baseUrl}/responders`, this.requestOptions());
  }

  getEvents(): Observable<TimelineEvent[]> {
    return this.http.get<TimelineEvent[]>(`${this.baseUrl}/events`, this.requestOptions());
  }

  createMission(mission: MissionCreateRequest): Observable<RescueMission> {
    return this.http.post<RescueMission>(this.baseUrl, mission, this.requestOptions());
  }

  assignMission(missionId: number, responderId: number): Observable<RescueMission> {
    return this.http.post<RescueMission>(
      `${this.baseUrl}/${missionId}/assign`,
      { responderId },
      this.requestOptions(),
    );
  }

  updateStatus(missionId: number, status: string): Observable<RescueMission> {
    return this.http.patch<RescueMission>(
      `${this.baseUrl}/${missionId}/status`,
      { status },
      this.requestOptions(),
    );
  }
}
