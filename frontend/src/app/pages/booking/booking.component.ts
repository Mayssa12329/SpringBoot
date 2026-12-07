import { Component, OnInit, afterNextRender, effect, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable, of, forkJoin } from 'rxjs';
import { shareReplay, tap, finalize, catchError, map } from 'rxjs/operators';
import { VetService } from '../../services/vet.service';
import { Vet, ConsultationType } from '../../models/vet.model';
import { Slot } from '../../models/slot.model';
import { AppointmentResponse } from '../../models/appointment.model';
import { WaitingListEntry } from '../../models/waiting-list.model';
import { AuthService } from '../../services/auth.service';
import { SearchService } from '../../services/search.service';
import { PetPassService } from '../../services/petpass.service';
import { Animal } from '../../models/animal.model';
import { formatSpeciesLabel } from '../../utils/display-labels';

interface CalendarDay {
  date: Date;
  day: number;
  isToday: boolean;
  isSelected: boolean;
  isCurrentMonth: boolean;
  isPast: boolean;
}

@Component({
  selector: 'app-booking',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './booking.component.html',
  styleUrls: ['./booking.component.scss']
})
export class BookingComponent implements OnInit {
  readonly speciesLabel = formatSpeciesLabel;

  // ── Data ─────────────────────────────────────────────────────────────────
  vets: Vet[] = [];
  filteredVets: Vet[] = [];
  slots: Slot[] = [];
  loading = true;
  loadError = '';
  bookingSuccess = false;
  bookingError = '';
  bookingLoading = false;
  slotsLoading = false;

  /**
   * Client-side cache of available slots keyed by `${vetId}-${date}`.
   * Pre-fetched for every visible vet so clicking a vet shows its
   * availability instantly instead of waiting for a network round-trip.
   */
  private slotCache = new Map<string, Slot[]>();
  private vetAllSlots = new Map<number, Slot[]>();

  /**
   * In-flight slot requests keyed by `${vetId}-${date}`.
   * Guarantees the same vet+date is never requested twice at the same time
   * (e.g. when prefetch runs right after the selected-vet request).
   */
  private inFlight = new Map<string, Observable<Slot[]>>();

  // ── Filters ───────────────────────────────────────────────────────────────
  activeFilter: ConsultationType | 'ALL' = 'ALL';
  selectedCity = 'All Cities';

  /**
   * All 8 consultation types matching the backend ConsultationType enum (US13).
   * Values are sent as-is to GET /api/v1/vets?consultationType=<VALUE>.
   */
  filters: { label: string; value: ConsultationType | 'ALL'; icon: string }[] = [
    { label: 'All',          value: 'ALL',          icon: '⊞'  },
    { label: 'General',      value: 'GENERAL',      icon: '🩺' },
    { label: 'Surgery',      value: 'SURGERY',      icon: '🔪' },
    { label: 'Dermatology',  value: 'DERMATOLOGY',  icon: '🔬' },
    { label: 'Cardiology',   value: 'CARDIOLOGY',   icon: '❤️' },
    { label: 'Orthopedics',  value: 'ORTHOPEDICS',  icon: '🦴' },
    { label: 'Ophthalmology',value: 'OPHTHALMOLOGY',icon: '👁️' },
    { label: 'Dentistry',    value: 'DENTISTRY',    icon: '🦷' },
    { label: 'Emergency',    value: 'EMERGENCY',    icon: '🚨' },
  ];

  /**
   * Cities are built dynamically from the loaded vets so the dropdown always
   * matches the real data. "All Cities" is kept as the first option and returns
   * every vet directly (no city filter sent to the API).
   */
  cities: string[] = ['All Cities'];

  // ── Selection ─────────────────────────────────────────────────────────────
  selectedVet: Vet | null = null;
  selectedDate: Date = new Date(new Date().setHours(0, 0, 0, 0));
  selectedSlot: Slot | null = null;
  selectedFullSlot: Slot | null = null;
  selectedPetId: number | null = null;
  myAppointments: AppointmentResponse[] = [];
  myWaitingList: WaitingListEntry[] = [];
  waitingListLoading = false;
  waitingListSuccess = '';
  editingAppt: AppointmentResponse | null = null;
  modifyDate = new Date().toISOString().slice(0, 10);
  modifySlots: Slot[] = [];
  modifySlotId: number | null = null;
  modifyNotes = '';
  modifySaving = false;

