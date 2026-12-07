import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { NavTab, SidebarComponent } from '../../components/layout/sidebar/sidebar.component';
import { AdminDashboardService, AdminDashboardSnapshot } from '../../services/admin-dashboard.service';
import { AuthService } from '../../services/auth.service';

type NavItemId = 'dashboard' | 'roles' | 'reports' | 'adoptions' | 'statistics' | 'audit' | 'notifications' | 'settings';
type ChartPeriod = '6M' | '1Y' | 'ALL';
type MetricKind = 'users' | 'reports' | 'missions' | 'adoptions';

interface AdminNavItem {
  id: NavItemId;
  label: string;
}

interface DashboardMetric {
  id: MetricKind;
  label: string;
  value: string;
  trend: string;
  trendPositive: boolean;
}

interface ActivityItem {
  id: string;
  title: string;
  description: string;
  date: Date;
  image: string;
}

interface ActivityMonth {
  key: string;
  label: string;
  total: number;
}

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, SidebarComponent],
  templateUrl: './admin-dashboard.component.html',
  styleUrl: './admin-dashboard.component.scss'
})
export class AdminDashboardComponent implements OnInit {
  private readonly dashboardService = inject(AdminDashboardService);
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly snapshot = signal<AdminDashboardSnapshot | null>(null);
  readonly loading = signal(true);
  readonly previewMode = signal(false);
  readonly notificationsOpen = signal(false);
  readonly selectedNav = signal<NavItemId>('dashboard');
  readonly searchQuery = signal('');
  readonly chartPeriod = signal<ChartPeriod>('1Y');
  readonly unreadCount = computed(() => this.auth.unreadNotificationsCount());
  readonly currentName = computed(() => {
    const user = this.auth.currentUser();
    return [user?.prenom, user?.nom].filter(Boolean).join(' ') || user?.name || 'Administrateur';
  });
  readonly firstName = computed(() => this.auth.currentUser()?.prenom || 'Administrateur');
  readonly currentAvatar = this.auth.userAvatar;

  readonly navItems: AdminNavItem[] = [
    { id: 'dashboard', label: 'Tableau de bord' },
    { id: 'roles', label: 'Utilisateurs et rôles' },
    { id: 'reports', label: 'Signalements' },
    { id: 'adoptions', label: 'Annonces d’adoption' },
    { id: 'statistics', label: 'Statistiques' },
    { id: 'audit', label: 'Journal d’audit' },
    { id: 'notifications', label: 'Notifications' },
    { id: 'settings', label: 'Paramètres' }
  ];

  readonly hasUnavailableSources = computed(() => {
    const data = this.snapshot();
    return !!data && Object.values(data).some(source => !source.available);
  });

