import { Component, OnInit, computed, inject, signal, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { catchError, forkJoin, of } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { VetService } from '../../services/vet.service';
import { ToastService } from '../../components/ui/toast/toast.service';
import { VetAvailability, VetAvailabilityRequest, DayOfWeek } from '../../models/vet-availability.model';
import { AppointmentResponse } from '../../models/appointment.model';
import { Slot } from '../../models/slot.model';

interface ScheduleEvent {
  id: number;
  petName: string;
  reason: string;
  dayIndex: number; // 0 = Lun .. 6 = Dim
  startHour: number; // 8 .. 17
  durationHours: number;
  timeLabel: string;
  dateLabel: string;
  status: string;
  theme: 'mint' | 'blue' | 'indigo';
}

interface SlotOption {
  value: string;
  label: string;
  start: string;
  end: string;
}

interface DayAvailability {
  dayIndex: number; // 0 = Lundi .. 6 = Dimanche
  label: string;
  enabled: boolean;
  selectedSlots: string[]; // ex: ['08:00-09:00', ...]
}

interface WeekDayCol {
  index: number;
  shortLabel: string;
  dayNum: number;
  isoDate: string;
  isToday: boolean;
}

@Component({
  selector: 'app-vet-schedule',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="schedule-page">

      <!-- ══════════════ 1. HERO BANNER ══════════════ -->
      <section class="schedule-hero">
        <div class="hero-waves" aria-hidden="true">
          <svg viewBox="0 0 1200 180" preserveAspectRatio="none">
            <path d="M0,0 L1200,0 L1200,180 L0,180 Z" fill="url(#schedGrad)" />
            <path d="M520,180 C660,115 790,70 960,85 C1070,95 1140,120 1200,110 L1200,180 Z" fill="#9de6c6" opacity="0.5"/>
            <path d="M680,180 C820,135 940,105 1090,120 C1145,126 1180,140 1200,140 L1200,180 Z" fill="#75dab1" opacity="0.4"/>
            <defs>
              <linearGradient id="schedGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#e8faf1"/>
                <stop offset="45%" stop-color="#d4f6e7"/>
                <stop offset="100%" stop-color="#bcefd8"/>
              </linearGradient>
            </defs>
          </svg>
        </div>

        <!-- Paws & Heart Deco -->
        <div class="hero-paw paw-mid" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="#10b981"><path d="M12 10.5c-1.8 0-3.3 1.5-3.3 3.8 0 2.3 1.5 4.2 3.3 4.2s3.3-1.9 3.3-4.2c0-2.3-1.5-3.8-3.3-3.8zM7 9.5C5.9 9.5 5 10.4 5 11.5S5.9 13.5 7 13.5s2-.9 2-2S8.1 9.5 7 9.5zm10 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zM4.5 14C3.7 14 3 14.7 3 15.5S3.7 17 4.5 17 6 16.3 6 15.5 5.3 14 4.5 14zm15 0c-.8 0-1.5.7-1.5 1.5s.7 1.5 1.5 1.5 1.5-.7 1.5-1.5-.7-1.5-1.5-1.5z"/></svg>
        </div>
        <div class="hero-heart" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
        </div>
        <div class="hero-paw paw-right" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="#10b981"><path d="M12 10.5c-1.8 0-3.3 1.5-3.3 3.8 0 2.3 1.5 4.2 3.3 4.2s3.3-1.9 3.3-4.2c0-2.3-1.5-3.8-3.3-3.8zM7 9.5C5.9 9.5 5 10.4 5 11.5S5.9 13.5 7 13.5s2-.9 2-2S8.1 9.5 7 9.5zm10 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zM4.5 14C3.7 14 3 14.7 3 15.5S3.7 17 4.5 17 6 16.3 6 15.5 5.3 14 4.5 14zm15 0c-.8 0-1.5.7-1.5 1.5s.7 1.5 1.5 1.5 1.5-.7 1.5-1.5-.7-1.5-1.5-1.5z"/></svg>
        </div>

        <div class="hero-left">
          <div class="hero-icon-badge">
            <svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.1" width="26" height="26">
              <rect x="3" y="4" width="18" height="18" rx="3"/>
              <line x1="16" y1="2" x2="16" y2="6"/>
              <line x1="8" y1="2" x2="8" y2="6"/>
              <line x1="3" y1="10" x2="21" y2="10"/>
              <rect x="7" y="13" width="2.5" height="2.5" rx="0.4" fill="white" stroke="none"/>
              <rect x="11" y="13" width="2.5" height="2.5" rx="0.4" fill="white" stroke="none"/>
              <rect x="15" y="13" width="2.5" height="2.5" rx="0.4" fill="white" stroke="none"/>
              <rect x="7" y="17" width="2.5" height="2.5" rx="0.4" fill="white" stroke="none"/>
              <rect x="11" y="17" width="2.5" height="2.5" rx="0.4" fill="white" stroke="none"/>
            </svg>
          </div>
          <div class="hero-title-block">
            <h1>Mon agenda</h1>
            <p>Consultez votre planning et gérez vos disponibilités</p>
          </div>
        </div>

        <div class="hero-right">
          <img
            src="assets/images/vet-hero-pets-clean.png"
            alt="Compagnons"
            class="hero-pets-img"
            (error)="onHeroImgErr($event)"
          />
        </div>
      </section>

      <!-- ══════════════ 2. TOOLBAR ══════════════ -->
      <section class="toolbar-row">
        <div class="toolbar-left">
          <div class="view-switch">
            <button
              type="button"
              class="switch-btn"
              [class.active]="displayMode() === 'calendar'"
              (click)="displayMode.set('calendar')"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
                <rect x="3" y="4" width="18" height="18" rx="3"/>
                <line x1="16" y1="2" x2="16" y2="6"/>
                <line x1="8" y1="2" x2="8" y2="6"/>
                <line x1="3" y1="10" x2="21" y2="10"/>
              </svg>
              Vue calendrier
            </button>
            <button
              type="button"
              class="switch-btn"
              [class.active]="displayMode() === 'list'"
              (click)="displayMode.set('list')"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
                <line x1="8" y1="6" x2="21" y2="6"/>
                <line x1="8" y1="12" x2="21" y2="12"/>
                <line x1="8" y1="18" x2="21" y2="18"/>
                <line x1="3" y1="6" x2="3.01" y2="6"/>
                <line x1="3" y1="12" x2="3.01" y2="12"/>
                <line x1="3" y1="18" x2="3.01" y2="18"/>
              </svg>
              Vue liste
            </button>
          </div>

          <span class="toolbar-sep"></span>

          <button type="button" class="btn-today" (click)="goToToday()">
            <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="16" height="16">
              <rect x="3" y="4" width="18" height="18" rx="3"/>
              <line x1="16" y1="2" x2="16" y2="6"/>
              <line x1="8" y1="2" x2="8" y2="6"/>
              <line x1="3" y1="10" x2="21" y2="10"/>
            </svg>
            Aujourd'hui
          </button>

          <div class="week-arrows">
            <button type="button" class="nav-arrow-btn" (click)="shiftWeek(-1)" aria-label="Semaine précédente">‹</button>
            <button type="button" class="nav-arrow-btn" (click)="shiftWeek(1)" aria-label="Semaine suivante">›</button>
          </div>
        </div>

        <button
          type="button"
          class="status-badge-pill"
          [class.offline]="!masterAvailable()"
          (click)="toggleMasterAvailability()"
        >
          <span class="dot"></span>
          {{ masterAvailable() ? 'Disponible' : 'Indisponible' }}
        </button>
      </section>

      <!-- ══════════════ 3. MAIN 2-COLUMN SECTION ══════════════ -->
      <section class="main-grid">

        <!-- LEFT: CALENDAR / LIST CARD -->
        <div class="calendar-card">
          <div class="cal-header">
            <div class="cal-month-nav">
              <button type="button" class="cal-chevron" (click)="shiftWeek(-1)">‹</button>
              <span class="cal-month-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="18" height="18">
                  <rect x="3" y="4" width="18" height="18" rx="3"/>
                  <line x1="16" y1="2" x2="16" y2="6"/>
                  <line x1="8" y1="2" x2="8" y2="6"/>
                  <line x1="3" y1="10" x2="21" y2="10"/>
                </svg>
              </span>
              <h2>{{ currentMonthLabel() }}</h2>
              <button type="button" class="cal-chevron" (click)="shiftWeek(1)">›</button>
            </div>

            <div class="granularity-tabs">
              <button type="button" [class.active]="granularity() === 'week'" (click)="granularity.set('week')">Semaine</button>
              <button type="button" [class.active]="granularity() === 'month'" (click)="granularity.set('month')">Mois</button>
              <button type="button" [class.active]="granularity() === 'day'" (click)="granularity.set('day')">Jour</button>
            </div>
          </div>

          @if (displayMode() === 'calendar') {
            <div class="calendar-grid-wrap">
              <!-- Column Headers -->
              <div class="cal-grid-head" [class.day-mode]="granularity() === 'day'">
                <div class="time-gutter-head"></div>
                @for (col of visibleDayCols(); track col.isoDate) {
                  <div class="day-col-head" [class.is-today]="col.isToday">
                    <span class="day-name">{{ col.shortLabel }}</span>
                    <span class="day-num">{{ col.dayNum }}</span>
                  </div>
                }
              </div>

              <!-- Hourly Rows -->
              <div class="cal-grid-body">
                @for (hour of hours; track hour) {
                  <div class="cal-hour-row" [class.day-mode]="granularity() === 'day'">
                    <div class="time-label">{{ formatHour(hour) }}</div>
                    @for (col of visibleDayCols(); track col.isoDate) {
                      <div class="cal-cell" [class.is-today-col]="col.isToday">
                        @for (ev of eventsForCell(col.index, hour); track ev.id) {
                          <div class="appt-block theme-{{ ev.theme }}" [style.height.px]="ev.durationHours * 46 - 4" (click)="openApptDetails(ev)" title="Voir les détails du rendez-vous">
                            <div class="appt-block-title">
                              <svg viewBox="0 0 24 24" fill="currentColor" width="12" height="12">
                                <path d="M12 10.5c-1.8 0-3.3 1.5-3.3 3.8 0 2.3 1.5 4.2 3.3 4.2s3.3-1.9 3.3-4.2c0-2.3-1.5-3.8-3.3-3.8zM7 9.5C5.9 9.5 5 10.4 5 11.5S5.9 13.5 7 13.5s2-.9 2-2S8.1 9.5 7 9.5zm10 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/>
                              </svg>
                              <span>{{ ev.petName }}</span>
                            </div>
                            <div class="appt-block-sub">{{ ev.reason }}</div>
                          </div>
                        }
                      </div>
                    }
                  </div>
                }
              </div>
            </div>
          } @else {
            <!-- Vue liste -->
            <div class="list-view-wrap">
              @for (ev of weekEvents(); track ev.id) {
                <div class="list-row">
                  <span class="list-time theme-{{ ev.theme }}">{{ ev.dateLabel }} • {{ ev.timeLabel }}</span>
                  <div class="list-info">
                    <strong>{{ ev.petName }}</strong>
                    <span>{{ ev.reason }}</span>
                  </div>
                  <span class="list-status">{{ detailStatusLabel(ev.status) }}</span>
                  @if ((ev.status || '').toUpperCase() === 'PENDING') {
                    <button type="button" class="btn-today" style="padding: 5px 10px; font-size: 0.75rem;" (click)="confirmVisit(ev.id)">
                      ✓ Confirmer
                    </button>
                    <button type="button" class="btn-danger-soft" (click)="cancelVisit(ev.id)">
                      ✕ Annuler
                    </button>
                  } @else if ((ev.status || '').toUpperCase() === 'CONFIRMED') {
                    <button type="button" class="btn-today" style="padding: 5px 10px; font-size: 0.75rem;" (click)="completeVisit(ev.id)">
                      ✓ Terminer visite
                    </button>
                    <button type="button" class="btn-danger-soft" (click)="cancelVisit(ev.id)">
                      ✕ Annuler
                    </button>
                  }
                </div>
              }
              @if (weekEvents().length === 0) {
                <div class="list-empty">Aucun rendez-vous cette semaine.</div>
              }
            </div>
          }
        </div>

        <!-- RIGHT: MES DISPONIBILITES CARD -->
        <div class="availability-card">
          <div class="avail-header">
            <div class="avail-title-wrap">
              <span class="avail-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" width="18" height="18">
                  <circle cx="12" cy="12" r="9"/>
                  <polyline points="12 7 12 12 15.5 14"/>
                </svg>
              </span>
              <h3>Mes disponibilités</h3>
            </div>
            <label class="toggle-switch">
              <input type="checkbox" [ngModel]="masterAvailable()" (ngModelChange)="onMasterAvailabilityChange($event)" />
              <span class="slider"></span>
            </label>
          </div>

          <p class="avail-subtitle">Définissez vos créneaux disponibles</p>

          <div class="avail-days-list">
            @for (day of availabilities(); track day.dayIndex) {
              <div class="avail-day-row" [class.highlight-day]="day.dayIndex === todayWeekdayIndex()">
                <span class="day-label">{{ day.label }}</span>

                @if (day.enabled) {
                  <div class="slot-picker">
                    <button type="button" class="slot-picker-trigger" (click)="toggleSlotPicker(day.dayIndex)">
                      <span>{{ slotSummary(day) }}</span>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14">
                        <polyline points="6 9 12 15 18 9"/>
                      </svg>
                    </button>
                    @if (openSlotPickerDay() === day.dayIndex) {
                      <div class="slot-picker-panel">
                        @for (opt of slotOptions; track opt.value) {
                          <label class="slot-option">
                            <input type="checkbox"
                              [checked]="isSlotSelected(day, opt.value)"
                              (change)="toggleSlot(day.dayIndex, opt.value, $any($event.target).checked)" />
                            <span>{{ opt.label }}</span>
                          </label>
                        }
                      </div>
                    }
                  </div>
                } @else {
                  <div class="day-off-toggle">
                    <label class="toggle-switch small">
                      <input type="checkbox" [ngModel]="day.enabled" (ngModelChange)="onDayEnabledChange(day.dayIndex, $event)" />
                      <span class="slider"></span>
                    </label>
                  </div>
                }
              </div>
            }
          </div>

          <button type="button" class="btn-save-avail" [disabled]="savingSlots()" (click)="saveAvailabilities()">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" width="16" height="16">
              <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
              <polyline points="17 21 17 13 7 13 7 21"/>
              <polyline points="7 3 7 8 15 8"/>
            </svg>
            {{ savingSlots() ? 'Enregistrement...' : 'Enregistrer' }}
          </button>
        </div>

      </section>

      <!-- ══════════════ 3b. MES CRÉNEAUX (BLOQUER / ROUVRIR) ══════════════ -->
      <section class="slots-card">
        <div class="slots-header">
          <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" width="18" height="18">
            <circle cx="12" cy="12" r="9"/>
            <polyline points="12 7 12 12 15.5 14"/>
          </svg>
          <h3>Mes créneaux</h3>
          <span class="slots-count">{{ weekSlots().length }} créneau(x) cette semaine</span>
        </div>

        @if (weekSlots().length === 0) {
          <div class="slots-empty">
            Aucun créneau enregistré pour cette semaine. Utilisez « Mes disponibilités » pour en créer.
          </div>
        } @else {
          <div class="slots-grid">
            @for (slot of weekSlots(); track slot.id) {
              <div
                class="slot-tile"
                [class.booked]="(slot.status || '').toUpperCase() === 'BOOKED'"
                [class.blocked]="(slot.status || '').toUpperCase() === 'BLOCKED'"
              >
                <div class="slot-tile-top">
                  <span class="slot-date">{{ slotDateLabel(slot) }}</span>
                  <span class="slot-status-chip">{{ slotStatusLabel(slot.status) }}</span>
                </div>
                <div class="slot-time">{{ slotTimeLabel(slot) }}</div>
                <div class="slot-actions">
                  @if ((slot.status || '').toUpperCase() === 'AVAILABLE') {
                    <button type="button" class="slot-btn block" (click)="blockSlot(slot)">Bloquer</button>
                  } @else if ((slot.status || '').toUpperCase() === 'BLOCKED') {
                    <button type="button" class="slot-btn open" (click)="openSlot(slot)">Rendre disponible</button>
                  } @else {
                    <span class="slot-locked">Réservé</span>
                  }
                </div>
              </div>
            }
          </div>
        }
      </section>

      <!-- ══════════════ 4. RÉCAPITULATIF DE LA SEMAINE ══════════════ -->
      <section class="summary-card">
        <div class="summary-deco-paw top-right" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="#10b981"><path d="M12 10.5c-1.8 0-3.3 1.5-3.3 3.8 0 2.3 1.5 4.2 3.3 4.2s3.3-1.9 3.3-4.2c0-2.3-1.5-3.8-3.3-3.8zM7 9.5C5.9 9.5 5 10.4 5 11.5S5.9 13.5 7 13.5s2-.9 2-2S8.1 9.5 7 9.5zm10 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/></svg>
        </div>

        <div class="summary-header">
          <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" width="18" height="18">
            <polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/>
            <polyline points="16 7 22 7 22 13"/>
          </svg>
          <h3>Récapitulatif de la semaine</h3>
        </div>

        <div class="summary-kpis">
          <div class="sum-tile">
            <div class="sum-icon mint">
              <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="22" height="22">
                <rect x="3" y="4" width="18" height="18" rx="3"/>
                <line x1="16" y1="2" x2="16" y2="6"/>
                <line x1="8" y1="2" x2="8" y2="6"/>
                <line x1="3" y1="10" x2="21" y2="10"/>
              </svg>
            </div>
            <div>
              <div class="sum-num">{{ weekStats().totalAppointments }}</div>
              <div class="sum-lbl">Rendez-vous</div>
            </div>
          </div>

          <div class="sum-tile">
            <div class="sum-icon mint">
              <svg viewBox="0 0 24 24" fill="#059669" width="22" height="22">
                <path d="M12 10.5c-1.8 0-3.3 1.5-3.3 3.8 0 2.3 1.5 4.2 3.3 4.2s3.3-1.9 3.3-4.2c0-2.3-1.5-3.8-3.3-3.8zM7 9.5C5.9 9.5 5 10.4 5 11.5S5.9 13.5 7 13.5s2-.9 2-2S8.1 9.5 7 9.5zm10 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/>
              </svg>
            </div>
            <div>
              <div class="sum-num">{{ weekStats().consultations }}</div>
              <div class="sum-lbl">Consultations</div>
            </div>
          </div>

          <div class="sum-tile">
            <div class="sum-icon mint">
              <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" width="22" height="22">
                <circle cx="12" cy="12" r="9"/>
                <polyline points="12 7 12 12 15.5 14"/>
              </svg>
            </div>
            <div>
              <div class="sum-num">{{ weekStats().workedHours }}h</div>
              <div class="sum-lbl">Temps travaillé</div>
            </div>
          </div>

          <div class="sum-tile">
            <div class="sum-icon amber">
              <svg viewBox="0 0 24 24" fill="#f59e0b" width="22" height="22">
                <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z"/>
              </svg>
            </div>
            <div>
              <div class="sum-num">{{ weekStats().satisfaction }}</div>
              <div class="sum-lbl">Taux de satisfaction</div>
            </div>
          </div>
        </div>
      </section>

      <!-- ══════════════ DÉTAILS DU RENDEZ-VOUS (données PostgreSQL) ══════════════ -->
      @if (showDetailModal()) {
        <div class="appt-modal-overlay" (click)="closeApptDetails()">
          <div class="appt-modal" (click)="$event.stopPropagation()">
            <div class="appt-modal-head">
              <div class="appt-modal-title-wrap">
                <span class="appt-modal-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" width="18" height="18">
                    <rect x="3" y="4" width="18" height="18" rx="3"/>
                    <line x1="16" y1="2" x2="16" y2="6"/>
                    <line x1="8" y1="2" x2="8" y2="6"/>
                    <line x1="3" y1="10" x2="21" y2="10"/>
                  </svg>
                </span>
                <div>
                  <h3>Détails du rendez-vous</h3>
                  <p>Rendez-vous enregistré.</p>
                </div>
              </div>
              <button type="button" class="appt-modal-close" (click)="closeApptDetails()" aria-label="Fermer">✕</button>
            </div>

            @if (detailLoading()) {
              <div class="appt-modal-info">Chargement des détails…</div>
            } @else if (detailAppointment(); as appt) {
              <div class="appt-modal-body">
                <div class="appt-modal-hero">
                  <div class="appt-hero-photo">
                    <img
                      [src]="detailPetPhoto(appt)"
                      [alt]="detailPetName(appt)"
                      class="appt-hero-img"
                      (error)="onAvatarErr($event)"
                    />
                  </div>
                  <div class="appt-modal-hero-main">
                    <span class="appt-modal-pet">{{ detailPetName(appt) }}</span>
                    <span class="appt-modal-type">{{ consultationTypeLabel(appt.consultationType) }}</span>
                  </div>
                  <span class="appt-status-badge" [class]="'st-' + (appt.status || '').toLowerCase()">
                    {{ detailStatusLabel(appt.status) }}
                  </span>
                </div>

                <div class="appt-detail-grid">
                  <div class="appt-detail-item">
                    <span class="appt-detail-lbl">Animal</span>
                    <span class="appt-detail-val">{{ detailPetName(appt) }}</span>
                  </div>
                  <div class="appt-detail-item">
                    <span class="appt-detail-lbl">Propriétaire</span>
                    <span class="appt-detail-val">{{ detailOwnerName(appt) }}</span>
                  </div>
                  <div class="appt-detail-item">
                    <span class="appt-detail-lbl">Type de consultation</span>
                    <span class="appt-detail-val">{{ consultationTypeLabel(appt.consultationType) }}</span>
                  </div>
                  <div class="appt-detail-item">
                    <span class="appt-detail-lbl">Statut</span>
                    <span class="appt-detail-val">{{ detailStatusLabel(appt.status) }}</span>
                  </div>
                  <div class="appt-detail-item">
                    <span class="appt-detail-lbl">Date</span>
                    <span class="appt-detail-val">{{ formatDetailDate(appt.slotStartTime) }}</span>
                  </div>
                  <div class="appt-detail-item">
                    <span class="appt-detail-lbl">Horaire</span>
                    <span class="appt-detail-val">{{ formatDetailTime(appt.slotStartTime) }} – {{ formatDetailTime(appt.slotEndTime) }}</span>
                  </div>
                  <div class="appt-detail-item">
                    <span class="appt-detail-lbl">Vétérinaire</span>
                    <span class="appt-detail-val">{{ appt.vetFullName || '—' }}</span>
                  </div>
                  <div class="appt-detail-item">
                    <span class="appt-detail-lbl">Clinique</span>
                    <span class="appt-detail-val">{{ appt.vetClinicName || '—' }}{{ appt.vetCity ? ' · ' + appt.vetCity : '' }}</span>
                  </div>
                  <div class="appt-detail-item">
                    <span class="appt-detail-lbl">Identifiant RDV</span>
                    <span class="appt-detail-val">{{ appt.id }}</span>
                  </div>
                  <div class="appt-detail-item">
                    <span class="appt-detail-lbl">Créé le</span>
                    <span class="appt-detail-val">{{ formatDetailDateTime(appt.createdAt) }}</span>
                  </div>
                </div>

                @if (appt.notes) {
                  <div class="appt-detail-notes">
                    <span class="appt-detail-lbl">Notes / Motif</span>
                    <p>{{ appt.notes }}</p>
                  </div>
                }
              </div>

              <div class="appt-modal-actions">
                @if ((appt.status || '').toUpperCase() === 'PENDING') {
                  <button type="button" class="btn-today" (click)="confirmVisit(appt.id); closeApptDetails()">Confirmer</button>
                  <button type="button" class="appt-modal-secondary" (click)="rejectVisit(appt.id)">Refuser</button>
                } @else if ((appt.status || '').toUpperCase() === 'CONFIRMED') {
                  <button type="button" class="btn-today" (click)="completeVisit(appt.id); closeApptDetails()">Terminer</button>
                  <button type="button" class="appt-modal-secondary" (click)="cancelVisit(appt.id)">Annuler</button>
                }
                <button type="button" class="appt-modal-secondary" (click)="closeApptDetails()">Fermer</button></div>
            }
          </div>
        </div>
      }

    </div>
  `,
  styles: [`
    .schedule-page {
      display: flex;
      flex-direction: column;
      gap: 16px;
      font-family: 'Plus Jakarta Sans', 'Inter', 'Segoe UI', sans-serif;
      color: #091e3a;
      padding-bottom: 16px;
    }

    /* ══════════════ 1. HERO BANNER ══════════════ */
    .schedule-hero {
      position: relative;
      border-radius: 22px;
      min-height: 128px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 20px 32px;
      overflow: hidden;
      box-shadow: 0 8px 24px rgba(16, 185, 129, 0.08);
    }

    .hero-waves {
      position: absolute;
      inset: 0;
      pointer-events: none;
      svg { width: 100%; height: 100%; display: block; }
    }

    .hero-paw {
      position: absolute;
      pointer-events: none;
      opacity: 0.35;
      svg { width: 100%; height: 100%; }
      &.paw-mid { top: 20px; left: 54%; width: 32px; height: 32px; transform: rotate(-16deg); }
      &.paw-right { bottom: 18px; right: 24px; width: 34px; height: 34px; transform: rotate(18deg); }
    }

    .hero-heart {
      position: absolute;
      right: 92px;
      top: 30px;
      width: 34px;
      height: 34px;
      opacity: 0.45;
      pointer-events: none;
      svg { width: 100%; height: 100%; }
    }

    .hero-left {
      position: relative;
      z-index: 3;
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .hero-icon-badge {
      width: 50px;
      height: 50px;
      border-radius: 14px;
      background: #0d9468;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 6px 14px rgba(13, 148, 104, 0.28);
      flex-shrink: 0;
    }

    .hero-title-block {
      h1 {
        font-size: 1.75rem;
        font-weight: 800;
        color: #091e3a;
        margin: 0 0 2px 0;
        letter-spacing: -0.025em;
      }
      p {
        font-size: 0.9rem;
        color: #2f5549;
        font-weight: 500;
        margin: 0;
      }
    }

    .hero-right {
      position: relative;
      z-index: 3;
      align-self: flex-end;
      margin-bottom: -20px;
      margin-right: 120px;

      .hero-pets-img {
        height: 122px;
        width: auto;
        object-fit: contain;
        display: block;
        filter: drop-shadow(0 10px 18px rgba(10, 60, 40, 0.16));
      }
    }

    /* ══════════════ 2. TOOLBAR ══════════════ */
    .toolbar-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }

    .toolbar-left {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    .view-switch {
      display: inline-flex;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 3px;
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.03);
    }

    .switch-btn {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 7px 14px;
      border: none;
      border-radius: 9px;
      background: transparent;
      color: #334155;
      font-size: 0.82rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s;

      &.active {
        background: #0d9468;
        color: #ffffff;
      }
    }

    .toolbar-sep {
      width: 1px;
      height: 24px;
      background: #cbd5e1;
      margin: 0 2px;
    }

    .btn-today {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 8px 14px;
      font-size: 0.82rem;
      font-weight: 700;
      color: #091e3a;
      cursor: pointer;
      &:hover { border-color: #10b981; }
    }

    .week-arrows {
      display: inline-flex;
      gap: 4px;
    }

    .nav-arrow-btn {
      width: 32px;
      height: 32px;
      border-radius: 9px;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      color: #334155;
      font-size: 1.1rem;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      &:hover { border-color: #10b981; color: #059669; }
    }

    .status-badge-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 7px 16px;
      border-radius: 9999px;
      background: #ffffff;
      border: 1px solid #d1fae5;
      color: #065f46;
      font-size: 0.82rem;
      font-weight: 700;
      cursor: pointer;
      box-shadow: 0 2px 8px rgba(16, 185, 129, 0.08);

      .dot {
        width: 9px;
        height: 9px;
        border-radius: 50%;
        background: #10b981;
      }

      &.offline {
        border-color: #fecaca;
        color: #991b1b;
        .dot { background: #ef4444; }
      }
    }

    /* ══════════════ 3. MAIN 2-COLUMN GRID ══════════════ */
    .main-grid {
      display: grid;
      grid-template-columns: 1fr 310px;
      gap: 18px;
      align-items: start;
    }

    /* Calendar Card */
    .calendar-card {
      background: #ffffff;
      border-radius: 20px;
      padding: 18px 20px;
      border: 1px solid #eef2f6;
      box-shadow: 0 4px 18px rgba(15, 23, 42, 0.04);
    }

    .cal-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 14px;
      gap: 12px;
      flex-wrap: wrap;
    }

    .cal-month-nav {
      display: flex;
      align-items: center;
      gap: 8px;
      h2 {
        font-size: 1.05rem;
        font-weight: 800;
        color: #091e3a;
        margin: 0;
        text-transform: capitalize;
      }
    }

    .cal-chevron {
      background: none;
      border: none;
      font-size: 1.2rem;
      font-weight: 700;
      color: #475569;
      cursor: pointer;
      padding: 2px 8px;
      border-radius: 6px;
      &:hover { background: #f1f5f9; color: #059669; }
    }

    .granularity-tabs {
      display: inline-flex;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 3px;
      button {
        border: none;
        background: transparent;
        padding: 5px 14px;
        border-radius: 8px;
        font-size: 0.78rem;
        font-weight: 700;
        color: #475569;
        cursor: pointer;
        &.active {
          background: #0d9468;
          color: #ffffff;
        }
      }
    }

    .calendar-grid-wrap {
      overflow-x: auto;
    }

    .cal-grid-head {
      display: grid;
      grid-template-columns: 52px repeat(7, 1fr);
      border-bottom: 1px solid #edf2f7;

      &.day-mode {
        grid-template-columns: 52px 1fr;
      }
    }

    .day-col-head {
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 8px 4px;
      border-radius: 10px 10px 0 0;

      .day-name {
        font-size: 0.75rem;
        color: #64748b;
        font-weight: 600;
      }
      .day-num {
        font-size: 0.92rem;
        font-weight: 800;
        color: #091e3a;
        margin-top: 2px;
      }

      &.is-today {
        background: #dcf5ea;
        .day-name, .day-num { color: #065f46; }
      }
    }

    .cal-grid-body {
      display: flex;
      flex-direction: column;
    }

    .cal-hour-row {
      display: grid;
      grid-template-columns: 52px repeat(7, 1fr);
      min-height: 46px;
      border-bottom: 1px solid #f1f5f9;

      &.day-mode {
        grid-template-columns: 52px 1fr;
      }
    }

    .time-label {
      font-size: 0.74rem;
      font-weight: 600;
      color: #64748b;
      padding: 6px 8px 0 0;
      text-align: right;
    }

    .cal-cell {
      border-left: 1px solid #f1f5f9;
      padding: 2px 4px;
      position: relative;

      &.is-today-col {
        background: rgba(209, 250, 229, 0.25);
      }
    }

    .appt-block {
      border-radius: 10px;
      padding: 5px 8px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.06);
      position: relative;
      z-index: 2;
      cursor: pointer;
      transition: transform 0.12s ease, box-shadow 0.12s ease;

      &:hover {
        transform: translateY(-1px);
        box-shadow: 0 6px 14px rgba(15, 23, 42, 0.16);
      }

      &.theme-mint { background: #bcf0d9; color: #064e3b; }
      &.theme-blue { background: #cfe4ff; color: #1e3a8a; }
      &.theme-indigo { background: #d9d6fe; color: #312e81; }
    }

    .appt-block-title {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 0.76rem;
      font-weight: 800;
    }

    .appt-block-sub {
      font-size: 0.68rem;
      font-weight: 600;
      opacity: 0.85;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    /* Vue liste */
    .list-view-wrap {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 8px 0;
    }

    .list-row {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 12px 14px;
      border-radius: 12px;
      background: #f8fafc;
      border: 1px solid #eef2f6;
    }

    .list-time {
      padding: 5px 12px;
      border-radius: 9999px;
      font-size: 0.78rem;
      font-weight: 700;
      &.theme-mint { background: #dcf5ea; color: #065f46; }
      &.theme-blue { background: #dbeafe; color: #1e40af; }
      &.theme-indigo { background: #e0e7ff; color: #3730a3; }
    }

    .list-info {
      flex: 1;
      display: flex;
      flex-direction: column;
      strong { font-size: 0.9rem; color: #091e3a; }
      span { font-size: 0.76rem; color: #64748b; }
    }

    .list-status {
      font-size: 0.76rem;
      font-weight: 700;
      color: #059669;
    }

    .list-empty {
      text-align: center;
      color: #94a3b8;
      padding: 36px 16px;
      font-size: 0.9rem;
    }

    /* Right: Mes disponibilités */
    .availability-card {
      background: #ffffff;
      border-radius: 20px;
      padding: 18px 20px;
      border: 1px solid #eef2f6;
      box-shadow: 0 4px 18px rgba(15, 23, 42, 0.04);
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .avail-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .avail-title-wrap {
      display: flex;
      align-items: center;
      gap: 8px;
      h3 {
        font-size: 1rem;
        font-weight: 800;
        color: #091e3a;
        margin: 0;
      }
    }

    .avail-icon {
      width: 28px;
      height: 28px;
      border-radius: 8px;
      background: #e3f8ee;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .avail-subtitle {
      font-size: 0.78rem;
      color: #64748b;
      margin: -4px 0 4px 0;
    }

    .avail-days-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .avail-day-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 6px 10px;
      border-radius: 10px;

      &.highlight-day {
        background: #e3f8ee;
      }

      .day-label {
        font-size: 0.84rem;
        font-weight: 700;
        color: #091e3a;
      }
    }

    .range-select {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 5px 10px;
      font-size: 0.8rem;
      font-weight: 600;
      color: #091e3a;
      background: #ffffff;
      cursor: pointer;
    }

    .slot-picker { position: relative; width: 180px; }
    .slot-picker-trigger {
      width: 100%;
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 6px 30px 6px 12px;
      font-size: 0.78rem;
      font-weight: 600;
      color: #091e3a;
      background: #ffffff;
      cursor: pointer;
      span { text-align: center; width: 100%; }
      svg { position: absolute; right: 10px; top: 50%; transform: translateY(-50%); }
    }
    .slot-picker-panel {
      position: absolute;
      right: 0;
      top: calc(100% + 6px);
      z-index: 20;
      width: 240px;
      max-height: 260px;
      overflow: auto;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      box-shadow: 0 10px 24px rgba(9, 30, 58, 0.12);
      padding: 8px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .slot-option {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 6px;
      border-radius: 6px;
      font-size: 0.78rem;
      color: #334155;
      cursor: pointer;
      &:hover { background: #f0fdf4; }
      input[type="checkbox"] { accent-color: #0d9468; width: 15px; height: 15px; cursor: pointer; }
    }

    /* Toggle Switch */
    .toggle-switch {
      position: relative;
      display: inline-block;
      width: 42px;
      height: 24px;
      cursor: pointer;

      input { opacity: 0; width: 0; height: 0; }

      .slider {
        position: absolute;
        inset: 0;
        background: #cbd5e1;
        border-radius: 9999px;
        transition: 0.25s;
        &::before {
          content: "";
          position: absolute;
          height: 18px;
          width: 18px;
          left: 3px;
          bottom: 3px;
          background: #ffffff;
          border-radius: 50%;
          transition: 0.25s;
        }
      }

      input:checked + .slider {
        background: #0d9468;
        &::before { transform: translateX(18px); }
      }

      &.small {
        width: 38px;
        height: 20px;
        .slider::before { height: 14px; width: 14px; }
        input:checked + .slider::before { transform: translateX(18px); }
      }
    }

    .btn-save-avail {
      margin-top: 6px;
      width: 100%;
      background: #0d9468;
      color: #ffffff;
      border: none;
      border-radius: 12px;
      padding: 11px 16px;
      font-size: 0.88rem;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      cursor: pointer;
      box-shadow: 0 4px 12px rgba(13, 148, 104, 0.28);
      transition: all 0.2s;
      &:hover:not(:disabled) { background: #0a7b55; }
      &:disabled { opacity: 0.65; cursor: not-allowed; }
    }

    /* ══════════════ 3b. MES CRÉNEAUX ══════════════ */
    .btn-danger-soft {
      background: #fef2f2;
      border: 1px solid #fecaca;
      color: #b91c1c;
      border-radius: 10px;
      padding: 5px 10px;
      font-size: 0.75rem;
      font-weight: 700;
      cursor: pointer;
      &:hover { background: #fee2e2; }
    }

    .slots-card {
      background: #ffffff;
      border-radius: 20px;
      padding: 18px 20px;
      border: 1px solid #eef2f6;
      box-shadow: 0 4px 18px rgba(15, 23, 42, 0.04);
    }

    .slots-header {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 14px;
      h3 {
        font-size: 1rem;
        font-weight: 800;
        color: #091e3a;
        margin: 0;
      }
      .slots-count {
        margin-left: auto;
        font-size: 0.78rem;
        font-weight: 600;
        color: #64748b;
      }
    }

    .slots-empty {
      text-align: center;
      color: #94a3b8;
      padding: 24px 16px;
      font-size: 0.88rem;
    }

    .slots-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
      gap: 12px;
    }

    .slot-tile {
      background: #f8fafc;
      border: 1px solid #eef2f6;
      border-radius: 14px;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 8px;

      &.blocked { background: #fff7ed; border-color: #fed7aa; }
      &.booked { background: #f0fdf4; border-color: #bbf7d0; }
    }

    .slot-tile-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;

      .slot-date {
        font-size: 0.82rem;
        font-weight: 800;
        color: #091e3a;
      }
      .slot-status-chip {
        font-size: 0.68rem;
        font-weight: 700;
        padding: 3px 8px;
        border-radius: 9999px;
        background: #e3f8ee;
        color: #065f46;
      }
    }

    .slot-tile.blocked .slot-status-chip { background: #ffedd5; color: #9a3412; }
    .slot-tile.booked .slot-status-chip { background: #dcfce7; color: #166534; }

    .slot-time {
      font-size: 0.9rem;
      font-weight: 700;
      color: #059669;
    }

    .slot-actions {
      display: flex;
      gap: 8px;
    }

    .slot-btn {
      flex: 1;
      border: none;
      border-radius: 10px;
      padding: 7px 10px;
      font-size: 0.76rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s;

      &.block {
        background: #ffedd5;
        color: #9a3412;
        &:hover { background: #fed7aa; }
      }
      &.open {
        background: #e3f8ee;
        color: #065f46;
        &:hover { background: #bbf7d0; }
      }
    }

    .slot-locked {
      font-size: 0.76rem;
      font-weight: 700;
      color: #166534;
    }

    /* ══════════════ 4. RÉCAPITULATIF DE LA SEMAINE ══════════════ */
    .summary-card {
      position: relative;
      background: linear-gradient(180deg, #ffffff 0%, #ebf9f2 100%);
      border-radius: 20px;
      padding: 16px 22px 20px 22px;
      border: 1px solid #e6f4ed;
      box-shadow: 0 4px 18px rgba(15, 23, 42, 0.04);
      overflow: hidden;
    }

    .summary-deco-paw {
      position: absolute;
      right: 18px;
      top: 12px;
      width: 26px;
      height: 26px;
      opacity: 0.25;
      pointer-events: none;
      svg { width: 100%; height: 100%; }
    }

    .summary-header {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 14px;
      h3 {
        font-size: 1rem;
        font-weight: 800;
        color: #091e3a;
        margin: 0;
      }
    }

    .summary-kpis {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 14px;
    }

    .sum-tile {
      background: #ffffff;
      border: 1px solid #eef2f6;
      border-radius: 14px;
      padding: 14px 16px;
      display: flex;
      align-items: center;
      gap: 12px;
      box-shadow: 0 2px 8px rgba(15, 23, 42, 0.025);
    }

    .sum-icon {
      width: 44px;
      height: 44px;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      &.mint { background: #e3f8ee; }
      &.amber { background: #fef3c7; }
    }

    .sum-num {
      font-size: 1.35rem;
      font-weight: 800;
      color: #091e3a;
      line-height: 1.1;
    }

    .sum-lbl {
      font-size: 0.78rem;
      color: #64748b;
      font-weight: 600;
      margin-top: 2px;
    }

    @media (max-width: 1100px) {
      .main-grid { grid-template-columns: 1fr; }
      .summary-kpis { grid-template-columns: repeat(2, 1fr); }
      .hero-right { margin-right: 12px; }
    }

    /* ══════════════ MODALE : DÉTAILS DU RENDEZ-VOUS ══════════════ */
    .appt-modal-overlay {
      position: fixed;
      inset: 0;
      background: rgba(9, 30, 58, 0.45);
      backdrop-filter: blur(2px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      z-index: 1000;
      animation: apptFade 0.15s ease;
    }

    @keyframes apptFade { from { opacity: 0; } to { opacity: 1; } }
    @keyframes apptPop { from { transform: scale(0.96); opacity: 0; } to { transform: scale(1); opacity: 1; } }

    .appt-modal {
      width: 100%;
      max-width: 560px;
      max-height: 90vh;
      overflow-y: auto;
      background: #ffffff;
      border-radius: 20px;
      box-shadow: 0 24px 60px rgba(9, 30, 58, 0.28);
      padding: 22px 24px 20px;
      animation: apptPop 0.18s ease;
    }

    .appt-modal-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
      padding-bottom: 14px;
      border-bottom: 1px solid #eef2f6;
    }

    .appt-modal-title-wrap {
      display: flex;
      align-items: center;
      gap: 12px;
      h3 { margin: 0; font-size: 1.05rem; color: #091e3a; font-weight: 800; }
      p { margin: 2px 0 0; font-size: 0.78rem; color: #64748b; }
    }

    .appt-modal-icon {
      width: 40px;
      height: 40px;
      border-radius: 12px;
      background: #ecfdf5;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .appt-modal-close {
      border: none;
      background: #f1f5f9;
      color: #475569;
      width: 32px;
      height: 32px;
      border-radius: 9px;
      cursor: pointer;
      font-size: 0.9rem;
      flex-shrink: 0;
      transition: background 0.15s ease;
      &:hover { background: #e2e8f0; }
    }

    .appt-modal-info {
      padding: 34px 12px;
      text-align: center;
      color: #64748b;
      font-size: 0.9rem;
    }

    .appt-modal-body { padding-top: 16px; }

    .appt-modal-hero {
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 18px 20px;
      border-radius: 16px;
      background: linear-gradient(135deg, #ecfdf5 0%, #f0fdf4 60%, #ecfccb 100%);
      border: 1px solid #d1fae5;
      margin-bottom: 18px;
      box-shadow: 0 4px 14px rgba(5, 150, 105, 0.08);
    }

    .appt-hero-photo {
      width: 64px;
      height: 64px;
      border-radius: 16px;
      overflow: hidden;
      flex-shrink: 0;
      background: #d1fae5;
      box-shadow: 0 4px 12px rgba(5, 150, 105, 0.2);
      border: 3px solid #ffffff;
    }

    .appt-hero-img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }

    .appt-modal-hero-main {
      display: flex;
      flex-direction: column;
      gap: 4px;
      flex: 1;
      min-width: 0;
    }

    .appt-modal-pet {
      font-size: 1.25rem;
      font-weight: 800;
      color: #064e3b;
      line-height: 1.1;
    }
    .appt-modal-type {
      font-size: 0.82rem;
      font-weight: 600;
      color: #047857;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .appt-status-badge {
      padding: 7px 16px;
      border-radius: 9999px;
      font-size: 0.78rem;
      font-weight: 700;
      white-space: nowrap;
      background: #e2e8f0;
      color: #475569;
      flex-shrink: 0;
      box-shadow: 0 2px 6px rgba(0,0,0,0.04);
      &.st-pending { background: #fef3c7; color: #b45309; }
      &.st-confirmed { background: #d1fae5; color: #065f46; }
      &.st-completed { background: #dbeafe; color: #1e40af; }
      &.st-cancelled, &.st-late_cancelled { background: #fee2e2; color: #b91c1c; }
      &.st-checked_in { background: #e0e7ff; color: #3730a3; }
    }

    .appt-detail-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px 14px;
    }

    .appt-detail-item {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 12px 14px;
      border-radius: 13px;
      background: #f8fafc;
      border: 1px solid #eef2f6;
      transition: background 0.15s, transform 0.15s;
      &:hover { background: #f1f5f9; transform: translateY(-1px); }
    }

    .appt-detail-lbl {
      font-size: 0.68rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #94a3b8;
    }

    .appt-detail-val { font-size: 0.9rem; font-weight: 600; color: #0f172a; word-break: break-word; }

    .appt-detail-notes {
      margin-top: 14px;
      padding: 12px 14px;
      border-radius: 13px;
      background: #fffbeb;
      border: 1px solid #fde68a;
      p { margin: 6px 0 0; font-size: 0.85rem; color: #78350f; line-height: 1.45; }
    }

    .appt-modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      padding-top: 18px;
      margin-top: 6px;
      border-top: 1px solid #eef2f6;
    }

    .appt-modal-secondary {
      padding: 10px 18px;
      border-radius: 12px;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      color: #475569;
      font-weight: 700;
      font-size: 0.84rem;
      cursor: pointer;
      transition: all 0.15s ease;
      &:hover { background: #f1f5f9; border-color: #cbd5e1; }
    }
  `]
})
export class VetScheduleComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly vetService = inject(VetService);
  private readonly toast = inject(ToastService);

  readonly hours = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
  readonly slotOptions: SlotOption[] = [
    { value: '08:00-09:00', label: '08h00 - 09h00', start: '08:00', end: '09:00' },
    { value: '09:00-10:00', label: '09h00 - 10h00', start: '09:00', end: '10:00' },
    { value: '10:00-11:00', label: '10h00 - 11h00', start: '10:00', end: '11:00' },
    { value: '11:00-12:00', label: '11h00 - 12h00', start: '11:00', end: '12:00' },
    { value: '12:00-13:00', label: '12h00 - 13h00', start: '12:00', end: '13:00' },
    { value: '13:00-14:00', label: '13h00 - 14h00', start: '13:00', end: '14:00' },
    { value: '14:00-15:00', label: '14h00 - 15h00', start: '14:00', end: '15:00' },
    { value: '15:00-16:00', label: '15h00 - 16h00', start: '15:00', end: '16:00' },
    { value: '16:00-17:00', label: '16h00 - 17h00', start: '16:00', end: '17:00' },
  ];
  readonly displayMode = signal<'calendar' | 'list'>('calendar');
  readonly granularity = signal<'week' | 'month' | 'day'>('week');
  readonly masterAvailable = signal(true);
  readonly savingSlots = signal(false);
  readonly currentVetId = signal<number | null>(null);
  readonly vetRating = signal<number | null>(null);
  readonly openSlotPickerDay = signal<number | null>(null);

  /* ── Semaine affichée (démarre au lundi de la semaine courante) ── */
  readonly weekStart = signal<Date>(this.getMonday(new Date()));

  readonly weekDayCols = computed<WeekDayCol[]>(() => {
    const start = this.weekStart();
    const todayIso = this.toIsoDate(new Date());
    const names = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
    return names.map((shortLabel, idx) => {
      const d = new Date(start);
      d.setDate(start.getDate() + idx);
      const isoDate = this.toIsoDate(d);
      return {
        index: idx,
        shortLabel,
        dayNum: d.getDate(),
        isoDate,
        isToday: isoDate === todayIso,
      };
    });
  });

  readonly visibleDayCols = computed(() => {
    const cols = this.weekDayCols();
    if (this.granularity() === 'day') {
      return cols.filter(c => c.isToday).length ? cols.filter(c => c.isToday) : [cols[0]];
    }
    return cols;
  });

  readonly currentMonthLabel = computed(() => {
    const mid = new Date(this.weekStart());
    mid.setDate(mid.getDate() + 3);
    return mid.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  });

  readonly todayWeekdayIndex = computed(() => {
    const jsDay = new Date().getDay(); // 0=Sun..6=Sat
    return jsDay === 0 ? 6 : jsDay - 1;
  });

  /* ── Rendez-vous réels depuis PostgreSQL ── */
  readonly allAppointments = signal<any[]>([]);
  readonly animalsMap = signal<Map<number, any>>(new Map());
  readonly slotsList = signal<any[]>([]);

  /* ── Détails d'un rendez-vous (fenêtre modale) ── */
  readonly showDetailModal = signal(false);
  readonly detailLoading = signal(false);
  readonly detailAppointment = signal<any | null>(null);

  /* ── Créneaux de la semaine affichée ── */
  readonly weekSlots = computed<any[]>(() => {
    const validDates = new Set(this.weekDayCols().map(c => c.isoDate));
    return this.slotsList()
      .filter(s => validDates.has(((s.startTime || '') as string).split('T')[0]))
      .sort((a, b) => ((a.startTime || '') as string).localeCompare((b.startTime || '') as string));
  });

  readonly weekEvents = computed<ScheduleEvent[]>(() => {
    const cols = this.weekDayCols();
    const dateToIdx = new Map(cols.map(c => [c.isoDate, c.index]));
    const animals = this.animalsMap();
    const themes: Array<'mint' | 'blue' | 'indigo'> = ['mint', 'blue', 'indigo'];

    return this.allAppointments()
      .map((a, idx) => {
        const startStr: string = a.slotStartTime || '';
        const datePart = startStr.split('T')[0];
        const dayIndex = dateToIdx.get(datePart);
        if (dayIndex === undefined) return null;

        const timePart = startStr.includes('T') ? startStr.split('T')[1].slice(0, 5) : '09:00';
        const startHour = parseInt(timePart.split(':')[0], 10) || 9;
        const pet = a.petId ? animals.get(a.petId) : null;

        return {
          id: a.id,
          petName: pet?.name || a.patientName || 'Animal sans nom',
          reason: a.consultationType || a.notes || 'Consultation',
          dayIndex,
          startHour: Math.max(8, Math.min(17, startHour)),
          durationHours: 1,
          timeLabel: timePart,
          dateLabel: datePart,
          status: a.status || '—',
          theme: themes[idx % 3],
        } as ScheduleEvent;
      })
      .filter((e): e is ScheduleEvent => e !== null);
  });

  /* ── Récapitulatif de la semaine (calculé uniquement depuis PostgreSQL) ── */
  readonly weekStats = computed(() => {
    const events = this.weekEvents();
    const totalAppointments = events.length;
    const consultations = events.filter(e =>
      (e.status || '').toUpperCase() !== 'CANCELLED' && (e.status || '').toUpperCase() !== 'LATE_CANCELLED'
    ).length;
    const workedHours = events.reduce((acc, e) => acc + e.durationHours, 0);
    const rating = this.vetRating();
    return {
      totalAppointments,
      consultations,
      workedHours,
      satisfaction: rating !== null && rating > 0 ? `${Math.round(rating * 20)}%` : '--',
    };
  });

  /* ── Disponibilités (config hebdomadaire) ── */
  readonly availabilities = signal<DayAvailability[]>([
    { dayIndex: 0, label: 'Lundi',    enabled: true,  selectedSlots: ['08:00-09:00','09:00-10:00','10:00-11:00','11:00-12:00','12:00-13:00','13:00-14:00','14:00-15:00','15:00-16:00','16:00-17:00'] },
    { dayIndex: 1, label: 'Mardi',    enabled: true,  selectedSlots: ['08:00-09:00','09:00-10:00','10:00-11:00','11:00-12:00','12:00-13:00','13:00-14:00','14:00-15:00','15:00-16:00','16:00-17:00'] },
    { dayIndex: 2, label: 'Mercredi', enabled: true,  selectedSlots: ['08:00-09:00','09:00-10:00','10:00-11:00','11:00-12:00','12:00-13:00','13:00-14:00','14:00-15:00','15:00-16:00','16:00-17:00'] },
    { dayIndex: 3, label: 'Jeudi',    enabled: true,  selectedSlots: ['08:00-09:00','09:00-10:00','10:00-11:00','11:00-12:00','12:00-13:00','13:00-14:00','14:00-15:00','15:00-16:00','16:00-17:00'] },
    { dayIndex: 4, label: 'Vendredi', enabled: true,  selectedSlots: ['08:00-09:00','09:00-10:00','10:00-11:00','11:00-12:00','12:00-13:00','13:00-14:00'] },
    { dayIndex: 5, label: 'Samedi',   enabled: false, selectedSlots: ['08:00-09:00','09:00-10:00','10:00-11:00','11:00-12:00','12:00-13:00','13:00-14:00','14:00-15:00','15:00-16:00','16:00-17:00'] },
    { dayIndex: 6, label: 'Dimanche', enabled: false, selectedSlots: ['08:00-09:00','09:00-10:00','10:00-11:00','11:00-12:00','12:00-13:00','13:00-14:00','14:00-15:00','15:00-16:00','16:00-17:00'] },
  ]);

  private authHeaders(): HttpHeaders {
    const token = this.authService.token();
    return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
  }

  ngOnInit(): void {
    const userId = this.authService.currentUser()?.id;
    const userEmail = (this.authService.userEmail() || '').toLowerCase();
    const headers = this.authHeaders();

    forkJoin({
      vets: this.vetService.getVets().pipe(catchError(() => of([]))),
      animals: this.http.get<any[]>('/api/v1/animals', { headers }).pipe(catchError(() => of([]))),
      ownerAppts: userId
        ? this.vetService.getAppointmentsByOwner(userId).pipe(catchError(() => of([])))
        : of([]),
    }).subscribe(({ vets, animals, ownerAppts }) => {
      this.animalsMap.set(new Map((animals as any[]).map(a => [a.id, a])));

      const matchedVet = userEmail ? (vets as any[]).find(v => (v.email || '').toLowerCase() === userEmail) : undefined;
      if (matchedVet?.id) {
        this.currentVetId.set(matchedVet.id);
        if (matchedVet.rating) this.vetRating.set(Number(matchedVet.rating));

        forkJoin({
          vetAppts: this.http.get<any[]>(`/api/v1/appointments/vet/${matchedVet.id}`, { headers }).pipe(catchError(() => of([]))),
          slots: this.vetService.getAllSlots(matchedVet.id).pipe(catchError(() => of([]))),
          availabilities: this.vetService.getVetAvailabilities(matchedVet.id).pipe(catchError(() => of([]))),
        }).subscribe(({ vetAppts, slots, availabilities }) => {
          this.allAppointments.set(vetAppts || []);
          this.slotsList.set(slots as any[]);
          
          // Load existing availabilities into the UI
          if (availabilities && availabilities.length > 0) {
            this.loadExistingAvailabilities(availabilities);
          }
        });
      } else {
        this.allAppointments.set([]);
      }
    });
  }

  private loadExistingAvailabilities(availabilities: VetAvailability[]): void {
    const dayOfWeekMap: Record<string, number> = {
      'MONDAY': 0,
      'TUESDAY': 1,
      'WEDNESDAY': 2,
      'THURSDAY': 3,
      'FRIDAY': 4,
      'SATURDAY': 5,
      'SUNDAY': 6
    };

    const currentAvails = this.availabilities().map(d => ({ ...d, selectedSlots: [] as string[], enabled: false }));
    const byDay = new Map<number, VetAvailability[]>();
    for (const avail of availabilities) {
      const dayIndex = dayOfWeekMap[avail.dayOfWeek];
      if (dayIndex === undefined) continue;
      if (!byDay.has(dayIndex)) byDay.set(dayIndex, []);
      byDay.get(dayIndex)!.push(avail);
    }

    byDay.forEach((dayAvails, dayIndex) => {
      if (dayIndex < 0 || dayIndex >= currentAvails.length) return;
      const slots = new Set<string>();
      let enabled = false;
      for (const avail of dayAvails) {
        if (avail.enabled) enabled = true;
        const start = this.toMinutes(avail.startTime.substring(0, 5));
        const end = this.toMinutes(avail.endTime.substring(0, 5));
        const step = avail.slotDurationMinutes || 60;
        for (let t = start; t + step <= end; t += step) {
          const s = this.fromMinutes(t);
          const e = this.fromMinutes(t + step);
          const key = `${s}-${e}`;
          if (this.slotOptions.some(o => o.value === key)) slots.add(key);
        }
      }
      currentAvails[dayIndex].enabled = enabled;
      currentAvails[dayIndex].selectedSlots = this.slotOptions.map(o => o.value).filter(v => slots.has(v));
    });

    // Keep default selection for days with no saved availability (but keep them disabled as before)
    this.availabilities.set(currentAvails.map((d, i) => {
      const had = byDay.has(i);
      if (had) return d;
      const def = this.defaultSelectedSlotsForDay(i);
      return { ...d, enabled: this.defaultEnabledForDay(i), selectedSlots: def };
    }));
  }

  private defaultSelectedSlotsForDay(dayIndex: number): string[] {
    if (dayIndex === 4) return this.slotOptions.filter(o => o.start >= '08:00' && o.end <= '14:00').map(o => o.value);
    return this.slotOptions.map(o => o.value);
  }

  private defaultEnabledForDay(dayIndex: number): boolean {
    return dayIndex >= 0 && dayIndex <= 4;
  }

  eventsForCell(dayIndex: number, hour: number): ScheduleEvent[] {
    return this.weekEvents().filter(e => e.dayIndex === dayIndex && e.startHour === hour);
  }

  formatHour(h: number): string {
    return `${h < 10 ? '0' : ''}${h}:00`;
  }

  toggleSlotPicker(dayIndex: number): void {
    if (!this.masterAvailable()) {
      this.toast.show('Activez “Disponible” pour modifier les créneaux.', 'info');
      return;
    }
    this.openSlotPickerDay.set(this.openSlotPickerDay() === dayIndex ? null : dayIndex);
  }

  toggleMasterAvailability(): void {
    this.onMasterAvailabilityChange(!this.masterAvailable());
  }

  onMasterAvailabilityChange(next: boolean): void {
    this.masterAvailable.set(next);
    this.openSlotPickerDay.set(null);
    if (next) {
      this.toast.show('Disponibilité activée.', 'success');
    } else {
      this.availabilities.update(days => days.map(d => ({ ...d, enabled: false })));
      this.toast.show('Mode indisponible : créneaux désactivés.', 'info');
    }
  }

  isSlotSelected(day: DayAvailability, slotValue: string): boolean {
    return day.selectedSlots.includes(slotValue);
  }

  toggleSlot(dayIndex: number, slotValue: string, checked: boolean): void {
    if (!this.masterAvailable()) {
      this.toast.show('Activez “Disponible” avant de choisir des créneaux.', 'info');
      return;
    }
    this.availabilities.update(days => days.map(d => {
      if (d.dayIndex !== dayIndex) return d;
      const set = new Set(d.selectedSlots);
      if (checked) set.add(slotValue); else set.delete(slotValue);
      const ordered = this.slotOptions.map(o => o.value).filter(v => set.has(v));
      return { ...d, selectedSlots: ordered };
    }));
  }

  onDayEnabledChange(dayIndex: number, enabled: boolean): void {
    if (!this.masterAvailable() && enabled) {
      this.toast.show('Activez “Disponible” d’abord.', 'info');
      this.availabilities.update(days => days.map(d => d.dayIndex === dayIndex ? { ...d, enabled: false } : d));
      return;
    }
    this.availabilities.update(days => days.map(d => d.dayIndex === dayIndex ? { ...d, enabled } : d));
    if (!enabled && this.openSlotPickerDay() === dayIndex) this.openSlotPickerDay.set(null);
  }

  slotSummary(day: DayAvailability): string {
    if (day.selectedSlots.length === 0) return 'Choisir des créneaux';
    const selected = this.slotOptions.filter(o => day.selectedSlots.includes(o.value));
    const first = selected[0];
    const last = selected[selected.length - 1];
    if (!first || !last) return 'Choisir des créneaux';
    if (selected.length === 1) return first.label;
    return `${first.start.replace(':', 'h')} - ${last.end.replace(':', 'h')}`;
  }

  shiftWeek(delta: number): void {
    const next = new Date(this.weekStart());
    next.setDate(next.getDate() + delta * 7);
    this.weekStart.set(next);
  }

  goToToday(): void {
    this.weekStart.set(this.getMonday(new Date()));
  }

  confirmVisit(appointmentId: number): void {
    this.vetService.confirmAppointment(appointmentId).subscribe({
      next: () => {
        this.toast.show('Rendez-vous confirmé.', 'success');
        this.ngOnInit();
      },
      error: () => this.toast.show('Confirmation impossible.', 'error')
    });
  }

  completeVisit(appointmentId: number): void {
    this.vetService.completeAppointment(appointmentId).subscribe({
      next: () => {
        this.toast.show('Visite terminée.', 'success');
        this.ngOnInit();
      },
      error: () => this.toast.show('Action impossible.', 'error')
    });
  }

    cancelVisit(appointmentId: number): void {
    if (!confirm('Annuler ce rendez-vous ?')) return;
    this.vetService.cancelAppointment(appointmentId).subscribe({
      next: () => {
        this.toast.show('Rendez-vous annulé.', 'success');
        this.closeApptDetails();
        this.ngOnInit();
      },
      error: () => this.toast.show('Annulation impossible.', 'error')
    });
  }

  rejectVisit(appointmentId: number): void {
    const reason = prompt('Motif du refus (optionnel) :') || '';
    this.vetService.rejectAppointment(appointmentId, reason).subscribe({
      next: () => {
        this.toast.show('Demande refusée.', 'success');
        this.closeApptDetails();
        this.ngOnInit();
      },
      error: () => this.toast.show('Refus impossible. Réessayez.', 'error')
    });
  }

  /* ── Détails d'un rendez-vous : données lues depuis PostgreSQL ── */
  openApptDetails(ev: ScheduleEvent): void {
    this.showDetailModal.set(true);
    this.detailLoading.set(true);
    this.detailAppointment.set(null);
    this.vetService.getAppointment(ev.id).subscribe({
      next: (appt) => {
        this.detailAppointment.set(appt);
        this.detailLoading.set(false);
      },
      error: () => {
        // Repli sur les données déjà chargées depuis PostgreSQL
        const cached = this.allAppointments().find(a => a.id === ev.id) || null;
        this.detailAppointment.set(cached);
        this.detailLoading.set(false);
        if (!cached) {
          this.toast.show('Chargement du rendez-vous impossible.', 'error');
        }
      }
    });
  }

  closeApptDetails(): void {
    this.showDetailModal.set(false);
    this.detailAppointment.set(null);
  }

  detailPetName(appt: any): string {
    const pet = appt?.petId ? this.animalsMap().get(appt.petId) : null;
    return pet?.name || appt?.patientName || 'Animal sans nom';
  }

  detailPetPhoto(appt: any): string {
    const pet = appt?.petId ? this.animalsMap().get(appt.petId) : null;
    const url = pet?.photoUrl ? String(pet.photoUrl).split('#')[0].trim() : '';
    return url || 'assets/images/buddy-avatar.png';
  }

  onAvatarErr(event: Event): void {
    (event.target as HTMLImageElement).src = 'assets/images/buddy-avatar.png';
  }

  detailOwnerName(appt: any): string {
    const pet = appt?.petId ? this.animalsMap().get(appt.petId) : null;
    return pet?.ownerName || (appt?.ownerId ? 'Propriétaire' : '—');
  }

  detailStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      PENDING: 'En attente',
      CONFIRMED: 'Confirmé',
      CANCELLED: 'Annulé',
      LATE_CANCELLED: 'Annulé tardivement',
      COMPLETED: 'Terminé',
      CHECKED_IN: 'Enregistré',
    };
    return labels[(status || '').toUpperCase()] || (status || '—');
  }

  consultationTypeLabel(type?: string): string {
    if (!type) return '—';
    const labels: Record<string, string> = {
      GENERAL: 'Contrôle général',
      SURGERY: 'Chirurgie',
      DERMATOLOGY: 'Dermatologie',
      CARDIOLOGY: 'Cardiologie',
      ORTHOPEDICS: 'Orthopédie',
      OPHTHALMOLOGY: 'Ophtalmologie',
      DENTISTRY: 'Dentisterie',
      EMERGENCY: 'Urgence',
      VACCINATION: 'Vaccination'
    };
    return labels[type.toUpperCase()] || type;
  }

  formatDetailDate(value: string): string {
    const d = value ? new Date(value) : null;
    if (!d || isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('fr-FR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
  }

  formatDetailTime(value: string): string {
    const d = value ? new Date(value) : null;
    if (!d || isNaN(d.getTime())) return '—';
    return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }

  formatDetailDateTime(value: string): string {
    const d = value ? new Date(value) : null;
    if (!d || isNaN(d.getTime())) return '—';
    return `${d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })} ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
  }

  blockSlot(slot: any): void {
    if ((slot.status || '').toUpperCase() === 'BOOKED') {
      this.toast.show('Créneau réservé : blocage impossible.', 'info');
      return;
    }
    this.vetService.blockSlot(slot.id).subscribe({
      next: () => {
        this.toast.show('Créneau bloqué.', 'success');
        this.reloadSlots();
      },
      error: () => this.toast.show('Blocage impossible.', 'error')
    });
  }

  openSlot(slot: any): void {
    this.vetService.openSlot(slot.id).subscribe({
      next: () => {
        this.toast.show('Créneau rouvert.', 'success');
        this.reloadSlots();
      },
      error: () => this.toast.show('Réouverture impossible.', 'error')
    });
  }

  private reloadSlots(): void {
    const vetId = this.currentVetId();
    if (!vetId) return;
    this.vetService.getAllSlots(vetId).pipe(catchError(() => of([])))
      .subscribe(slots => this.slotsList.set(slots as any[]));
  }

  slotTimeLabel(slot: any): string {
    const start = ((slot.startTime || '').split('T')[1] || '').slice(0, 5);
    const end = ((slot.endTime || '').split('T')[1] || '').slice(0, 5);
    return `${start} - ${end}`;
  }

  slotDateLabel(slot: any): string {
    return (slot.startTime || '').split('T')[0];
  }

  slotStatusLabel(status: string): string {
    switch ((status || '').toUpperCase()) {
      case 'AVAILABLE': return 'Disponible';
      case 'BOOKED':    return 'Réservé';
      case 'BLOCKED':   return 'Bloqué';
      default:          return status || '—';
    }
  }

  saveAvailabilities(): void {
    const vetId = this.currentVetId();
    if (!vetId) {
      const user = this.authService.currentUser();
      if (!user?.email) {
        this.toast.show('Session expirée. Reconnectez-vous.', 'error');
        return;
      }
      this.savingSlots.set(true);
      this.http.post<any>('/api/v1/vets', {
        firstName: user.prenom || 'Vétérinaire',
        lastName: user.nom || 'MediVet',
        email: user.email,
        phone: user.telephone || '',
        clinicName: `Clinique Dr. ${user.nom || user.prenom || 'MediVet'}`,
        address: user.adresse || '',
        city: user.adresse || 'Paris',
        consultationType: 'GENERAL'
      }, { headers: this.authHeaders() }).pipe(
        catchError(() => of(null))
      ).subscribe(createdVet => {
        if (createdVet?.id) {
          this.currentVetId.set(createdVet.id);
          this.persistAvailabilitiesForVet(createdVet.id);
        } else {
          this.savingSlots.set(false);
          this.toast.show('Création du profil impossible.', 'error');
        }
      });
      return;
    }
    this.persistAvailabilitiesForVet(vetId);
  }

  private persistAvailabilitiesForVet(vetId: number): void {
    const availabilityRequests: VetAvailabilityRequest[] = [];
    const dayOfWeekMap: DayOfWeek[] = [
      DayOfWeek.MONDAY,
      DayOfWeek.TUESDAY,
      DayOfWeek.WEDNESDAY,
      DayOfWeek.THURSDAY,
      DayOfWeek.FRIDAY,
      DayOfWeek.SATURDAY,
      DayOfWeek.SUNDAY
    ];

    this.availabilities().forEach((day) => {
      if (!day.enabled) return;
      for (const slotValue of day.selectedSlots) {
        const opt = this.slotOptions.find(o => o.value === slotValue);
        if (!opt) continue;
        availabilityRequests.push({
          dayOfWeek: dayOfWeekMap[day.dayIndex],
          startTime: opt.start + ':00',
          endTime: opt.end + ':00',
          slotDurationMinutes: 60,
          enabled: true
        });
      }
    });

    if (availabilityRequests.length === 0) {
      this.savingSlots.set(false);
      this.toast.show('Aucun créneau sélectionné.', 'info');
      return;
    }

    this.savingSlots.set(true);
    this.vetService.saveVetAvailabilities(vetId, availabilityRequests).pipe(
      catchError(() => {
        this.savingSlots.set(false);
        this.toast.show('Enregistrement impossible. Réessayez.', 'error');
        return of([]);
      })
    ).subscribe(savedAvailabilities => {
      this.savingSlots.set(false);
      if (savedAvailabilities.length > 0) {
        this.openSlotPickerDay.set(null);
        this.toast.show('Créneaux enregistrés.', 'success');

        // Reload slots to reflect the new schedule
        this.vetService.getAllSlots(vetId).pipe(catchError(() => of([])))
          .subscribe(slots => {
            this.slotsList.set(slots as any[]);
            this.ngOnInit();
          });
      }
    });
  }

  private toMinutes(value: string): number {
    const [h, m] = (value || '').split(':').map(Number);
    return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
  }

  private fromMinutes(total: number): string {
    const h = Math.floor(total / 60);
    const m = total % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  onHeroImgErr(event: Event): void {
    (event.target as HTMLImageElement).src = 'assets/images/dogcat.png';
  }

  private getMonday(date: Date): Date {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    d.setDate(diff);
    d.setHours(0, 0, 0, 0);
    return d;
  }

  private toIsoDate(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}