  get pets(): Animal[] {
    return this.petPassService.animals();
  }

  get petsLoading(): boolean {
    return this.petPassService.isLoading();
  }

  // ── Calendar ──────────────────────────────────────────────────────────────
  currentMonth: Date = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  calendarDays: CalendarDay[] = [];
  weekDays = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

  get monthLabel(): string {
    return this.currentMonth.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  }

  constructor(
    private vetService: VetService,
    private authService: AuthService,
    private router: Router,
    private searchService: SearchService,
    private petPassService: PetPassService,
    private cdr: ChangeDetectorRef
  ) {
    effect(() => {
      this.searchService.query();
      this.applyFilter();
    });
    afterNextRender(() => {
      this.loadVets();
      this.loadOwnerActivity();
    });
  }

  ngOnInit(): void {
    this.buildCalendar();
    if (this.pets.length === 0 && !this.petsLoading) {
      this.petPassService.loadAnimals();
    }
  }

  loadOwnerActivity(): void {
    const user = this.authService.currentUser();
    if (!user?.id) return;
    forkJoin({
      appts: this.vetService.getAppointmentsByOwner(user.id).pipe(catchError(() => of([]))),
      waiting: this.vetService.getWaitingListByOwner(user.id).pipe(catchError(() => of([])))
    }).subscribe(({ appts, waiting }) => {
      this.myAppointments = (appts || []).filter(a => a.status === 'CONFIRMED' || a.status === 'PENDING');
      this.myWaitingList = waiting || [];
      this.cdr.detectChanges();
    });
  }

  // ── Load vets ─────────────────────────────────────────────────────────────

  loadVets(consultationType?: ConsultationType): void {
    this.loading = true;
    this.loadError = '';

    const vets$ = consultationType
      ? forkJoin({
          bookingVets: this.vetService.getVets(undefined, consultationType).pipe(catchError(() => of([] as Vet[]))),
          profiles: this.vetService.getVetProfiles()
        }).pipe(
          map(({ bookingVets, profiles }) => {
            const profileByEmail = new Map((profiles || []).map(p => [(p.email || '').toLowerCase(), p]));
            return (bookingVets || []).map(v => {
              const p = profileByEmail.get((v.email || '').toLowerCase());
              const avatarUrl = this.normalizeAvatar(p?.avatarUrl || v.avatarUrl);
              return { ...v, hasBookingProfile: true, avatarUrl: avatarUrl || v.avatarUrl };
            });
          })
        )
      : this.vetService.getAllAvailableVets();

    vets$.subscribe({
      next: vets => {
        this.vets = vets;
        this.refreshCities();
        this.applyFilter();
        this.loading = false;
        if (!this.selectedVet || !vets.some(vet => vet.id === this.selectedVet?.id && vet.email === this.selectedVet?.email)) {
          this.selectedVet = this.filteredVets.find(v => v.hasBookingProfile !== false) ?? this.filteredVets[0] ?? null;
        }
        if (this.selectedVet && this.selectedVet.hasBookingProfile !== false) {
          this.loadSlots(this.selectedVet.id);
        } else {
          this.slots = [];
          this.slotsLoading = false;
        }
        this.prefetchAllSlots();
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.loading = false;
        this.vets = [];
        this.filteredVets = [];
        this.loadError = err.status === 0
          ? 'Impossible de joindre le serveur. Vérifiez que le backend est démarré.'
          : `Erreur ${err.status}: ${err.error?.message || 'Échec du chargement des vétérinaires.'}`;
        this.cdr.detectChanges();
      }
    });
  }