  readonly metrics = computed<DashboardMetric[]>(() => {
    const data = this.snapshot();
    if (!data) {
      return [
        { id: 'users', label: 'Utilisateurs', value: '—', trend: '', trendPositive: true },
        { id: 'reports', label: 'Signalements actifs', value: '—', trend: '', trendPositive: true },
        { id: 'missions', label: 'Missions de sauvetage', value: '—', trend: '', trendPositive: true },
        { id: 'adoptions', label: 'Adoptions finalisées', value: '—', trend: '', trendPositive: true }
      ];
    }

    const vetsCount = data.users.items.filter(u => (u.role || '').toUpperCase() === 'VETERINAIRE').length;
    const pharmaCount = data.users.items.filter(u => (u.role || '').toUpperCase() === 'PHARMACIE').length;
    const activeReports = data.reports.items.filter(report =>
      ['NOUVEAU', 'QUALIFIE', 'ATTRIBUE', 'EN_COURS'].includes(this.normalize(report.status))
    );
    const activeMissions = data.missions.items.filter(mission =>
      ['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'ESCALATED', 'NOUVEAU', 'ATTRIBUE', 'EN_COURS'].includes(this.normalize(mission.status))
    );
    const completedMissions = data.missions.items.filter(mission =>
      ['COMPLETED', 'TERMINEE', 'TERMINE'].includes(this.normalize(mission.status))
    );
    const activeAnnouncements = data.announcements.items.filter(announcement =>
      ['ACTIVE', 'PUBLIEE', 'DISPONIBLE'].includes(this.normalize(announcement.statut))
    );
    const completedAdoptions = data.announcements.items.filter(announcement =>
      ['CLOTUREE', 'CLOSED', 'ADOPTED', 'TERMINEE'].includes(this.normalize(announcement.statut))
    );

    return [
      {
        id: 'users',
        label: 'Utilisateurs',
        value: this.metricValue(data.users.available, data.users.items.length),
        trend: `${vetsCount} vétérinaire(s) · ${pharmaCount} pharmacie(s)`,
        trendPositive: true
      },
      {
        id: 'reports',
        label: 'Signalements actifs',
        value: this.metricValue(data.reports.available, activeReports.length),
        trend: `${data.reports.items.length} signalement(s) au total`,
        trendPositive: true
      },
      {
        id: 'missions',
        label: 'Missions de sauvetage',
        value: this.metricValue(data.missions.available, activeMissions.length),
        trend: `${completedMissions.length} terminée(s)`,
        trendPositive: true
      },
      {
        id: 'adoptions',
        label: 'Adoptions finalisées',
        value: this.metricValue(data.announcements.available, completedAdoptions.length),
        trend: `${activeAnnouncements.length} annonce(s) publiée(s)`,
        trendPositive: true
      }
    ];
  });

  readonly activities = computed<ActivityItem[]>(() => {
    const data = this.snapshot();
    if (!data) return [];
    const fallbackImage = '/assets/images/profile-pets.png';
    const items: ActivityItem[] = [];

    data.users.items.forEach(user => {
      const date = this.parseDate(user.dateCreation);
      if (!date) return;
      items.push({
        id: `user-${user.id ?? user.email}`,
        title: `${user.prenom} ${user.nom}`.trim(),
        description: 'Nouveau compte utilisateur',
        date,
        image: user.avatarUrl || fallbackImage
      });
    });

    data.reports.items.forEach(report => {
      const date = this.parseDate(report.createdAt);
      if (!date) return;
      items.push({
        id: `report-${report.id}`,
        title: report.species || 'Animal signalé',
        description: 'Nouveau signalement enregistré',
        date,
        image: fallbackImage
      });
    });

    data.missionEvents.items.forEach(event => {
      const date = this.parseDate(event.occurredAt);
      if (!date) return;
      items.push({
        id: `mission-event-${event.id}`,
        title: event.title || 'Mission de sauvetage',
        description: event.desc || 'Activité de mission enregistrée',
        date,
        image: fallbackImage
      });
    });

    data.announcements.items.forEach(announcement => {
      const date = this.parseDate(announcement.createdAt);
      if (!date) return;
      items.push({
        id: `adoption-${announcement.id}`,
        title: announcement.nom || announcement.espece || 'Animal',
        description: 'Annonce d’adoption publiée',
        date,
        image: fallbackImage
      });
    });

    data.auditLogs.items.forEach(log => {
      const date = this.parseDate(log.createdAt);
      if (!date) return;
      items.push({
        id: `audit-${log.id}`,
        title: log.details || log.action || 'Action administrateur',
        description: [log.targetType, log.targetId ? `Réf. ${log.targetId}` : ''].filter(Boolean).join(' '),
        date,
        image: fallbackImage
      });
    });

    const query = this.searchQuery().trim().toLocaleLowerCase('fr');
    return items
      .filter(item => !query || `${item.title} ${item.description}`.toLocaleLowerCase('fr').includes(query))
      .sort((a, b) => b.date.getTime() - a.date.getTime())
      .slice(0, 5);
  });

  readonly chartMonths = computed<ActivityMonth[]>(() => {
    const data = this.snapshot();
    const dates = this.allActivityDates(data);
    const now = new Date();
    const currentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const minDate = dates.length ? new Date(Math.min(...dates.map(date => date.getTime()))) : currentMonth;
    const periodStart = this.chartPeriod() === '6M'
      ? new Date(now.getFullYear(), now.getMonth() - 5, 1)
      : this.chartPeriod() === '1Y'
        ? new Date(now.getFullYear(), now.getMonth() - 11, 1)
        : new Date(Math.max(minDate.getTime(), new Date(now.getFullYear(), now.getMonth() - 59, 1).getTime()));
    const start = new Date(periodStart.getFullYear(), periodStart.getMonth(), 1);
    const months: ActivityMonth[] = [];

    for (let cursor = start; cursor <= currentMonth; cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1)) {
      const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;
      const total = dates.filter(date => date.getFullYear() === cursor.getFullYear() && date.getMonth() === cursor.getMonth()).length;
      months.push({
        key,
        label: cursor.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', ''),
        total
      });
    }

    return months;
  });

  readonly chartPoints = computed(() => {
    const months = this.chartMonths();
    const max = Math.max(1, ...months.map(month => month.total));
    const left = 60;
    const right = 696;
    const baseline = 194;
    const usableHeight = 170;
    return months.map((month, index) => ({
      ...month,
      x: months.length <= 1 ? (left + right) / 2 : left + index * (right - left) / (months.length - 1),
      y: baseline - month.total / max * usableHeight
    }));
  });

  readonly chartLine = computed(() => this.chartPoints().map(point => `${point.x},${point.y}`).join(' '));
  readonly chartArea = computed(() => {
    const points = this.chartPoints();
    if (!points.length) return '';
    return `M ${points[0].x},194 L ${points.map(point => `${point.x},${point.y}`).join(' L ')} L ${points[points.length - 1].x},194 Z`;
  });
  readonly chartScale = computed(() => {
    const max = Math.max(1, ...this.chartMonths().map(month => month.total));
    return [1, 0.75, 0.5, 0.25, 0].map(ratio => ({
      label: String(Math.round(max * ratio)),
      y: 194 - ratio * 170
    }));
  });

