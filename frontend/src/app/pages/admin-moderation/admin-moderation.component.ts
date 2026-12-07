import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { NavTab, SidebarComponent } from '../../components/layout/sidebar/sidebar.component';
import { AuthService } from '../../services/auth.service';
import { formatSpeciesLabel } from '../../utils/display-labels';
import {
  AdminAuditEntry,
  AdminModerationData,
  AdminModerationService,
  ModerationCandidature,
  ModerationReport,
  ModerationUser
} from '../../services/admin-moderation.service';

type AdminSection = 'dashboard' | 'roles' | 'reports' | 'adoptions' | 'candidatures' | 'statistics' | 'audit' | 'notifications' | 'settings';
type QueueTab = 'reports' | 'adoptions' | 'candidatures';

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
  readonly speciesLabel = formatSpeciesLabel;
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
  readonly showAllUsers = signal(true);
  readonly showAllReports = signal(true);
  readonly showAllListings = signal(true);
  readonly showAllCandidatures = signal(true);
  readonly showAllAudit = signal(true);
  readonly notificationsOpen = signal(false);
  readonly changingUserId = signal<number | null>(null);
  readonly changingReportId = signal<number | null>(null);
  readonly changingListingId = signal<number | null>(null);
  readonly changingCandidatureId = signal<number | null>(null);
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
    { id: 'candidatures', label: 'Candidatures d’adoption' },
    { id: 'statistics', label: 'Statistiques' },
    { id: 'audit', label: 'Journal d’audit' },
    { id: 'notifications', label: 'Notifications' },
    { id: 'settings', label: 'Paramètres' }
  ];

  readonly visibleUsers = computed(() => {
    const users = [...(this.data()?.users.items || [])].sort((a, b) => {
      const pendingDiff = Number(this.isProfessionalPending(b)) - Number(this.isProfessionalPending(a));
      if (pendingDiff !== 0) return pendingDiff;
      return (b.id || 0) - (a.id || 0);
    });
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
    const filtered = reports.filter(report =>
      !query || `${report.species} ${report.category} ${report.status}`.toLocaleLowerCase('fr').includes(query)
    );
    return this.showAllReports() ? filtered : filtered.slice(0, 4);
  });

  readonly visibleListings = computed(() => {
    const listings = this.data()?.listings.items || [];
    const query = this.searchQuery().trim().toLocaleLowerCase('fr');
    const filtered = listings.filter(listing =>
      !query || `${listing.nom} ${listing.espece} ${listing.statut}`.toLocaleLowerCase('fr').includes(query)
    );
    return this.showAllListings() ? filtered : filtered.slice(0, 4);
  });

  readonly visibleCandidatures = computed(() => {
    const candidatures = [...(this.data()?.candidatures.items || [])].sort((a, b) => {
      const activeDiff = Number(this.isCandidatureActive(b)) - Number(this.isCandidatureActive(a));
      if (activeDiff !== 0) return activeDiff;
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });
    const query = this.searchQuery().trim().toLocaleLowerCase('fr');
    const filtered = candidatures.filter(candidature =>
      !query || `${candidature.annonceNom} ${candidature.annonceEspece} ${candidature.statut} ${candidature.candidatId}`
        .toLocaleLowerCase('fr').includes(query)
    );
    return this.showAllCandidatures() ? filtered : filtered.slice(0, 4);
  });

  readonly visibleAudit = computed(() => {
    const entries = [...(this.data()?.audit.items || [])]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return this.showAllAudit() ? entries : entries.slice(0, 3);
  });

  readonly activeUserCount = computed(() =>
    this.data()?.users.items.filter(user => !this.isProfessionalPending(user)).length ?? 0
  );
  readonly notificationStatsAvailable = computed(() =>
    this.data()?.notifications?.available === true
  );
  readonly readNotificationCount = computed(() =>
    this.notificationStatsAvailable() ? this.data()!.notifications.read : 0
  );
  readonly statusUnreadCount = computed(() =>
    this.notificationStatsAvailable() ? this.data()!.notifications.unread : 0
  );
  readonly totalNotificationCount = computed(() =>
    this.notificationStatsAvailable() ? this.data()!.notifications.total : 0
  );
  readonly notificationReadRate = computed(() => {
    const total = this.totalNotificationCount();
    return total ? Math.round((this.readNotificationCount() / total) * 100) : 0;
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
        candidatures: { items: [], available: true },
        audit: { items: [], available: true },
        notifications: { total: 0, read: 0, unread: 0, available: true }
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
    const tabParam = (this.route.snapshot.queryParamMap.get('tab') || '').toLowerCase();
    if (tabParam === 'adoptions') {
      this.selectedSection.set('adoptions');
      this.queueTab.set('adoptions');
    } else if (tabParam === 'candidatures') {
      this.selectedSection.set('candidatures');
      this.queueTab.set('candidatures');
    } else if (tabParam === 'reports') {
      this.selectedSection.set('reports');
      this.queueTab.set('reports');
    } else if (tabParam === 'audit') {
      this.selectedSection.set('audit');
      this.showAllAudit.set(true);
    }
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
    if (item.id === 'dashboard') {
      this.router.navigateByUrl('/admin/dashboard');
      return;
    }
    if (item.id === 'settings') {
      this.router.navigateByUrl('/profile');
      return;
    }
    if (item.id === 'reports') {
      this.queueTab.set('reports');
      document.getElementById('moderation-queue')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (item.id === 'adoptions') {
      this.queueTab.set('adoptions');
      document.getElementById('moderation-queue')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (item.id === 'candidatures') {
      this.queueTab.set('candidatures');
      document.getElementById('moderation-queue')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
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

  toggleAllQueue(): void {
    if (this.queueTab() === 'reports') {
      this.showAllReports.update(show => !show);
    } else if (this.queueTab() === 'adoptions') {
      this.showAllListings.update(show => !show);
    } else {
      this.showAllCandidatures.update(show => !show);
    }
  }

  toggleAllAudit(): void {
    this.showAllAudit.update(show => !show);
  }

  rejectProAccount(user: ModerationUser): void {
    const reason = window.prompt('Motif du refus (optionnel) :');
    if (reason === null) return;
    this.updateRole(user, 'UTILISATEUR', reason.trim() || 'Demande professionnelle refusée');
  }

  updateRole(user: ModerationUser, role: string, reason?: string): void {
    if (!user.id || user.id === this.auth.currentUser()?.id) return;
    if (role === user.role && !this.isProfessionalPending(user)) return;
    if (!['UTILISATEUR', 'VETERINAIRE', 'PHARMACIE', 'ADMINISTRATEUR'].includes(role)) return;

    this.changingUserId.set(user.id);
    this.moderationService.updateUserRole(
      user.id,
      role as ModerationUser['role'],
      reason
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

  hideReport(report: ModerationReport): void {
    if (!report.id) return;
    const reason = window.prompt('Motif du masquage du signalement :');
    if (reason === null) return;
    const clean = reason.trim();
    if (!clean) {
      this.setMessage('Un motif est obligatoire pour masquer un signalement.', 'error');
      return;
    }
    this.changingReportId.set(report.id);
    this.moderationService.hideReport(report.id, clean).subscribe({
      next: () => {
        this.changingReportId.set(null);
        this.setMessage('Signalement masqué et journalisé.', 'success');
        this.loadData();
      },
      error: () => {
        this.changingReportId.set(null);
        this.setMessage('Le masquage du signalement a échoué.', 'error');
      }
    });
  }

  hideListing(listingId: number): void {
    const reason = window.prompt('Motif du masquage de l’annonce :');
    if (reason === null) return;
    const clean = reason.trim();
    if (!clean) {
      this.setMessage('Un motif est obligatoire pour masquer une annonce.', 'error');
      return;
    }
    this.changingListingId.set(listingId);
    this.moderationService.hideAnnouncement(listingId, clean).subscribe({
      next: () => {
        this.changingListingId.set(null);
        this.setMessage('Annonce d’adoption masquée et journalisée.', 'success');
        this.loadData();
      },
      error: () => {
        this.changingListingId.set(null);
        this.setMessage('Le masquage de l’annonce a échoué.', 'error');
      }
    });
  }

  isCandidatureActive(candidature: ModerationCandidature): boolean {
    return candidature.statut === 'SOUMISE' || candidature.statut === 'EN_EXAMEN';
  }

  candidatureStatusLabel(statut: string): string {
    const labels: Record<string, string> = {
      SOUMISE: 'Soumise',
      EN_EXAMEN: 'En examen',
      ACCEPTEE: 'Acceptée',
      REFUSEE: 'Refusée'
    };
    return labels[statut] || statut;
  }

  acceptCandidature(candidature: ModerationCandidature): void {
    this.decideCandidature(candidature, 'ACCEPTEE');
  }

  rejectCandidature(candidature: ModerationCandidature): void {
    this.decideCandidature(candidature, 'REFUSEE');
  }

  private decideCandidature(candidature: ModerationCandidature, statut: 'ACCEPTEE' | 'REFUSEE'): void {
    if (!candidature.id) return;
    let commentaire = 'Candidature acceptée par un administrateur.';
    if (statut === 'REFUSEE') {
      const reason = window.prompt('Indiquez le motif du refus de la candidature :');
      if (reason === null) return;
      commentaire = reason.trim();
      if (!commentaire) {
        this.setMessage('Un motif est obligatoire pour refuser une candidature.', 'error');
        return;
      }
    }
    this.changingCandidatureId.set(candidature.id);
    this.moderationService.decideCandidature(candidature.id, statut, commentaire).subscribe({
      next: () => {
        this.changingCandidatureId.set(null);
        this.setMessage(
          statut === 'ACCEPTEE' ? 'Candidature acceptée.' : 'Candidature refusée.',
          'success'
        );
        this.loadData();
      },
      error: () => {
        this.changingCandidatureId.set(null);
        this.setMessage('Cette décision d’adoption a échoué. Réessayez.', 'error');
      }
    });
  }

  auditAction(entry: AdminAuditEntry): string {
    const actionLabels: Record<string, string> = {
      ROLE_MODIFIE: 'Rôle modifié',
      STATUT_SIGNALEMENT_MODIFIE: 'Statut de signalement modifié',
      SIGNALEMENT_MASQUE: 'Signalement masqué',
      ANNONCE_MASQUEE: 'Annonce d’adoption masquée',
      CANDIDATURE_DECIDEE: 'Candidature d’adoption tranchée',
      REPORT_HIDDEN: 'Signalement masqué',
      REPORT_REJECTED: 'Signalement rejeté',
      REPORT_STATUS_CHANGED: 'Statut de signalement modifié'
    };

    const target = this.auditTargetDescription(entry);
    const details = this.formatAuditDetails(entry.details);
    const prefix = entry.action === 'ROLE_MODIFIE' && target
      ? `Rôle de ${target} modifié`
      : target
        ? `${actionLabels[entry.action] || entry.action} (${target})`
        : (actionLabels[entry.action] || entry.action);

    const outcomeSuffix = entry.outcome === 'FAILED' ? ' [Échec]' : '';
    return details ? `${prefix} — ${details}${outcomeSuffix}` : `${prefix}${outcomeSuffix}`;
  }

  administratorName(entry: AdminAuditEntry): string {
    const user = this.data()?.users.items.find(item => item.id === entry.actorId);
    if (user) {
      return `${user.prenom} ${user.nom}`.trim();
    }
    return entry.actorEmail || 'Administrateur';
  }

  private auditTargetDescription(entry: AdminAuditEntry): string {
    if (!entry.targetId) return '';
    if (entry.targetType === 'UTILISATEUR') {
      const user = this.data()?.users.items.find(item => item.id === entry.targetId);
      return user ? `${user.prenom} ${user.nom}`.trim() : 'compte supprimé';
    }
    if (entry.targetType === 'SIGNALEMENT') {
      const report = this.data()?.reports.items.find(item => item.id === entry.targetId);
      return report?.species ? report.species : 'signalement';
    }
    if (entry.targetType === 'ANNONCE') {
      const listing = this.data()?.listings.items.find(item => item.id === entry.targetId);
      return listing ? (listing.nom || listing.espece || 'annonce') : 'annonce';
    }
    if (entry.targetType === 'CANDIDATURE') {
      const candidature = this.data()?.candidatures.items.find(item => item.id === entry.targetId);
      return candidature
        ? `candidature ${candidature.id} — ${candidature.annonceNom || candidature.annonceEspece || 'annonce'}`
        : 'candidature';
    }
    return '';
  }

  private formatAuditDetails(details?: string | null): string {
    if (!details) return '';
    return details
      .replace('Nouveau rôle :', 'nouveau rôle :')
      .replace(/\bVETERINAIRE\b/g, 'Vétérinaire')
      .replace(/\bPHARMACIE\b/g, 'Pharmacien')
      .replace(/\bUTILISATEUR\b/g, 'Utilisateur')
      .replace(/\bADMINISTRATEUR\b/g, 'Administrateur');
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