  /** Rebuild the city dropdown from the currently loaded vets. */
  private refreshCities(): void {
    const uniqueCities = Array.from(
      new Set(this.vets.map(v => v.city).filter((c): c is string => !!c))
    ).sort();
    this.cities = ['All Cities', ...uniqueCities];
    // Reset to "All Cities" if the previously selected city is no longer available.
    if (this.selectedCity !== 'All Cities' && !this.cities.includes(this.selectedCity)) {
      this.selectedCity = 'All Cities';
    }
  }

  applyFilter(): void {
    const query = this.searchService.query().trim().toLowerCase();
    this.filteredVets = this.vets.filter(v => {
      const matchType = this.activeFilter === 'ALL' || v.consultationType === this.activeFilter;
      const matchCity = !this.selectedCity || this.selectedCity === 'All Cities' || v.city === this.selectedCity;
      const searchableText = `${v.firstName} ${v.lastName} ${v.city ?? ''} ${v.clinicName ?? ''} ${this.getSpecialtyLabel(v.consultationType)}`.toLowerCase();
      const matchSearch = !query || searchableText.includes(query);
      return matchType && matchCity && matchSearch;
    });
  }

  setFilter(value: ConsultationType | 'ALL'): void {
    this.activeFilter = value;
    this.loadVets(value === 'ALL' ? undefined : value);
  }

setCity(city: string): void {
  this.selectedCity = city;
  // Vets are already loaded with no city filter; just reapply the client-side filter.
  this.applyFilter();
}

  // ── Vet selection + slot loading ──────────────────────────────────────────

  selectVet(vet: Vet): void {
    this.selectedVet = vet;
    this.selectedSlot = null;
    this.selectedFullSlot = null;
    if (vet.hasBookingProfile === false) {
      this.slots = [];
      this.slotsLoading = false;
      this.cdr.detectChanges();
      return;
    }
    this.loadSlots(vet.id);
  }
loadSlots(vetId: number, forceRefresh = false): void {
  const vet = this.vets.find(v => v.id === vetId && v.hasBookingProfile !== false);
  if (!vet && this.selectedVet?.hasBookingProfile === false) {
    this.slots = [];
    this.selectedSlot = null;
    this.selectedFullSlot = null;
    this.slotsLoading = false;
    return;
  }
  const dateKey = this.formatDateForApi(this.selectedDate);
  const cacheKey = `${vetId}-${dateKey}`;

  if (forceRefresh) {
    this.slotCache.delete(cacheKey);
    this.inFlight.delete(cacheKey);
  }

  this.slots = [];
  this.selectedSlot = null;
  this.selectedFullSlot = null;
  this.slotsLoading = true;

  this.getSlotsFor(vetId, dateKey).subscribe({
    next: slots => {
      if (this.selectedVet?.id === vetId) {
        this.slots = slots;
        this.slotsLoading = false;
        this.cdr.detectChanges();
      }
    },
    error: () => {
      if (this.selectedVet?.id === vetId) {
        this.slots = [];
        this.slotsLoading = false;
        this.cdr.detectChanges();
      }
    }
  });
}

private getSlotsFor(vetId: number, dateKey: string): Observable<Slot[]> {
  const cacheKey = `${vetId}-${dateKey}`;

  const cached = this.slotCache.get(cacheKey);
  if (cached !== undefined) {
    return of(cached);
  }

  const inflight = this.inFlight.get(cacheKey);
  if (inflight) {
    return inflight;
  }

  const req = forkJoin({
    avail: this.vetService.getAvailableSlots(vetId, dateKey).pipe(catchError(() => of([] as Slot[]))),
    all: this.vetService.getAllSlots(vetId).pipe(catchError(() => of([] as Slot[])))
  }).pipe(
    map(({ avail, all }) => {
      this.vetAllSlots.set(vetId, all || []);
      const byId = new Map<number, Slot>();
      for (const s of (all || [])) {
        if ((s.startTime || '').startsWith(dateKey) && (s.status === 'AVAILABLE' || s.status === 'BOOKED')) {
          byId.set(s.id, s);
        }
      }
      // Source principale pour le propri?taire: les slots AVAILABLE r?els en DB.
      for (const s of (avail || [])) {
        if ((s.startTime || '').startsWith(dateKey)) byId.set(s.id, s);
      }
      const slots = Array.from(byId.values())
        .filter(s => (s.startTime || '').startsWith(dateKey))
        .sort((a, b) => {
          const t = (a.startTime || '').localeCompare(b.startTime || '');
          if (t !== 0) return t;
          const da = new Date(a.endTime).getTime() - new Date(a.startTime).getTime();
          const db = new Date(b.endTime).getTime() - new Date(b.startTime).getTime();
          return da - db; // pr?f?rer le cr?neau le plus pr?cis
        });
      const byStart = new Map<string, Slot>();
      for (const s of slots) {
        const key = (s.startTime || '').slice(0, 16);
        if (!byStart.has(key)) byStart.set(key, s);
      }
      return Array.from(byStart.values());
    }),
    shareReplay(1),
    tap(slots => this.slotCache.set(cacheKey, slots)),
    catchError(() => {
      this.slotCache.set(cacheKey, []);
      return of([]);
    }),
    finalize(() => this.inFlight.delete(cacheKey))
  );
  this.inFlight.set(cacheKey, req);
  return req;
}

/**
 * Pre-fetch available slots for every vet (except the currently selected
 * one, which is handled by loadSlots) on the selected date so switching vets
 * is instant. The batch is deferred by a short delay so the selected vet's
 * priority request reaches the network first and isn't throttled by the
 * background requests.
 */
private prefetchAllSlots(): void {
  const dateKey = this.formatDateForApi(this.selectedDate);
  const selectedId = this.selectedVet?.id;

  setTimeout(() => {
    for (const vet of this.vets) {
      if (vet.id === selectedId || vet.hasBookingProfile === false) continue; // already loaded / no VetBooking profile
      this.getSlotsFor(vet.id, dateKey).subscribe();
    }
  }, 50);
}
formatDateForApi(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}
  selectSlot(slot: Slot): void {
    if (slot.status === 'AVAILABLE') {
      this.selectedSlot = slot;
      this.selectedFullSlot = null;
    } else if (slot.status === 'BOOKED') {
      this.selectedFullSlot = slot;
      this.selectedSlot = null;
    }
    this.cdr.detectChanges();
  }

