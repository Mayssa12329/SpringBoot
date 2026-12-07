import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';
import { Vet, ConsultationType, VetProfile } from '../models/vet.model';
import { Slot } from '../models/slot.model';
import { SlotRequest } from '../models/slot-request.model';
import { AppointmentRequest, AppointmentResponse, AppointmentModifyRequest } from '../models/appointment.model';
import { WaitingListEntry, WaitingListRequest } from '../models/waiting-list.model';
import { VetAvailability, VetAvailabilityRequest, VetException, VetExceptionRequest } from '../models/vet-availability.model';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class VetService {

  private readonly apiBase = '/api/v1';

  constructor(
    private http: HttpClient,
    private authService: AuthService
  ) {}

  private authHeaders(): HttpHeaders {
    const token = this.authService.token();
    return token
      ? new HttpHeaders({ Authorization: `Bearer ${token}` })
      : new HttpHeaders();
  }

  // ── Vets ──────────────────────────────────────────────────────────────────

  getVets(city?: string, consultationType?: ConsultationType): Observable<Vet[]> {
    let params = new HttpParams();
    if (city && city !== 'All Cities') params = params.set('city', city);
    if (consultationType)              params = params.set('consultationType', consultationType);
    return this.http.get<Vet[]>(`${this.apiBase}/vets`, {
      params,
      headers: this.authHeaders()
    });
  }

  getVet(id: number): Observable<Vet> {
    return this.http.get<Vet>(`${this.apiBase}/vets/${id}`, {
      headers: this.authHeaders()
    });
  }

  createVet(request: Partial<Vet>): Observable<Vet> {
    return this.http.post<Vet>(`${this.apiBase}/vets`, request, {
      headers: this.authHeaders()
    });
  }

  updateVet(id: number, request: Partial<Vet>): Observable<Vet> {
    return this.http.put<Vet>(`${this.apiBase}/vets/${id}`, request, {
      headers: this.authHeaders()
    });
  }

  /**
   * Profils des vétérinaires actifs depuis auth-service (PostgreSQL),
   * incluant leur avatar de profil (avatar_url). Accessible à tout utilisateur authentifié.
   */
  getVetProfiles(): Observable<VetProfile[]> {
    return this.http.get<VetProfile[]>('/api/utilisateurs/veterinaires', {
      headers: this.authHeaders()
    }).pipe(catchError(() => of([] as VetProfile[])));
  }

  /**
   * Charge tous les vétérinaires disponibles depuis vetbooking-service et auth-service (PostgreSQL),
   * dédupliqués par email afin que le sélecteur propose toujours l'ensemble des praticiens.
   */
  getAllAvailableVets(): Observable<Vet[]> {
    const headers = this.authHeaders();
    return forkJoin({
      bookingVets: this.http.get<Vet[]>(`${this.apiBase}/vets`, { headers }).pipe(catchError(() => of([]))),
      authVets: this.http.get<any[]>('/api/utilisateurs/veterinaires', { headers }).pipe(catchError(() => of([])))
    }).pipe(
      map(({ bookingVets, authVets }) => {
        const byEmail = new Map<string, Vet>();
        (bookingVets || []).forEach(v => {
          const emailKey = (v.email || `vet-${v.id}`).toLowerCase();
          byEmail.set(emailKey, { ...v, hasBookingProfile: true });
        });
        (authVets || []).forEach(u => {
          const emailKey = (u.email || `auth-${u.id}`).toLowerCase();
          const existing = byEmail.get(emailKey);
          const avatarUrl = this.normalizeAvatar(u.avatarUrl ?? u.avatar_url);
          if (existing) {
            byEmail.set(emailKey, {
              ...existing,
              avatarUrl: existing.avatarUrl || avatarUrl,
              phone: existing.phone || u.telephone || '',
              address: existing.address || u.adresse || ''
            });
            return;
          }
          byEmail.set(emailKey, {
            id: Number(u.id),
            firstName: u.prenom || '',
            lastName: u.nom || '',
            email: u.email || '',
            phone: u.telephone || '',
            clinicName: u.adresse || '',
            address: u.adresse || '',
            city: u.adresse || '',
            consultationType: undefined,
            active: true,
            hasBookingProfile: false,
            avatarUrl
          });
        });
        return Array.from(byEmail.values()).sort((a, b) =>
          `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`, 'fr')
        );
      })
    );
  }

  private normalizeAvatar(value?: string | null): string {
    if (!value) return '';
    const trimmed = value.trim();
    if (!trimmed) return '';
    if (/^(https?:)?\/\//i.test(trimmed) || trimmed.startsWith('data:') || trimmed.startsWith('/')) return trimmed;
    return '/' + trimmed.replace(/^\/+/, '');
  }
  // ── Slots ─────────────────────────────────────────────────────────────────

  getAvailableSlots(vetId: number, date: string): Observable<Slot[]> {
    const params = new HttpParams().set('date', date);
    return this.http.get<Slot[]>(`${this.apiBase}/vets/${vetId}/slots/available`, {
      params,
      headers: this.authHeaders()
    });
  }

  /** Returns ALL slots for a vet (AVAILABLE + BOOKED + BLOCKED) — US14. */
  getAllSlots(vetId: number): Observable<Slot[]> {
    return this.http.get<Slot[]>(`${this.apiBase}/vets/${vetId}/slots`, {
      headers: this.authHeaders()
    });
  }

  /** Creates a new slot for a vet — US14. */
  createSlot(vetId: number, request: SlotRequest): Observable<Slot> {
    return this.http.post<Slot>(`${this.apiBase}/vets/${vetId}/slots`, request, {
      headers: this.authHeaders()
    });
  }

  /** Blocks an AVAILABLE slot — US14 (returns 422 if BOOKED). */
  blockSlot(slotId: number): Observable<Slot> {
    return this.http.patch<Slot>(`${this.apiBase}/vets/slots/${slotId}/block`, {}, {
      headers: this.authHeaders()
    });
  }

  /** Re-opens a BLOCKED slot — US14. */
  openSlot(slotId: number): Observable<Slot> {
    return this.http.patch<Slot>(`${this.apiBase}/vets/slots/${slotId}/open`, {}, {
      headers: this.authHeaders()
    });
  }

  // ── Vet Availabilities (new) ─────────────────────────────────────────────

  /** Get recurring availabilities for a vet */
  getVetAvailabilities(vetId: number): Observable<VetAvailability[]> {
    return this.http.get<VetAvailability[]>(`${this.apiBase}/vets/${vetId}/availabilities`, {
      headers: this.authHeaders()
    });
  }

  /** Save/update recurring availabilities for a vet */
  saveVetAvailabilities(vetId: number, availabilities: VetAvailabilityRequest[]): Observable<VetAvailability[]> {
    return this.http.post<VetAvailability[]>(`${this.apiBase}/vets/${vetId}/availabilities`, availabilities, {
      headers: this.authHeaders()
    });
  }

  /** Delete a specific availability */
  deleteVetAvailability(vetId: number, availabilityId: number): Observable<void> {
    return this.http.delete<void>(`${this.apiBase}/vets/${vetId}/availabilities/${availabilityId}`, {
      headers: this.authHeaders()
    });
  }

  /** Add an exception (absence or special hours) */
  addVetException(vetId: number, exception: VetExceptionRequest): Observable<void> {
    return this.http.post<void>(`${this.apiBase}/vets/${vetId}/availabilities/exceptions`, exception, {
      headers: this.authHeaders()
    });
  }

  /** Get exceptions for a vet in a date range */
  getVetExceptions(vetId: number, fromDate: string, toDate: string): Observable<VetException[]> {
    const params = new HttpParams().set('fromDate', fromDate).set('toDate', toDate);
    return this.http.get<VetException[]>(`${this.apiBase}/vets/${vetId}/availabilities/exceptions`, {
      params,
      headers: this.authHeaders()
    });
  }

  /** Delete an exception */
  deleteVetException(vetId: number, exceptionId: number): Observable<void> {
    return this.http.delete<void>(`${this.apiBase}/vets/${vetId}/availabilities/exceptions/${exceptionId}`, {
      headers: this.authHeaders()
    });
  }

  /** Manually trigger slot generation */
  generateSlots(vetId: number, fromDate: string, toDate: string): Observable<{message: string}> {
    const params = new HttpParams().set('fromDate', fromDate).set('toDate', toDate);
    return this.http.post<{message: string}>(`${this.apiBase}/vets/${vetId}/availabilities/generate-slots`, {}, {
      params,
      headers: this.authHeaders()
    });
  }

  // ── Appointments ──────────────────────────────────────────────────────────

  bookAppointment(request: AppointmentRequest): Observable<AppointmentResponse> {
    return this.http.post<AppointmentResponse>(`${this.apiBase}/appointments`, request, {
      headers: this.authHeaders()
    });
  }

  /** Returns all appointments for an owner — US16. */
  getAppointmentsByOwner(ownerId: number): Observable<AppointmentResponse[]> {
    return this.http.get<AppointmentResponse[]>(`${this.apiBase}/appointments/owner/${ownerId}`, {
      headers: this.authHeaders()
    });
  }

  /** Returns all appointments for a vet — scénario Vétérinaire. */
  getAppointmentsByVet(vetId: number): Observable<AppointmentResponse[]> {
    return this.http.get<AppointmentResponse[]>(`${this.apiBase}/appointments/vet/${vetId}`, {
      headers: this.authHeaders()
    });
  }

  /** Returns a single appointment by id (details from PostgreSQL). */
  getAppointment(id: number): Observable<AppointmentResponse> {
    return this.http.get<AppointmentResponse>(`${this.apiBase}/appointments/${id}`, {
      headers: this.authHeaders()
    });
  }

  /** Modify an appointment (reschedule or notes update) — US16. Triggers US17 notification. */
  modifyAppointment(id: number, request: AppointmentModifyRequest): Observable<AppointmentResponse> {
    return this.http.patch<AppointmentResponse>(`${this.apiBase}/appointments/${id}`, request, {
      headers: this.authHeaders()
    });
  }

  /** Cancel an appointment — US16. Triggers US17 notification + RM08 waiting list. */
  cancelAppointment(id: number): Observable<AppointmentResponse> {
    return this.http.patch<AppointmentResponse>(`${this.apiBase}/appointments/${id}/cancel`, {}, {
      headers: this.authHeaders()
    });
  }

  rejectAppointment(id: number, reason?: string): Observable<AppointmentResponse> {
    return this.http.patch<AppointmentResponse>(`${this.apiBase}/appointments/${id}/reject`, { reason: reason || '' }, {
      headers: this.authHeaders()
    });
  }

  confirmAppointment(id: number): Observable<AppointmentResponse> {
    return this.http.patch<AppointmentResponse>(`${this.apiBase}/appointments/${id}/confirm`, {}, {
      headers: this.authHeaders()
    });
  }

  /** Complete a confirmed appointment and record visit in PetPass. */
  completeAppointment(id: number): Observable<AppointmentResponse> {
    return this.http.patch<AppointmentResponse>(`${this.apiBase}/appointments/${id}/complete`, {}, {
      headers: this.authHeaders()
    });
  }

  // ── Waiting List (US18) ───────────────────────────────────────────────────

  /** Join the waiting list for a BOOKED slot — US18 (RM08 FIFO). */
  joinWaitingList(request: WaitingListRequest): Observable<WaitingListEntry> {
    return this.http.post<WaitingListEntry>(`${this.apiBase}/waiting-list`, request, {
      headers: this.authHeaders()
    });
  }

  /** Get all waiting-list entries for an owner — US18. */
  getWaitingListByOwner(ownerId: number): Observable<WaitingListEntry[]> {
    return this.http.get<WaitingListEntry[]>(`${this.apiBase}/waiting-list/owner/${ownerId}`, {
      headers: this.authHeaders()
    });
  }

  /**
   * Accept a slot offer — US18.
   * Triggers real appointment creation + slot BOOKED + US17 notification (RM08).
   */
  acceptWaitingListOffer(entryId: number): Observable<WaitingListEntry> {
    return this.http.patch<WaitingListEntry>(`${this.apiBase}/waiting-list/${entryId}/accept`, {}, {
      headers: this.authHeaders()
    });
  }

  /** Cancel a waiting-list entry — US18. */
  cancelWaitingListEntry(entryId: number): Observable<WaitingListEntry> {
    return this.http.patch<WaitingListEntry>(`${this.apiBase}/waiting-list/${entryId}/cancel`, {}, {
      headers: this.authHeaders()
    });
  }
}
