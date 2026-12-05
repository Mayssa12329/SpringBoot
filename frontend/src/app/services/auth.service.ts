import { Injectable, signal, computed } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, tap, catchError, of, timeout, forkJoin, map, switchMap } from 'rxjs';
import { User, LoginResponse, UserProfile, AppNotification, UserRole } from '../models/user.model';
import { MICROSERVICE_FRONTENDS } from '../utils/config/endpoints.config';

export type { User, LoginResponse, UserProfile, AppNotification, UserRole };

const DEFAULT_USER_PROFILE: UserProfile = {
  id: 0,
  name: '',
  firstName: '',
  lastName: '',
  email: '',
  role: 'UTILISATEUR',
  avatarUrl: ''
};

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly API_URL = '/api/v1/auth';

  public currentUser = signal<LoginResponse | null>(null);
  public token = signal<string | null>(null);

  readonly userName = computed(() => {
    const user = this.currentUser();
    if (user) {
      return `${user.prenom} ${user.nom}`.trim();
    }
    return DEFAULT_USER_PROFILE.name;
  });

  readonly userRole = computed(() => {
    return this.currentUser()?.role || DEFAULT_USER_PROFILE.role || 'UTILISATEUR';
  });

  readonly userEmail = computed(() => {
    return this.currentUser()?.email || DEFAULT_USER_PROFILE.email || '';
  });

  public static readonly EMPTY_AVATAR_PLACEHOLDER = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><circle cx="20" cy="20" r="20" fill="%23e2e8f0"/><path d="M20 21c3.31 0 6-2.69 6-6s-2.69-6-6-6-6 2.69-6 6 2.69 6 6 6zm0 4c-4.42 0-13 2.21-13 6.6V35h26v-3.4c0-4.39-8.58-6.6-13-6.6z" fill="%2394a3b8"/></svg>';

  readonly userAvatar = computed(() => {
    const user = this.currentUser();
    if (user?.avatarUrl && user.avatarUrl.trim().length > 0) {
      return user.avatarUrl;
    }
    if (typeof window !== 'undefined') {
      const localAvatar = localStorage.getItem('profile_avatar');
      if (localAvatar && localAvatar.trim().length > 0) {
        return localAvatar;
      }
    }
    return AuthService.EMPTY_AVATAR_PLACEHOLDER;
  });

  setAvatar(avatarUrl: string): void {
    if (typeof window !== 'undefined') {
      if (avatarUrl && avatarUrl.trim().length > 0) {
        localStorage.setItem('profile_avatar', avatarUrl);
      } else {
        localStorage.removeItem('profile_avatar');
      }
    }
    const curr = this.currentUser();
    if (curr) {
      curr.avatarUrl = avatarUrl;
      this.currentUser.set({ ...curr });
      if (typeof window !== 'undefined') {
        localStorage.setItem('medivet_user', JSON.stringify({ ...curr }));
      }
    }
  }

  updateAvatar(avatarUrl: string): Observable<User> {
    this.setAvatar(avatarUrl);
    return this.http.put<User>('/api/utilisateurs/moi/avatar', { avatarUrl }, {
      headers: this.getAuthHeaders()
    }).pipe(
      tap(u => this.syncProfileSession(u)),
      catchError(() => {
        const curr = this.currentUser();
        return this.updateProfile({
          nom: curr?.nom || '',
          prenom: curr?.prenom || '',
          avatarUrl: avatarUrl
        });
      })
    );
  }

  // Notifications (US11, US17, US32, US52-US55 / RM14)
  public notifications = signal<AppNotification[]>([]);
  public unreadNotificationsCount = computed(() => this.notifications().filter(n => !n.lu).length);

  loadNotifications(): void {
    if (!this.token()) return;
    const headers = this.getAuthHeaders();
    forkJoin({
      legacy: this.http.get<AppNotification[]>('/api/utilisateurs/moi/notifications', { headers })
        .pipe(catchError(() => of([] as AppNotification[]))),
      central: this.http.get<AppNotification[]>('/api/v1/notifications', { headers }).pipe(
        map(notifs => (notifs || []).map(notification => ({
          ...notification,
          id: -Math.abs(notification.id)
        }))),
        catchError(() => of([] as AppNotification[]))
      )
    }).subscribe(({ legacy, central }) => {
      this.notifications.set([...central, ...legacy]);
    });
  }

  markNotificationAsRead(id: number): void {
    this.notifications.update(list => list.map(n => n.id === id ? { ...n, lu: true } : n));
    const url = id < 0
      ? `/api/v1/notifications/${Math.abs(id)}/read`
      : `/api/utilisateurs/moi/notifications/${id}/lire`;
    this.http.put(url, {}, {
      headers: this.getAuthHeaders()
    }).pipe(catchError(() => of(null))).subscribe();
  }

  markAllNotificationsAsRead(): void {
    this.notifications.update(list => list.map(n => ({ ...n, lu: true })));
    this.http.put('/api/utilisateurs/moi/notifications/lire-tout', {}, {
      headers: this.getAuthHeaders()
    }).pipe(catchError(() => of(null))).subscribe();
    this.http.put('/api/v1/notifications/read-all', {}, {
      headers: this.getAuthHeaders()
    }).pipe(catchError(() => of(null))).subscribe();
  }

  readonly isAuthenticated = computed(() => Boolean(this.token()));

  isLoggedIn(): boolean {
    if (this.token()) {
      return true;
    }
    if (typeof window !== 'undefined') {
      const savedToken = localStorage.getItem('medivet_token');
      const savedUser = localStorage.getItem('medivet_user');
      return Boolean(savedToken && savedUser);
    }
    return false;
  }

  constructor(private http: HttpClient) {
    this.restoreSession();
  }

  private applySession(res: LoginResponse): void {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('profile_avatar');
      localStorage.removeItem('profile_adresse');
      localStorage.removeItem('profile_telephone');
    }

    this.token.set(res.token);
    this.currentUser.set(res);

    if (typeof window !== 'undefined') {
      localStorage.setItem('medivet_token', res.token);
      localStorage.setItem('medivet_user', JSON.stringify(res));
      if (res.avatarUrl) {
        localStorage.setItem('profile_avatar', res.avatarUrl);
      }
      if (res.adresse) {
        localStorage.setItem('profile_adresse', res.adresse);
      }
      if (res.telephone) {
        localStorage.setItem('profile_telephone', res.telephone);
      }
    }
  }

  private backendProfileToLoginResponse(user: User, token: string): LoginResponse {
    return {
      id: user.id ?? 0,
      token,
      email: user.email,
      role: user.role,
      nom: user.nom,
      prenom: user.prenom,
      telephone: user.telephone,
      adresse: user.adresse,
      avatarUrl: user.avatarUrl,
      demandeVeterinaire: user.demandeVeterinaire ?? false,
      diplomeUrl: user.diplomeUrl,
      roleDemande: user.roleDemande,
      statutValidationProfessionnelle: user.statutValidationProfessionnelle,
      justificatifProfessionnelUrl: user.justificatifProfessionnelUrl
    };
  }

  private loginWithBackendProfile(res: LoginResponse): Observable<LoginResponse> {
    this.applySession(res);

    return this.getMyProfile().pipe(
      map(user => {
        const fresh = this.backendProfileToLoginResponse(user, res.token);
        this.applySession(fresh);
        return fresh;
      }),
      catchError(() => of(res)),
      tap(() => this.loadNotifications())
    );
  }

  private restoreSession(): void {
    if (typeof window === 'undefined') return;
    const savedToken = localStorage.getItem('medivet_token');
    const savedUser = localStorage.getItem('medivet_user');
    if (savedToken && savedUser) {
      try {
        this.token.set(savedToken);
        this.currentUser.set(JSON.parse(savedUser));
        // Immediately fetch fresh profile & notifications from backend
        this.getMyProfile().subscribe({ error: () => undefined });
        this.loadNotifications();
      } catch {
        this.logout();
      }
    } else {
      this.token.set(null);
      this.currentUser.set(null);
    }
  }

  private getAuthHeaders(): HttpHeaders {
    const t = this.token();
    return new HttpHeaders({
      'Authorization': t ? `Bearer ${t}` : ''
    });
  }

  register(userData: { nom: string; prenom: string; email: string; motDePasse: string; telephone: string; adresse?: string; role?: UserRole | string }): Observable<string> {
    return this.http.post(`${this.API_URL}/inscription`, userData, { responseType: 'text' });
  }

  registerPro(formData: FormData): Observable<string> {
    return this.http.post(`${this.API_URL}/inscription-pro`, formData, { responseType: 'text' });
  }

  login(email: string, motDePasse: string): Observable<LoginResponse> {
    const cleanEmail = (email || '').trim();

    return this.http.post<LoginResponse>(`${this.API_URL}/connexion`, { email: cleanEmail, motDePasse }).pipe(
      switchMap(res => this.loginWithBackendProfile(res))
    );
  }

  loginWithGoogle(googleData: { email: string; nom?: string; prenom?: string; googleId?: string; avatarUrl?: string }): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${this.API_URL}/google`, googleData).pipe(
      switchMap(res => this.loginWithBackendProfile(res))
    );
  }

  logout(): void {
    this.token.set(null);
    this.currentUser.set(null);
    this.notifications.set([]);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('medivet_token');
      localStorage.removeItem('medivet_user');
      localStorage.removeItem('profile_avatar');
      localStorage.removeItem('profile_adresse');
      localStorage.removeItem('profile_telephone');
      sessionStorage.clear();
    }
  }

  getMyProfile(): Observable<User> {
    return this.http.get<User>('/api/utilisateurs/moi', {
      headers: this.getAuthHeaders()
    }).pipe(
      tap((user: User) => {
        this.syncProfileSession(user);
      })
    );
  }

  updateProfile(data: { nom: string; prenom: string; telephone?: string; adresse?: string; email?: string; avatarUrl?: string }): Observable<User> {
    return this.http.put<User>('/api/utilisateurs/moi', data, {
      headers: this.getAuthHeaders()
    }).pipe(
      timeout(15000),
      tap((updatedUser) => this.syncProfileSession(updatedUser))
    );
  }

  private syncProfileSession(user: User): void {
    if (!user) return;

    const curr = this.currentUser();
    const token = this.token()
      || (typeof window !== 'undefined' ? localStorage.getItem('medivet_token') || '' : '');
    const updated: LoginResponse = {
      id: user.id ?? curr?.id ?? 0,
      token,
      email: user.email || curr?.email || '',
      role: user.role || curr?.role || 'UTILISATEUR',
      nom: user.nom || curr?.nom || '',
      prenom: user.prenom || curr?.prenom || '',
      telephone: user.telephone ?? curr?.telephone,
      adresse: user.adresse ?? curr?.adresse,
      avatarUrl: user.avatarUrl ?? curr?.avatarUrl,
      demandeVeterinaire: user.demandeVeterinaire ?? curr?.demandeVeterinaire ?? false,
      diplomeUrl: user.diplomeUrl ?? curr?.diplomeUrl,
      roleDemande: user.roleDemande ?? curr?.roleDemande,
      statutValidationProfessionnelle:
        user.statutValidationProfessionnelle ?? curr?.statutValidationProfessionnelle,
      justificatifProfessionnelUrl:
        user.justificatifProfessionnelUrl ?? curr?.justificatifProfessionnelUrl
    };
    this.currentUser.set(updated);

    if (typeof window !== 'undefined') {
      localStorage.setItem('medivet_user', JSON.stringify(updated));
      updated.telephone
        ? localStorage.setItem('profile_telephone', updated.telephone)
        : localStorage.removeItem('profile_telephone');
      updated.adresse
        ? localStorage.setItem('profile_adresse', updated.adresse)
        : localStorage.removeItem('profile_adresse');
    }
    this.setAvatar(updated.avatarUrl || '');
  }

  changePassword(data: { ancienMotDePasse: string; nouveauMotDePasse: string }): Observable<string> {
    return this.http.put('/api/utilisateurs/moi/mot-de-passe', data, {
      headers: this.getAuthHeaders(),
      responseType: 'text'
    });
  }

  getAllUsers(): Observable<User[]> {
    return this.http.get<User[]>('/api/utilisateurs', {
      headers: this.getAuthHeaders()
    }).pipe(
      catchError(() => of([] as User[]))
    );
  }

  getPendingVets(): Observable<User[]> {
    return this.http.get<User[]>('/api/utilisateurs/en-attente-validation', {
      headers: this.getAuthHeaders()
    }).pipe(
      catchError(() => of([]))
    );
  }

  assignRole(userId: number, role: UserRole): Observable<string> {
    return this.http.put(`/api/utilisateurs/${userId}/role`, { role }, {
      headers: this.getAuthHeaders(),
      responseType: 'text'
    });
  }

  forgotPassword(email: string): Observable<string> {
    return this.http.post(`${this.API_URL}/mot-de-passe-oublie`, { email: (email || '').trim() }, { responseType: 'text' });
  }

  resetPassword(token: string, nouveauMotDePasse: string): Observable<string> {
    return this.http.post(`${this.API_URL}/reinitialiser-mot-de-passe`, { token: (token || '').trim(), nouveauMotDePasse }, { responseType: 'text' });
  }

  getPetPassUrl(): string {
    return '/pets';
  }

  navigateToPetPass(): void {
    if (typeof window !== 'undefined') {
      window.location.href = '/pets';
    }
  }
}