 formatSlotTime(isoTime: string, endIsoTime?: string): string {
  const fmt = (v: string) => {
    const time = v.includes('T') ? v.split('T')[1].slice(0, 5) : v.slice(0, 5);
    const [hourValue, minuteValue] = time.split(':').map(Number);
    if (!Number.isFinite(hourValue) || !Number.isFinite(minuteValue)) return time;
    return `${String(hourValue).padStart(2, '0')}:${String(minuteValue).padStart(2, '0')}`;
  };
  const start = fmt(isoTime);
  if (!endIsoTime) return start;
  return `${start} - ${fmt(endIsoTime)}`;
}
  // ── Calendar ──────────────────────────────────────────────────────────────

  buildCalendar(): void {
    const year  = this.currentMonth.getFullYear();
    const month = this.currentMonth.getMonth();
    const today = new Date();

    const firstDay = new Date(year, month, 1);
    // Monday=0, shift Sunday to position 6
    let startOffset = firstDay.getDay() - 1;
    if (startOffset < 0) startOffset = 6;

    const days: CalendarDay[] = [];

    // Padding days from previous month
    for (let i = startOffset; i > 0; i--) {
      const d = new Date(year, month, 1 - i);
      days.push(this.makeDay(d, false, today));
    }

    // Current month days
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    for (let d = 1; d <= daysInMonth; d++) {
      days.push(this.makeDay(new Date(year, month, d), true, today));
    }

    // Padding to complete last row (max 42 cells)
    let next = 1;
    while (days.length < 42) {
      days.push(this.makeDay(new Date(year, month + 1, next++), false, today));
    }

    this.calendarDays = days;
  }

