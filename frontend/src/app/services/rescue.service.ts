import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, of } from 'rxjs';
import { RescueMission, Responder, TimelineEvent } from '../pages/rescuecoordination/rescue-coordination.component';

export interface KpiStats {
  activeMissions: number;
  respondersAvailable: number;
  rescuedToday: number;
  avgResponseTime: string;
}

@Injectable({
  providedIn: 'root'
})
export class RescueService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/missions';

  getMissions(): Observable<RescueMission[]> {
    return this.http.get<RescueMission[]>(this.baseUrl).pipe(
      catchError(err => {
        console.warn('Erreur chargement missions PostgreSQL:', err);
        return of([]);
      })
    );
  }

  getKpis(): Observable<KpiStats> {
    return this.http.get<KpiStats>(`${this.baseUrl}/kpis`).pipe(
      catchError(() => of({ activeMissions: 0, respondersAvailable: 0, rescuedToday: 0, avgResponseTime: '--' }))
    );
  }

  getResponders(): Observable<Responder[]> {
    return this.http.get<Responder[]>(`${this.baseUrl}/responders`).pipe(
      catchError(() => of([]))
    );
  }

  getEvents(): Observable<TimelineEvent[]> {
    return this.http.get<TimelineEvent[]>(`${this.baseUrl}/events`).pipe(
      catchError(() => of([]))
    );
  }

  createMission(mission: any): Observable<RescueMission> {
    return this.http.post<RescueMission>(this.baseUrl, mission);
  }

  assignMission(missionId: number, responderId: number): Observable<RescueMission> {
    return this.http.post<RescueMission>(`${this.baseUrl}/${missionId}/assign`, { responderId });
  }

  updateStatus(missionId: number, status: string): Observable<RescueMission> {
    return this.http.patch<RescueMission>(`${this.baseUrl}/${missionId}/status`, { status });
  }
}
