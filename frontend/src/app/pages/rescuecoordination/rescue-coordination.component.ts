import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  OnDestroy,
  OnInit,
  signal,
  ViewChild,
  computed,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import * as L from 'leaflet';
import { RescueService } from '../../services/rescue.service';
import { formatRoleLabel } from '../../utils/display-labels';

export interface RescueMission {
  id: number;
  title: string;
  location: string;
  timeAgo: string;
  priority: 'High Priority' | 'Medium' | 'Low';
  status: 'Assigned' | 'In Progress' | 'Pending';
  image: string;
  coords: [number, number];
  assignedResponder?: string;
}

export interface Responder {
  id: number;
  name: string;
  role: string;
  avatar: string;
  status: 'Available' | 'Busy';
  currentMission: string;
}

export interface TimelineEvent {
  id: number;
  time: string;
  title: string;
  desc: string;
  color: string;
}

@Component({
  selector: 'app-rescue-coordination',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './rescue-coordination.component.html',
  styleUrls: ['./rescue-coordination.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RescueCoordinationComponent implements OnInit, OnDestroy {
  readonly roleLabel = formatRoleLabel;

  private readonly rescueService = inject(RescueService);
  @ViewChild('rescueMap') private mapContainer?: ElementRef<HTMLDivElement>;
  private map?: L.Map;
  private missionMarkersLayer = L.layerGroup();
  private routeLayers = L.layerGroup();
  private redPinIcon?: L.DivIcon;
  private orangePinIcon?: L.DivIcon;
  private greenPinIcon?: L.DivIcon;
  private waypointIcon?: L.DivIcon;
  private clinicBadgeIcon?: L.DivIcon;

  // KPIs — tous lus depuis la base de données PostgreSQL via /api/v1/missions/kpis
  readonly activeMissionsCount = signal(0);
  readonly availableRespondersCount = signal(0);
  readonly rescuedTodayCount = signal(0);
  readonly avgResponseTime = signal('--');

  showAllMissions = false;

  // Missions réelles chargées depuis PostgreSQL (rescue_db)
  readonly missions = signal<RescueMission[]>([]);

  readonly displayedMissions = computed(() => {
    return this.showAllMissions ? this.missions() : this.missions().slice(0, 3);
  });

  // Intervenants réels chargés depuis PostgreSQL (rescue_db)
  readonly responders = signal<Responder[]>([]);

  // Événements timeline réels chargés depuis PostgreSQL (rescue_db)
  readonly timelineEvents = signal<TimelineEvent[]>([]);

  // Modals state
  readonly isCreateModalOpen = signal(false);
  readonly isAssignModalOpen = signal(false);
  readonly selectedResponder = signal<Responder | null>(null);
  readonly selectedMissionIdToAssign = signal<number | null>(null);

  newMission = {
    title: '',
    location: '',
    priority: 'High Priority' as 'High Priority' | 'Medium' | 'Low',
    responderId: null as number | null,
    description: '',
    species: 'Chien',
    latitude: 34.747,
    longitude: 10.758,
  };

  constructor() {
    afterNextRender(() => {
      this.initMap();
    });
  }

  missionStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      Assigned: 'Assignée',
      'In Progress': 'En cours',
      Pending: 'En attente',
      Completed: 'Terminée',
    };
    return labels[status] || 'En attente';
  }

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.rescueService.getMissions().subscribe({
      next: (data) => {
        this.missions.set(data || []);
        this.activeMissionsCount.set((data || []).length);
        this.renderMissionMarkers();
      },
      error: (err) => {
        console.error('Erreur chargement missions PostgreSQL:', err);
        this.missions.set([]);
        this.activeMissionsCount.set(0);
      },
    });

    this.rescueService.getKpis().subscribe({
      next: (kpis) => {
        if (kpis) {
          this.availableRespondersCount.set(kpis.respondersAvailable ?? 0);
          this.rescuedTodayCount.set(kpis.rescuedToday ?? 0);
          this.avgResponseTime.set(kpis.avgResponseTime ?? '--');
        }
      },
      error: () => { },
    });

    this.rescueService.getResponders().subscribe({
      next: (resps) => {
        this.responders.set(resps || []);
      },
      error: () => {
        this.responders.set([]);
      },
    });

    this.rescueService.getEvents().subscribe({
      next: (evts) => {
        this.timelineEvents.set(evts || []);
      },
      error: () => {
        this.timelineEvents.set([]);
      },
    });
  }

  ngOnDestroy(): void {
    if (this.map) {
      this.map.remove();
    }
  }

  private initMap(): void {
    if (!this.mapContainer?.nativeElement) return;

    const sfaxCenter: L.LatLngExpression = [34.742, 10.762];

    this.map = L.map(this.mapContainer.nativeElement, {
      center: sfaxCenter,
      zoom: 13,
      zoomControl: false,
    });

    // OpenStreetMap tiles - free, no API key required
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(this.map);

    // Helper for Teardrop Pins matching the exact design
    const createTeardropPin = (color: string, glyphSvg: string) => {
      return L.divIcon({
        className: 'custom-teardrop-pin',
        iconSize: [42, 54],
        iconAnchor: [21, 52],
        popupAnchor: [0, -48],
        html: `
          <div style="position: relative; width: 42px; height: 54px; filter: drop-shadow(0 6px 10px rgba(0,0,0,0.22)); cursor: pointer; transition: transform 0.2s;" onmouseover="this.style.transform='scale(1.1)'" onmouseout="this.style.transform='scale(1)'">
            <svg width="42" height="54" viewBox="0 0 42 54" fill="none">
              <path d="M21 0 C9.4 0 0 9.4 0 21 C0 35 21 54 21 54 C21 54 42 35 42 21 C42 9.4 32.6 0 21 0 Z" fill="${color}" stroke="#ffffff" stroke-width="2.2"/>
              <circle cx="21" cy="21" r="13" fill="#ffffff"/>
            </svg>
            <div style="position: absolute; top: 9px; left: 9px; width: 24px; height: 24px; display: grid; place-items: center;">
              ${glyphSvg}
            </div>
          </div>
        `,
      });
    };

    // Red High Priority Pin (exclamation mark)
    const redPin = createTeardropPin(
      '#e53935',
      `<svg width="18" height="18" viewBox="0 0 24 24" fill="#e53935">
        <path d="M11 4h2v11h-2z"/>
        <circle cx="12" cy="19" r="1.8"/>
      </svg>`,
    );

    // Orange In Progress Pin (clock icon)
    const orangePin = createTeardropPin(
      '#f59e0b',
      `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2.6" stroke-linecap="round">
        <circle cx="12" cy="12" r="9"/>
        <polyline points="12 7 12 12 15 14"/>
      </svg>`,
    );

    // Green Assigned Pin (paw icon)
    const greenPin = createTeardropPin(
      '#10b981',
      `<svg width="16" height="16" viewBox="0 0 24 24" fill="#10b981">
        <circle cx="7" cy="8" r="1.8"/><circle cx="17" cy="8" r="1.8"/>
        <circle cx="5" cy="13" r="1.4"/><circle cx="19" cy="13" r="1.4"/>
        <path d="M12 11c-2.4 0-4.6 1.6-4.6 3.8s1.6 3.8 4.6 3.8 4.6-1.6 4.6-3.8-2.2-3.8-4.6-3.8z"/>
      </svg>`,
    );

    // Waypoint circle icon (blue outer ring, white fill, blue center)
    this.waypointIcon = L.divIcon({
      className: 'waypoint-pin',
      iconSize: [20, 20],
      iconAnchor: [10, 10],
      html: `
        <div style="width: 20px; height: 20px; border-radius: 50%; background: #ffffff; border: 3.5px solid #2563eb; display: grid; place-items: center; box-shadow: 0 2px 8px rgba(37,99,235,0.45);">
          <div style="width: 6px; height: 6px; border-radius: 50%; background: #2563eb;"></div>
        </div>
      `,
    });

    // Coastal clinic/tools green badge
    this.clinicBadgeIcon = L.divIcon({
      className: 'clinic-badge-pin',
      iconSize: [34, 34],
      iconAnchor: [17, 17],
      html: `
        <div style="width: 34px; height: 34px; border-radius: 50%; background: #10b981; border: 2.5px solid #ffffff; display: grid; place-items: center; box-shadow: 0 4px 10px rgba(0,0,0,0.2); color: #ffffff;">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
            <circle cx="7" cy="8" r="1.8"/><circle cx="17" cy="8" r="1.8"/>
            <circle cx="5" cy="13" r="1.4"/><circle cx="19" cy="13" r="1.4"/>
            <path d="M12 11c-2.4 0-4.6 1.6-4.6 3.8s1.6 3.8 4.6 3.8 4.6-1.6 4.6-3.8-2.2-3.8-4.6-3.8z"/>
          </svg>
        </div>
      `,
    });

    // Center "Sfax" Text Label
    const sfaxLabelIcon = L.divIcon({
      className: 'sfax-center-label',
      iconSize: [120, 36],
      iconAnchor: [60, 18],
      html: `
        <div style="font-size: 24px; font-weight: 800; color: #0f172a; text-align: center; letter-spacing: -0.5px; text-shadow: 0 0 8px #ffffff, 0 0 14px #ffffff, 0 1px 3px rgba(0,0,0,0.25); pointer-events: none;">
          Sfax
        </div>
      `,
    });

    // 1. Label Center "Sfax"
    L.marker([34.743, 10.756], { icon: sfaxLabelIcon, interactive: false }).addTo(this.map);

    this.redPinIcon = redPin;
    this.orangePinIcon = orangePin;
    this.greenPinIcon = greenPin;
    this.missionMarkersLayer.addTo(this.map);
    this.routeLayers.addTo(this.map);

    // Render initial real markers from PostgreSQL
    this.renderMissionMarkers();
  }

  private createAmbulanceIcon(rotateDeg: number = 0): L.DivIcon {
    return L.divIcon({
      className: 'custom-ambulance-pin',
      iconSize: [46, 32],
      iconAnchor: [23, 16],
      popupAnchor: [0, -18],
      html: `
        <div style="filter: drop-shadow(0 4px 8px rgba(0,0,0,0.22)); transform: rotate(${rotateDeg}deg); cursor: pointer;">
          <svg width="46" height="30" viewBox="0 0 54 34" fill="none">
            <rect x="2" y="6" width="38" height="22" rx="5" fill="#ffffff" stroke="#94a3b8" stroke-width="1.2"/>
            <path d="M40 10 L48 16 L48 28 L40 28 Z" fill="#ffffff" stroke="#94a3b8" stroke-width="1.2"/>
            <path d="M41 12 L46 16 L41 16 Z" fill="#93c5fd"/>
            <rect x="25" y="9" width="11" height="8" rx="1.5" fill="#93c5fd"/>
            <rect x="13" y="14" width="8" height="6" fill="#ef4444" rx="0.5"/>
            <rect x="15" y="12" width="4" height="10" fill="#ef4444" rx="0.5"/>
            <circle cx="17" cy="17" r="5" fill="none" stroke="#ef4444" stroke-width="0.8"/>
            <rect x="19" y="3" width="7" height="3.5" rx="1.7" fill="#ef4444"/>
            <circle cx="12" cy="28" r="4.5" fill="#1e293b"/>
            <circle cx="12" cy="28" r="2" fill="#cbd5e1"/>
            <circle cx="41" cy="28" r="4.5" fill="#1e293b"/>
            <circle cx="41" cy="28" r="2" fill="#cbd5e1"/>
          </svg>
        </div>
      `,
    });
  }

  private renderMissionMarkers(): void {
    if (!this.map || !this.redPinIcon || !this.orangePinIcon || !this.greenPinIcon) return;
    this.missionMarkersLayer.clearLayers();
    this.routeLayers.clearLayers();

    const currentMissions = this.missions();
    if (!currentMissions || currentMissions.length === 0) {
      return;
    }

    let hasRouteRendered = false;

    for (const mission of currentMissions) {
      if (!mission.coords || mission.coords.length < 2) continue;
      const isHigh = mission.priority === 'High Priority';
      const isInProg = mission.status === 'In Progress';
      const icon = isHigh ? this.redPinIcon : isInProg ? this.orangePinIcon : this.greenPinIcon;

      // 1. Marqueur réel de la mission
      L.marker([mission.coords[0], mission.coords[1]], { icon })
        .bindPopup(`
          <div style="font-family: inherit; padding: 4px; min-width: 170px;">
            <b style="font-size: 14px; color: #0f172a;">${mission.title}</b><br>
            <span style="color: #64748b; font-size: 12px;">📍 ${mission.location}</span><br>
            <div style="margin-top: 6px; display: flex; align-items: center; justify-content: space-between;">
              <span style="background: ${isInProg ? '#fef3c7' : isHigh ? '#fee2e2' : '#ecfdf5'}; color: ${isInProg ? '#d97706' : isHigh ? '#dc2626' : '#059669'}; font-weight: 600; font-size: 11px; padding: 2px 8px; border-radius: 12px;">
                ${this.missionStatusLabel(mission.status)}
              </span>
              <span style="color: #94a3b8; font-size: 11px;">${mission.timeAgo}</span>
            </div>
          </div>
        `)
        .addTo(this.missionMarkersLayer);

      // 2. Trajet dynamique et Ambulance uniquement si la mission est active
      if (!hasRouteRendered && (isInProg || mission.status === 'Assigned' || isHigh)) {
        hasRouteRendered = true;
        const targetLat = mission.coords[0];
        const targetLng = mission.coords[1];

        // Base de départ / Relais (centre Sfax / clinique)
        const startLat = 34.736;
        const startLng = 10.748;
        const midLat = startLat + (targetLat - startLat) * 0.48 + 0.003;
        const midLng = startLng + (targetLng - startLng) * 0.48 - 0.003;

        // Waypoint départ
        if (this.waypointIcon) {
          L.marker([startLat, startLng], { icon: this.waypointIcon })
            .bindPopup(`<b>Point de départ</b><br>Base d'intervention mobile`)
            .addTo(this.routeLayers);
        }

        if (this.clinicBadgeIcon) {
          L.marker([34.744, 10.760], { icon: this.clinicBadgeIcon })
            .bindPopup(`<b>Point de relais</b><br>Base de coordination`)
            .addTo(this.routeLayers);
        }

        // Ligne de trajet dynamique (bleu pointillé) — reste sur la terre
        const routeCoords: L.LatLngExpression[] = [
          [startLat, startLng],
          [targetLat, targetLng],
        ];

        L.polyline(routeCoords, {
          color: '#2563eb',
          weight: 4,
          opacity: 0.85,
          dashArray: '8, 8',
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(this.routeLayers);

        // Position de l'ambulance le long du trajet (65% vers la cible)
        const ambLat = startLat + (targetLat - startLat) * 0.65;
        const ambLng = startLng + (targetLng - startLng) * 0.65;

        // Angle de rotation de l'ambulance
        const angleRad = Math.atan2(targetLat - startLat, targetLng - startLng);
        const angleDeg = (angleRad * 180 / Math.PI) - 90;

        // Estimation du temps restant basé sur la distance
        const distKm = Math.sqrt(Math.pow((targetLat - ambLat) * 111, 2) + Math.pow((targetLng - ambLng) * 85, 2));
        const etaMins = Math.max(2, Math.round(distKm * 2.5));

        L.marker([ambLat, ambLng], { icon: this.createAmbulanceIcon(angleDeg) })
          .bindPopup(`
            <div style="font-family: inherit; padding: 4px; min-width: 180px;">
              <b style="color: #1e293b; font-size: 13px;">🚑 Ambulance Médicale</b><br>
              <span style="color: #2563eb; font-weight: 600; font-size: 12px;">En route vers : ${mission.title}</span><br>
              <div style="color: #64748b; font-size: 11px; margin-top: 3px;">📍 ${mission.location}</div>
              <div style="color: #059669; font-weight: 600; font-size: 11px; margin-top: 3px;">
                ⏱️ Temps restant estimé : <b>~${etaMins} min</b> (${distKm.toFixed(1)} km)
              </div>
              <div style="color: #64748b; font-size: 11px; margin-top: 2px;">Statut : <b>${this.missionStatusLabel(mission.status)}</b></div>
            </div>
          `)
          .addTo(this.routeLayers);
      }
    }
  }

  zoomIn(): void {
    if (this.map) this.map.zoomIn();
  }

  zoomOut(): void {
    if (this.map) this.map.zoomOut();
  }

  locateSfax(): void {
    if (this.map) this.map.setView([34.747, 10.758], 13);
  }

  openCreateModal(): void {
    this.newMission = {
      title: '',
      location: '',
      priority: 'High Priority',
      responderId: null,
      description: '',
      species: 'Chien',
      latitude: this.map?.getCenter().lat ?? 34.747,
      longitude: this.map?.getCenter().lng ?? 10.758,
    };
    this.isCreateModalOpen.set(true);
  }

  closeCreateModal(): void {
    this.isCreateModalOpen.set(false);
  }

  submitCreateMission(event: Event): void {
    event.preventDefault();
    if (!this.newMission.title || !this.newMission.location) return;

    // Sauvegarde réelle dans PostgreSQL via rescuecoordination-service
    this.rescueService
      .createMission({
        title: this.newMission.title,
        location: this.newMission.location,
        priority: this.newMission.priority,
        responderId: this.newMission.responderId,
        description: this.newMission.description,
        species: this.newMission.species,
        latitude: this.newMission.latitude,
        longitude: this.newMission.longitude,
      })
      .subscribe({
        next: (created) => {
          this.loadData();
        },
        error: (err) => {
          console.error('Erreur création mission PostgreSQL:', err);
        },
      });

    this.closeCreateModal();
  }

  openAssignModal(responder: Responder): void {
    this.selectedResponder.set(responder);
    this.selectedMissionIdToAssign.set(this.missions()[0]?.id ?? null);
    this.isAssignModalOpen.set(true);
  }

  closeAssignModal(): void {
    this.isAssignModalOpen.set(false);
    this.selectedResponder.set(null);
  }

  confirmAssignment(): void {
    const resp = this.selectedResponder();
    const missionId = this.selectedMissionIdToAssign();
    if (!resp || !missionId) return;

    // Sauvegarde réelle dans PostgreSQL via rescuecoordination-service
    this.rescueService.assignMission(missionId, resp.id).subscribe({
      next: () => {
        this.loadData();
      },
      error: (err) => {
        console.error('Erreur assignation mission PostgreSQL:', err);
      },
    });

    this.closeAssignModal();
  }
}