  private makeDay(date: Date, isCurrentMonth: boolean, today: Date): CalendarDay {
    const dateOnly = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const todayOnly = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    return {
      date,
      day: date.getDate(),
      isToday: this.isSameDay(date, today),
      isSelected: this.isSameDay(date, this.selectedDate),
      isCurrentMonth,
      isPast: dateOnly < todayOnly
    };
  }

selectDay(day: CalendarDay): void {
  if (!day.isCurrentMonth || day.isPast) return;

  this.selectedDate = day.date;
  this.selectedSlot = null;

  this.calendarDays.forEach(d =>
    d.isSelected = this.isSameDay(d.date, day.date)
  );

  // Load the selected vet's slots FIRST so they appear as fast as possible.
  if (this.selectedVet) {
    this.loadSlots(this.selectedVet.id);
  }
  // Prefetch the other vets in the background (deduped + deferred).
  this.prefetchAllSlots();
}

  prevMonth(): void {
    this.currentMonth = new Date(
      this.currentMonth.getFullYear(),
      this.currentMonth.getMonth() - 1, 1
    );
    this.updateDateForDisplayedMonth();
    this.buildCalendar();
  }

  nextMonth(): void {
    this.currentMonth = new Date(
      this.currentMonth.getFullYear(),
      this.currentMonth.getMonth() + 1, 1
    );
    this.updateDateForDisplayedMonth();
    this.buildCalendar();
  }

  private updateDateForDisplayedMonth(): void {
    const now = new Date();
    const isCurrentMonth =
      this.currentMonth.getFullYear() === now.getFullYear() &&
      this.currentMonth.getMonth() === now.getMonth();
    this.selectedDate = isCurrentMonth
      ? new Date(now.getFullYear(), now.getMonth(), now.getDate())
      : new Date(this.currentMonth.getFullYear(), this.currentMonth.getMonth(), 1);
    if (this.selectedVet) this.loadSlots(this.selectedVet.id);
    this.prefetchAllSlots();
  }

  private isSameDay(a: Date, b: Date): boolean {
    return a.getFullYear() === b.getFullYear() &&
           a.getMonth()    === b.getMonth()    &&
           a.getDate()     === b.getDate();
  }

  // ── Book ──────────────────────────────────────────────────────────────────

  confirmBooking(): void {
    if (!this.selectedVet || this.selectedVet.hasBookingProfile === false || !this.selectedVet.consultationType || !this.selectedSlot || this.selectedPetId === null || this.bookingLoading) return;
    const user = this.authService.currentUser();
    if (!user) {
      this.bookingError = 'Veuillez vous reconnecter avant de confirmer votre rendez-vous.';
      setTimeout(() => this.bookingError = '', 4000);
      return;
    }

    this.bookingLoading = true;
    this.bookingError = '';
    this.vetService.bookAppointment({
      slotId: this.selectedSlot.id,
      ownerId: user.id,
      petId: this.selectedPetId,
      consultationType: this.selectedVet.consultationType,
      notes: ''
    }).subscribe({
      next: () => {
        this.bookingSuccess = true;
        this.bookingError = '';
        this.bookingLoading = false;
        this.selectedSlot = null;
        this.selectedFullSlot = null;
        if (this.selectedVet) this.loadSlots(this.selectedVet.id, true);
        this.loadOwnerActivity();
        this.cdr.detectChanges();
        setTimeout(() => { this.bookingSuccess = false; this.cdr.detectChanges(); }, 4000);
      },
      error: err => {
        this.bookingLoading = false;
        this.bookingError = err.error?.message || 'Échec de la réservation. Veuillez réessayer.';
        this.cdr.detectChanges();
        setTimeout(() => { this.bookingError = ''; this.cdr.detectChanges(); }, 4000);
      }
    });
  }

