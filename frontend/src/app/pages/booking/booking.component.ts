import { Component, OnInit, afterNextRender, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable, of } from 'rxjs';
import { shareReplay, tap, finalize, catchError } from 'rxjs/operators';
import { VetService } from '../../services/vet.service';
import { Vet, ConsultationType } from '../../models/vet.model';
import { Slot } from '../../models/slot.model';
import { AuthService } from '../../services/auth.service';
import { SearchService } from '../../services/search.service';
import { PetPassService } from '../../services/petpass.service';
import { Animal } from '../../models/animal.model';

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
  selectedPetId: number | null = null;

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
    private petPassService: PetPassService
  ) {
    effect(() => {
      this.searchService.query();
      this.applyFilter();
    });
    afterNextRender(() => this.loadVets());
  }

  ngOnInit(): void {
    this.buildCalendar();
    if (this.pets.length === 0 && !this.petsLoading) {
      this.petPassService.loadAnimals();
    }
  }

  // ── Load vets ─────────────────────────────────────────────────────────────

  loadVets(): void {
    this.loading = true;
    this.loadError = '';

    // Charge tous les vétérinaires depuis PostgreSQL et applique les filtres en direct
    this.vetService.getVets().subscribe({
      next: vets => {
        this.vets = vets;
        this.refreshCities();
        this.applyFilter();
        this.loading = false;
        if (!this.selectedVet || !vets.some(vet => vet.id === this.selectedVet?.id)) {
          this.selectedVet = this.filteredVets[0] ?? null;
        }
        // Load the selected vet's slots FIRST (priority) so they appear fast.
        if (this.selectedVet) this.loadSlots(this.selectedVet.id);
        // Prefetch the rest in the background (deduped, deferred).
        this.prefetchAllSlots();
      },
      error: (err) => {
        this.loading = false;
        this.vets = [];
        this.filteredVets = [];
        this.loadError = err.status === 0
          ? 'Impossible de joindre le serveur. Vérifiez que le backend est démarré.'
          : `Erreur ${err.status}: ${err.error?.message || 'Échec du chargement des vétérinaires.'}`;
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
      const searchableText = `${v.firstName} ${v.lastName} ${v.city ?? ''} ${v.clinicName} ${this.getSpecialtyLabel(v.consultationType)}`.toLowerCase();
      const matchSearch = !query || searchableText.includes(query);
      return matchType && matchCity && matchSearch;
    });
  }

  setFilter(value: ConsultationType | 'ALL'): void {
    this.activeFilter = value;
    this.applyFilter();
    if (!this.selectedVet || !this.filteredVets.some(v => v.id === this.selectedVet?.id)) {
      this.selectedVet = this.filteredVets[0] ?? null;
      if (this.selectedVet) {
        this.loadSlots(this.selectedVet.id);
      } else {
        this.slots = [];
      }
    }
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
    this.loadSlots(vet.id);
  }
loadSlots(vetId: number, forceRefresh = false): void {
  const dateKey = this.formatDateForApi(this.selectedDate);
  const cacheKey = `${vetId}-${dateKey}`;

  if (forceRefresh) {
    this.slotCache.delete(cacheKey);
    this.inFlight.delete(cacheKey);
  }

  this.slots = [];
  this.selectedSlot = null;
  this.slotsLoading = true;

  this.getSlotsFor(vetId, dateKey).subscribe({
    next: slots => {
      // Only apply to the view if this is still the selected vet.
      if (this.selectedVet?.id === vetId) {
        this.slots = slots;
        this.slotsLoading = false;
      }
    },
    error: () => {
      if (this.selectedVet?.id === vetId) {
        this.slots = [];
        this.slotsLoading = false;
      }
    }
  });
}

/**
 * Returns an Observable of available slots for the given vet + date.
 * Reuses a cached result or an already in-flight request so the same
 * vet+date is never fetched twice (e.g. prefetch right after loadSlots).
 */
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

  const req = this.vetService.getAvailableSlots(vetId, dateKey).pipe(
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
      if (vet.id === selectedId) continue; // already loaded / loading via loadSlots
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
    }
  }

 formatSlotTime(isoTime: string): string {
  const time = isoTime.includes('T') ? isoTime.split('T')[1].slice(0, 5) : isoTime.slice(0, 5);
  const [hourValue, minuteValue] = time.split(':').map(Number);
  if (!Number.isFinite(hourValue) || !Number.isFinite(minuteValue)) return isoTime;
  const hour = hourValue % 12 || 12;
  const period = hourValue >= 12 ? 'PM' : 'AM';
  return `${hour}:${String(minuteValue).padStart(2, '0')} ${period}`;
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
    if (!this.selectedVet || !this.selectedSlot || this.selectedPetId === null || this.bookingLoading) return;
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
      consultationType: this.selectedVet.consultationType
    }).subscribe({
      next: () => {
        this.bookingSuccess = true;
        this.bookingError = '';
        this.bookingLoading = false;
        this.selectedSlot = null;
        setTimeout(() => this.bookingSuccess = false, 4000);
        if (this.selectedVet) this.loadSlots(this.selectedVet.id, true);
      },
      error: err => {
        this.bookingLoading = false;
        this.bookingError = err.error?.message || 'Échec de la réservation. Veuillez réessayer.';
        setTimeout(() => this.bookingError = '', 4000);
      }
    });
  }

  goToConsultations(): void {
    this.router.navigate(['/pets'], { queryParams: { view: 'consultations' } });
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  getAvailabilityLabel(v: Vet): string {
    if (v.availability === 'today')    return 'Disponible aujourd\'hui';
    if (v.availability === 'tomorrow') return 'Disponible demain';
    return 'Disponible dans 2 jours';
  }

  getAvailabilityClass(v: Vet): string {
    if (v.availability === 'today')    return 'avail-today';
    if (v.availability === 'tomorrow') return 'avail-tomorrow';
    return 'avail-later';
  }

  getSpecialtyLabel(type: ConsultationType): string {
    const map: Record<ConsultationType, string> = {
      GENERAL: 'Vétérinaire généraliste', SURGERY: 'Chirurgien vétérinaire',
      DERMATOLOGY: 'Dermatologue',    CARDIOLOGY: 'Cardiologue',
      ORTHOPEDICS: 'Orthopédiste',      OPHTHALMOLOGY: 'Ophtalmologue',
      DENTISTRY: 'Dentiste',            EMERGENCY: 'Vétérinaire urgentiste'
    };
    return map[type] ?? type;
  }

  getStars(rating: number = 0): string[] {
    return Array(5).fill('').map((_, i) => i < Math.round(rating) ? '★' : '☆');
  }

  scrollToBooking(): void {
    document.getElementById('booking-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  goToHelp(): void {
    this.router.navigate(['/helpanimal']);
  }
}
