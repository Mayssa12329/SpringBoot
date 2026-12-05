import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { NavTab, SidebarComponent } from '../../components/layout/sidebar/sidebar.component';
import { AuthService } from '../../services/auth.service';
import {
  AdminAuditEntry,
  AdminModerationData,
  AdminModerationService,
  ModerationReport,
  ModerationUser
} from '../../services/admin-moderation.service';

type AdminSection = 'dashboard' | 'roles' | 'reports' | 'adoptions' | 'statistics' | 'audit' | 'notifications' | 'settings';
type QueueTab = 'reports' | 'adoptions';

interface AdminNavItem {
  id: AdminSection;
  label: string;
}

@Component({
  selector: 'app-admin-moderation',
  standalone: true,
  imports: [CommonModule, SidebarComponent],
  templateUrl: './admin-moderation.component.html',
  styleUrl: './admin-moderation.component.scss'
})
export class AdminModerationComponent implements OnInit {
  private readonly moderationService = inject(AdminModerationService);
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly data = signal<AdminModerationData | null>(null);
  readonly loading = signal(true);
  readonly previewMode = signal(false);
  readonly selectedSection = signal<AdminSection>('roles');
  readonly queueTab = signal<QueueTab>('reports');
  readonly searchQuery = signal('');
  readonly showAllUsers = signal(false);
  readonly showAllAudit = signal(false);
  readonly notificationsOpen = signal(false);
  readonly changingUserId = signal<number | null>(null);
  readonly changingReportId = signal<number | null>(null);
  readonly message = signal('');
  readonly messageType = signal<'success' | 'error'>('success');

  readonly currentName = computed(() => {
    const user = this.auth.currentUser();
    return [user?.prenom, user?.nom].filter(Boolean).join(' ') || user?.name || 'Administrateur';
  });
  readonly firstName = computed(() => this.auth.currentUser()?.prenom || 'Administrateur');
  readonly currentAvatar = this.auth.userAvatar;
  readonly unreadCount = this.auth.unreadNotificationsCount;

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

  readonly visibleUsers = computed(() => {
    const users = [...(this.data()?.users.items || [])].sort(
      (a, b) => Number(this.isProfessionalPending(b)) - Number(this.isProfessionalPending(a))
    );
    const query = this.searchQuery().trim().toLocaleLowerCase('fr');
    const filtered = users.filter(user =>
      !query || `${user.prenom} ${user.nom} ${user.email} ${user.role} ${user.roleDemande || ''}`
        .toLocaleLowerCase('fr').includes(query)
    );
    return this.showAllUsers() ? filtered : filtered.slice(0, 4);
  });

  readonly visibleReports = computed(() => {
    const reports = this.data()?.reports.items || [];
    const query = this.searchQuery().trim().toLocaleLowerCase('fr');
    return reports.filter(report =>
      !query || `${report.species} ${report.category} ${report.status}`.toLocaleLowerCase('fr').includes(query)
    ).slice(0, 4);
  });

  readonly visibleListings = computed(() => {
    const listings = this.data()?.listings.items || [];
    const query = this.searchQuery().trim().toLocaleLowerCase('fr');
    return listings.filter(listing =>
      !query || `${listing.nom} ${listing.espece} ${listing.statut}`.toLocaleLowerCase('fr').includes(query)
    ).slice(0, 4);
  });

  readonly visibleAudit = computed(() => {
    const entries = [...(this.data()?.audit.items || [])]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return this.showAllAudit() ? entries : entries.slice(0, 3);
  });

  readonly activeUserCount = computed(() =>
    this.data()?.users.items.filter(user => !this.isProfessionalPending(user)).length ?? 0
  );
  readonly readNotificationCount = computed(() =>
    this.auth.notifications().filter(notification => notification.lu).length
  );
  readonly totalNotificationCount = computed(() => this.auth.notifications().length);
  readonly notificationReadRate = computed(() => {
    const total = this.totalNotificationCount();
    return total ? Math.round(this.readNotificationCount() / total * 100) : 0;
  });
  readonly hasUnavailableSources = computed(() => {
    const data = this.data();
    return !!data && Object.values(data).some(source => !source.available);
  });