  joinSelectedWaitingList(): void {
    if (!this.selectedVet || this.selectedVet.hasBookingProfile === false || !this.selectedVet.consultationType || !this.selectedFullSlot || this.waitingListLoading) return;
    const user = this.authService.currentUser();
    if (!user) return;
    this.waitingListLoading = true;
    this.bookingError = '';
    this.cdr.detectChanges();

    this.vetService.joinWaitingList({
      slotId: this.selectedFullSlot.id,
      ownerId: user.id,
      petId: this.selectedPetId ?? undefined,
      consultationType: this.selectedVet.consultationType
    }).subscribe({
      next: () => {
        this.waitingListLoading = false;
        this.selectedFullSlot = null;
        this.waitingListSuccess = 'Inscription à la liste d’attente confirmée.';
        this.loadOwnerActivity();
        this.cdr.detectChanges();
        setTimeout(() => { this.waitingListSuccess = ''; this.cdr.detectChanges(); }, 4000);
      },
      error: () => {
        this.waitingListLoading = false;
        this.bookingError = 'Inscription impossible. Réessayez.';
        this.cdr.detectChanges();
        setTimeout(() => { this.bookingError = ''; this.cdr.detectChanges(); }, 4000);
      }
    });
  }

  acceptWaitingOffer(entry: WaitingListEntry): void {
    this.vetService.acceptWaitingListOffer(entry.id).subscribe({
      next: () => {
        this.waitingListSuccess = 'Rendez-vous confirmé.';
        this.loadOwnerActivity();
        if (this.selectedVet) this.loadSlots(this.selectedVet.id, true);
        this.cdr.detectChanges();
        setTimeout(() => { this.waitingListSuccess = ''; this.cdr.detectChanges(); }, 4000);
      },
      error: () => {
        this.bookingError = 'Offre expirée ou indisponible.';
        this.cdr.detectChanges();
      }
    });
  }

  cancelWaitingEntry(entry: WaitingListEntry): void {
    this.vetService.cancelWaitingListEntry(entry.id).subscribe({
      next: () => {
        this.loadOwnerActivity();
        this.cdr.detectChanges();
      },
      error: () => {
        this.bookingError = 'Annulation impossible. Réessayez.';
        this.cdr.detectChanges();
      }
    });
  }

  openModifyAppt(appt: AppointmentResponse): void {
    this.editingAppt = appt;
    this.modifyDate = (appt.slotStartTime || '').slice(0, 10) || this.formatDateForApi(new Date());
    this.modifySlotId = null;
    this.modifyNotes = appt.notes || '';
    this.loadModifyApptSlots();
  }

  loadModifyApptSlots(): void {
    if (!this.editingAppt || !this.modifyDate) return;
    const currentSlotId = this.editingAppt.slotId;
    this.vetService.getAvailableSlots(this.editingAppt.vetId, this.modifyDate).subscribe({
      next: slots => {
        this.modifySlots = (slots || []).filter(s => s.id !== currentSlotId && s.status === 'AVAILABLE');
        this.cdr.detectChanges();
      },
      error: () => {
        this.modifySlots = [];
        this.cdr.detectChanges();
      }
    });
  }

  saveModifiedAppt(): void {
    if (!this.editingAppt || this.modifySaving) return;
    this.modifySaving = true;
    const payload: { newSlotId?: number; notes?: string } = { notes: this.modifyNotes };
    if (this.modifySlotId != null) payload.newSlotId = this.modifySlotId;
    this.vetService.modifyAppointment(this.editingAppt.id, payload).subscribe({
      next: () => {
        this.modifySaving = false;
        this.editingAppt = null;
        this.waitingListSuccess = 'Rendez-vous modifié.';
        this.loadOwnerActivity();
        if (this.selectedVet) this.loadSlots(this.selectedVet.id, true);
        this.cdr.detectChanges();
        setTimeout(() => { this.waitingListSuccess = ''; this.cdr.detectChanges(); }, 4000);
      },
      error: () => {
        this.modifySaving = false;
        this.bookingError = 'Modification impossible. Réessayez.';
        this.cdr.detectChanges();
      }
    });
  }