  ngOnInit(): void {
    const previewMode = this.route.snapshot.data['preview'] === true;
    this.previewMode.set(previewMode);
    if (previewMode) {
      this.loading.set(false);
      return;
    }

    const role = (this.auth.currentUser()?.role || '').toUpperCase();
    if (role !== 'ADMINISTRATEUR' && role !== 'ADMIN') {
      this.router.navigateByUrl(role === 'VETERINAIRE' || role === 'VET' ? '/dashboard' : '/pets');
      return;
    }
    this.refresh();
  }

  refresh(): void {
    this.loading.set(true);
    this.dashboardService.loadSnapshot().subscribe({
      next: snapshot => {
        this.snapshot.set(snapshot);
        this.loading.set(false);
      },
      error: () => this.loading.set(false)
    });
  }

  activateNav(item: AdminNavItem): void {
    this.selectedNav.set(item.id);
    if (item.id === 'dashboard') {
      this.router.navigateByUrl(this.previewMode() ? '/admin/dashboard-preview' : '/admin/dashboard');
      return;
    }
    if (item.id === 'roles') {
      this.router.navigateByUrl('/admin/roles');
      return;
    }
    if (item.id === 'reports') {
      this.router.navigate(['/admin/moderation'], { queryParams: { tab: 'reports' } });
      return;
    }
    if (item.id === 'adoptions') {
      this.router.navigate(['/admin/moderation'], { queryParams: { tab: 'adoptions' } });
      return;
    }
    if (item.id === 'audit') {
      this.router.navigate(['/admin/moderation'], { queryParams: { tab: 'audit' } });
      return;
    }
    if (item.id === 'settings') {
      this.router.navigateByUrl('/profile');
      return;
    }
    if (item.id === 'notifications') {
      this.notificationsOpen.update(open => !open);
      return;
    }
    const targetId = item.id === 'statistics' ? 'statistics' : 'recent-activity';
    document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  setPeriod(period: ChartPeriod): void {
    this.chartPeriod.set(period);
  }

  onAdminSidebarTabChanged(tab: NavTab): void {
    if (tab === 'dashboard') {
      this.router.navigateByUrl(this.previewMode() ? '/admin/dashboard-preview' : '/admin/dashboard');
    } else if (tab === 'admin-roles') {
      this.router.navigateByUrl(this.previewMode() ? '/admin/moderation-preview' : '/admin/roles');
    } else if (tab === 'perfil') {
      this.router.navigateByUrl('/profile');
    }
  }

  toggleNotifications(): void {
    this.notificationsOpen.update(open => !open);
  }

  formatRelative(date: Date): string {
    const minutes = Math.max(1, Math.floor((Date.now() - date.getTime()) / 60000));
    const formatter = new Intl.RelativeTimeFormat('fr-FR', { numeric: 'auto' });
    if (minutes < 60) return formatter.format(-minutes, 'minute');
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return formatter.format(-hours, 'hour');
    return formatter.format(-Math.floor(hours / 24), 'day');
  }

  onActivityImageError(event: Event): void {
    const image = event.target as HTMLImageElement;
    image.src = '/assets/images/profile-pets.png';
  }

  private metricValue(available: boolean, value: number): string {
    return available ? new Intl.NumberFormat('fr-FR').format(value) : '—';
  }

  private trendFromDates(values: Array<string | null | undefined>): string {
    const dated = values.map(value => this.parseDate(value)).filter((date): date is Date => !!date);
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const previousMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
    const current = dated.filter(date => date.getTime() >= monthStart).length;
    const previous = dated.filter(date => date.getTime() >= previousMonthStart && date.getTime() < monthStart).length;
    if (current === 0 && previous === 0) return 'Aucune activité récente';
    if (previous === 0) return `+${current} ce mois`;
    const change = Math.round(((current - previous) / previous) * 100);
    return `${change > 0 ? '+' : ''}${change}% vs mois dernier`;
  }

  private allActivityDates(data: AdminDashboardSnapshot | null): Date[] {
    if (!data) return [];
    return [
      ...data.users.items.map(item => item.dateCreation),
      ...data.reports.items.map(item => item.createdAt),
      ...data.missionEvents.items.map(item => item.occurredAt),
      ...data.announcements.items.map(item => item.createdAt),
      ...data.auditLogs.items.map(item => item.createdAt)
    ].map(value => this.parseDate(value)).filter((date): date is Date => !!date);
  }

  private parseDate(value?: string | null): Date | null {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  private normalize(value?: string | null): string {
    return (value || '').trim().toUpperCase().replaceAll(' ', '_');
  }
}