  ngOnInit(): void {
    if (this.route.snapshot.data['preview'] === true) {
      this.previewMode.set(true);
      this.data.set({
        users: { items: [], available: true },
        reports: { items: [], available: true },
        listings: { items: [], available: true },
        audit: { items: [], available: true }
      });
      this.loading.set(false);
      return;
    }

    const role = (this.auth.currentUser()?.role || '').toUpperCase();
    if (role !== 'ADMINISTRATEUR' && role !== 'ADMIN') {
      this.router.navigateByUrl(role === 'VETERINAIRE' || role === 'VET' ? '/dashboard' : '/pets');
      return;
    }
    this.auth.loadNotifications();
    this.loadData();
  }

  loadData(): void {
    this.loading.set(true);
    this.moderationService.loadData().subscribe({
      next: data => {
        this.data.set(data);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.setMessage('Impossible de charger les données administrateur.', 'error');
      }
    });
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

  activateNav(item: AdminNavItem): void {
    this.selectedSection.set(item.id);
    const routes: Partial<Record<AdminSection, string>> = {
      dashboard: '/admin/dashboard',
      roles: '/admin/moderation',
      reports: '/helpanimal',
      adoptions: '/adoptanimal',
      settings: '/profile'
    };
    const route = routes[item.id];
    if (route && route !== '/admin/roles') {
      this.router.navigateByUrl(route);
      return;
    }
    if (item.id === 'notifications') {
      this.notificationsOpen.update(open => !open);
      document.getElementById('notification-status')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (item.id === 'statistics') {
      this.router.navigate(['/admin/dashboard'], { fragment: 'statistics' });
      return;
    }
    if (item.id === 'audit') {
      document.getElementById('audit-logs')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  setQueueTab(tab: QueueTab): void {
    this.queueTab.set(tab);
  }

  toggleAllUsers(): void {
    this.showAllUsers.update(show => !show);
  }

  toggleAllAudit(): void {
    this.showAllAudit.update(show => !show);
  }

  updateRole(user: ModerationUser, role: string): void {
    if (!user.id || user.id === this.auth.currentUser()?.id) return;
    if (role === user.role && !this.isProfessionalPending(user)) return;
    if (!['UTILISATEUR', 'VETERINAIRE', 'PHARMACIE', 'ADMINISTRATEUR'].includes(role)) return;

    this.changingUserId.set(user.id);
    this.moderationService.updateUserRole(
      user.id,
      role as ModerationUser['role']
    ).subscribe({
      next: () => {
        this.changingUserId.set(null);
        this.setMessage(`Le rôle de ${user.prenom} ${user.nom} a été mis à jour.`, 'success');
        this.loadData();
      },
      error: () => {
        this.changingUserId.set(null);
        this.setMessage('La modification du rôle a échoué. Vérifiez vos droits et réessayez.', 'error');
      }
    });
  }

  isProfessionalPending(user: ModerationUser): boolean {
    return user.statutValidationProfessionnelle === 'EN_ATTENTE'
      || (Boolean(user.demandeVeterinaire)
        && user.role !== 'VETERINAIRE' && user.role !== 'PHARMACIE');
  }

  professionalStatusLabel(user: ModerationUser): string {
    if (this.isProfessionalPending(user)) return 'À valider';
    if (user.statutValidationProfessionnelle === 'REFUSEE') return 'Refusée';
    if (user.statutValidationProfessionnelle === 'APPROUVEE') return 'Validée';
    return 'Actif';
  }

  requestedRoleLabel(user: ModerationUser): string {
    const requestedRole = user.roleDemande
      || (user.demandeVeterinaire ? 'VETERINAIRE' : null);
    return requestedRole ? this.roleLabel(requestedRole) : '';
  }

  downloadProfessionalDocument(user: ModerationUser): void {
    if (!user.id) return;
    this.moderationService.downloadProfessionalDocument(user.id).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `justificatif-professionnel-${user.id}`;
        anchor.click();
        URL.revokeObjectURL(url);
      },
      error: () => this.setMessage('Le justificatif professionnel est indisponible.', 'error')
    });
  }

  moderateReport(report: ModerationReport, action: 'QUALIFIE' | 'REJETE'): void {
    if (!report.id) return;
    let comment = 'Signalement validé par un administrateur.';
    if (action === 'REJETE') {
      const reason = window.prompt('Indiquez le motif du rejet :');
      if (reason === null) return;
      comment = reason.trim();
      if (!comment) {
        this.setMessage('Un motif est obligatoire pour rejeter un signalement.', 'error');
        return;
      }
    }

    this.changingReportId.set(report.id);
    this.moderationService.updateReportStatus(report.id, action, comment).subscribe({
      next: () => {
        this.changingReportId.set(null);
        this.setMessage(
          action === 'QUALIFIE' ? 'Signalement validé.' : 'Signalement rejeté.',
          'success'
        );
        this.loadData();
      },
      error: () => {
        this.changingReportId.set(null);
        this.setMessage('Cette action de modération a échoué. Réessayez.', 'error');
      }
    });
  }

  roleLabel(role: ModerationUser['role']): string {
    const labels: Record<ModerationUser['role'], string> = {
      UTILISATEUR: 'Utilisateur',
      VETERINAIRE: 'Vétérinaire',
      ADMINISTRATEUR: 'Administrateur',
      PHARMACIE: 'Pharmacien'
    };
    return labels[role] || role;
  }

  reportCategory(category: string): string {
    const labels: Record<string, string> = {
      BLESSE: 'Blessé',
      MALADE: 'Malade',
      ABANDONNE: 'Abandonné',
      PERDU: 'Perdu',
      MALTRAITE: 'Maltraité',
      AUTRE: 'Autre'
    };
    return labels[category] || category || 'Signalement';
  }

  reportStatus(status: string): string {
    const labels: Record<string, string> = {
      NOUVEAU: 'En attente',
      QUALIFIE: 'Validé',
      ATTRIBUE: 'Attribué',
      EN_COURS: 'En cours',
      TERMINE: 'Terminé',
      REJETE: 'Rejeté',
      MASQUE: 'Masqué'
    };
    return labels[status] || status;
  }

  auditAction(entry: AdminAuditEntry): string {
    const labels: Record<string, string> = {
      REPORT_HIDDEN: 'Signalement masqué',
      REPORT_REJECTED: 'Signalement rejeté',
      REPORT_STATUS_CHANGED: 'Statut de signalement modifié'
    };
    return labels[entry.action] || entry.details || entry.action;
  }

  auditTarget(entry: AdminAuditEntry): string {
    return entry.targetId ? `#${entry.targetId}` : entry.targetType || '—';
  }

  administratorName(entry: AdminAuditEntry): string {
    const user = this.data()?.users.items.find(item => item.id === entry.actorId);
    return user ? `${user.prenom} ${user.nom}`.trim() : 'Administrateur';
  }

  formatDate(value?: string | null): string {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? '—'
      : new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date);
  }

  formatShortDate(value?: string | null): string {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? '—'
      : new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
  }

  imageOrDefault(value?: string | null): string {
    return value || '/assets/images/profile-pets.png';
  }

  onImageError(event: Event): void {
    (event.target as HTMLImageElement).src = '/assets/images/profile-pets.png';
  }

  toggleNotifications(): void {
    this.notificationsOpen.update(open => !open);
  }

  private setMessage(message: string, type: 'success' | 'error'): void {
    this.message.set(message);
    this.messageType.set(type);
    window.setTimeout(() => this.message.set(''), 4500);
  }
}