  cancelOwnerAppt(appt: AppointmentResponse): void {
    this.vetService.cancelAppointment(appt.id).subscribe({
      next: () => {
        this.waitingListSuccess = 'Rendez-vous annulé.';
        this.loadOwnerActivity();
        if (this.selectedVet) this.loadSlots(this.selectedVet.id, true);
        this.cdr.detectChanges();
        setTimeout(() => { this.waitingListSuccess = ''; this.cdr.detectChanges(); }, 4000);
      },
      error: () => {
        this.bookingError = 'Annulation impossible. Réessayez.';
        this.cdr.detectChanges();
      }
    });
  }

  goToConsultations(): void {
    this.router.navigate(['/pets'], { queryParams: { view: 'consultations' } });
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  waitingListStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      WAITING: 'En attente',
      OFFERED: 'Créneau proposé',
      ACCEPTED: 'Accepté',
      EXPIRED: 'Expiré',
      CANCELLED: 'Annulé'
    };
    return labels[(status || '').toUpperCase()] || 'En attente';
  }

  hasAvailableToday(v: Vet): boolean {
    if (v.hasBookingProfile === false) return false;
    const allSlots = this.vetAllSlots.get(v.id);
    if (!allSlots) return false;
    const todayStr = this.formatDateForApi(new Date());
    const now = Date.now();
    return allSlots.some(s => s.status === 'AVAILABLE' && (s.startTime || '').startsWith(todayStr) && new Date(s.startTime).getTime() >= now);
  }

  getAvailabilityLabel(v: Vet): string {
    if (v.hasBookingProfile === false) return 'Agenda non configuré';
    const allSlots = this.vetAllSlots.get(v.id);
    if (!allSlots) return 'Vérification des créneaux…';

    const now = new Date();
    const todayStr = this.formatDateForApi(now);
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const tomorrowStr = this.formatDateForApi(tomorrow);

    const available = allSlots.filter(s => s.status === 'AVAILABLE' && new Date(s.startTime).getTime() >= now.getTime());
    if (available.some(s => (s.startTime || '').startsWith(todayStr))) return 'Disponible aujourd\'hui';
    if (available.some(s => (s.startTime || '').startsWith(tomorrowStr))) return 'Disponible demain';
    if (available.length > 0) return `${available.length} créneau(x) disponible(s)`;
    return 'Aucun créneau disponible';
  }

  getAvailabilityClass(v: Vet): string {
    if (v.hasBookingProfile === false) return 'avail-unconfigured';
    const allSlots = this.vetAllSlots.get(v.id);
    if (!allSlots) return 'avail-later';

    const now = new Date();
    const todayStr = this.formatDateForApi(now);
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const tomorrowStr = this.formatDateForApi(tomorrow);

    const available = allSlots.filter(s => s.status === 'AVAILABLE' && new Date(s.startTime).getTime() >= now.getTime());
    if (available.some(s => (s.startTime || '').startsWith(todayStr))) return 'avail-today';
    if (available.some(s => (s.startTime || '').startsWith(tomorrowStr))) return 'avail-tomorrow';
    if (available.length > 0) return 'avail-later';
    return 'avail-unconfigured';
  }

  getSpecialtyLabel(type?: ConsultationType | null): string {
    if (!type) return 'Profil vétérinaire (agenda non activé)';
    const map: Record<ConsultationType, string> = {
      GENERAL: 'Vétérinaire généraliste', SURGERY: 'Chirurgien vétérinaire',
      DERMATOLOGY: 'Dermatologue',    CARDIOLOGY: 'Cardiologue',
      ORTHOPEDICS: 'Orthopédiste',      OPHTHALMOLOGY: 'Ophtalmologue',
      DENTISTRY: 'Dentiste',            EMERGENCY: 'Vétérinaire urgentiste'
    };
    return map[type] ?? type;
  }

  private normalizeAvatar(value?: string | null): string {
    if (!value) return '';
    const trimmed = value.trim();
    if (!trimmed) return '';
    if (/^(https?:)?\/\//i.test(trimmed) || trimmed.startsWith('data:') || trimmed.startsWith('/')) return trimmed;
    return '/' + trimmed.replace(/^\/+/, '');
  }

  scrollToBooking(): void {
    document.getElementById('booking-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  goToHelp(): void {
    this.router.navigate(['/helpanimal']);
  }
}
