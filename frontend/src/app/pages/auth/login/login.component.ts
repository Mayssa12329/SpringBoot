import { Component, OnInit, NO_ERRORS_SCHEMA, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, Router, ActivatedRoute } from '@angular/router';
import { AuthService, LoginResponse } from '../../../services/auth.service';
import { HttpClient } from '@angular/common/http';
import { timeout } from 'rxjs';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  schemas: [NO_ERRORS_SCHEMA],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css']
})
export class LoginComponent implements OnInit {
  // Onglet actif : 'login' pour Connexion, 'register' pour Inscription
  public activeTab: 'login' | 'register' = 'login';
  // Vue active dans l'onglet login
  public loginView: 'login' | 'forgot' = 'login';

  // Modale intégrée Mot de passe oublié / Réinitialisation
  public isForgotModalOpen = false;
  public forgotEmail = '';
  public forgotStep: 1 | 2 = 1;
  public forgotNewPassword = '';
  public forgotConfirmPassword = '';
  public showForgotPassword = false;
  public forgotLoading = false;
  public forgotToken = '';
  public forgotError: string | null = null;
  public forgotInfo: string | null = null;

  // Login
  public loginEmail = '';
  public loginPassword = '';
  public showPassword = false;
  public rememberMe = false;

  // Inscription
  public selectedRole: 'PARTICULIER' | 'VETERINAIRE' | 'PHARMACIE' = 'PARTICULIER';
  public isVet = false;
  public proRegistrationSuccess = false;
  public proRoleLabel = '';
  public regNom = '';
  public regPrenom = '';
  public regEmail = '';
  public regPassword = '';
  public regTelephone = '';
  public regAdresse = '';

  // Inscription Professionnelle Vétérinaire
  public proNom = '';
  public proPrenom = '';
  public proEmail = '';
  public proPassword = '';
  public proTelephone = '';
  public selectedDiplomeFile: File | null = null;
  public diplomePreviewUrl: string | null = null;

  public isLoading = false;
  public alertMessage: string | null = null;
  public alertType: 'success' | 'error' | 'info' = 'info';

  constructor(
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute,
    private http: HttpClient,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    // Si l'utilisateur est déjà connecté, le rediriger vers sa page d'accueil
    if (this.authService.token() || this.authService.isLoggedIn()) {
      const role = (this.authService.currentUser()?.role || 'UTILISATEUR').toUpperCase();
      if (role === 'ADMINISTRATEUR' || role === 'ADMIN') {
        window.location.href = '/admin/dashboard';
      } else if (role === 'VETERINAIRE' || role === 'VET') {
        window.location.href = '/dashboard';
      } else if (role === 'PHARMACIE' || role === 'PHARMACIEN') {
        window.location.href = '/vetpharma/stocks';
      } else {
        window.location.href = '/pets';
      }
      return;
    }

    // Si la route courante est /register, activer l'onglet inscription directement
    if (this.router.url.includes('register')) {
      this.activeTab = 'register';
    }

    this.route.queryParams.subscribe(params => {
      if (params['email']) {
        this.loginEmail = params['email'];
      }
    });
    // Écouter le retour de redirection OAuth Google
    this.handleGoogleOAuthCallback();
  }

  setTab(tab: 'login' | 'register'): void {
    this.activeTab = tab;
    this.proRegistrationSuccess = false;
    this.clearAlert();
  }

  toggleShowPassword(): void {
    this.showPassword = !this.showPassword;
  }

  showAlert(message: string, type: 'success' | 'error' | 'info' = 'info'): void {
    this.alertMessage = message;
    this.alertType = type;
    this.cdr.detectChanges();
  }

  clearAlert(): void {
    this.alertMessage = null;
    this.cdr.detectChanges();
  }

  onFileSelected(event: any): void {
    const file = event.target.files[0];
    if (!file) return;
    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png'];
    const allowedExtension = /\.(pdf|png|jpe?g)$/i.test(file.name);
    if ((!allowedTypes.includes(file.type) && !allowedExtension) || file.size > 10 * 1024 * 1024) {
      this.selectedDiplomeFile = null;
      this.diplomePreviewUrl = null;
      this.showAlert('Choisissez un justificatif PDF, JPG ou PNG de 10 Mo maximum.', 'error');
      event.target.value = '';
      return;
    }
    this.selectedDiplomeFile = file;
    const reader = new FileReader();
    reader.onload = () => {
      this.diplomePreviewUrl = reader.result as string;
      this.cdr.detectChanges();
    };
    reader.readAsDataURL(file);
  }

  onLogin(): void {
    const email = this.loginEmail?.trim();
    const password = this.loginPassword;

    if (!email || !password) {
      this.showAlert('Veuillez renseigner votre email et mot de passe.', 'error');
      return;
    }
    if (this.isLoading) return;

    this.isLoading = true;
    this.clearAlert();

    this.authService.login(email, password).pipe(timeout(15000)).subscribe({
      next: (user: LoginResponse) => {
        this.handleLoginSuccess(user);
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.isLoading = false;
        this.showAlert(this.extractHttpError(err, 'Email ou mot de passe incorrect.'), 'error');
      }
    });
  }

  private handleLoginSuccess(user: LoginResponse): void {
    console.log('✓ Connexion réussie, rôle:', user.role);
    this.isLoading = false;

    // Stocker les données
    sessionStorage.setItem('profile_data', JSON.stringify({
      nom: user.nom,
      prenom: user.prenom,
          email: user.email,
          telephone: user.telephone || '',
          role: user.role,
      demandeVeterinaire: user.demandeVeterinaire
    }));

    // Redirection IMMÉDIATE et RAPIDE selon le rôle
    const role = (user.role || 'UTILISATEUR').toUpperCase();
    const returnUrl = this.route.snapshot.queryParams['returnUrl'];

    if (returnUrl) {
      console.log('→ Redirection vers l\'URL demandée:', returnUrl);
      window.location.href = returnUrl;
    } else if (role === 'ADMINISTRATEUR' || role === 'ADMIN') {
      console.log('→ Redirection admin');
      window.location.href = '/admin/dashboard';
    } else if (role === 'VETERINAIRE' || role === 'VET') {
      console.log('→ Redirection vétérinaire');
      window.location.href = '/dashboard';
    } else if (role === 'PHARMACIE' || role === 'PHARMACIEN') {
      console.log('→ Redirection pharmacien');
      window.location.href = '/vetpharma/stocks';
    } else {
      console.log('→ Redirection propriétaire vers PetPass');
      window.location.href = '/pets';
    }
  }

  onRoleChange(): void {
    this.isVet = this.selectedRole !== 'PARTICULIER';
  }

  onRegisterSubmit(): void {
    if (this.selectedRole !== 'PARTICULIER') {
      this.proNom = this.regNom;
      this.proPrenom = this.regPrenom;
      this.proEmail = this.regEmail;
      this.proPassword = this.regPassword;
      this.proTelephone = this.regTelephone;
      this.proRoleLabel = this.selectedRole === 'VETERINAIRE' ? 'Vétérinaire' : 'Pharmacie';
      this.onRegisterPro();
    } else {
      this.onRegisterUser();
    }
  }

  onRegisterUser(): void {
    const nom = this.regNom?.trim();
    const prenom = this.regPrenom?.trim();
    const email = this.regEmail?.trim();
    const motDePasse = this.regPassword;
    const telephone = this.regTelephone?.trim();

    if (!nom || !prenom || !email || !motDePasse || !telephone) {
      this.showAlert('Veuillez remplir tous les champs obligatoires.', 'error');
      return;
    }
    if (this.isLoading) return;

    this.isLoading = true;
    const adresse = this.regAdresse?.trim();
    this.authService.register({
      adresse: adresse || undefined,
      role: 'UTILISATEUR',
      nom,
      prenom,
      email,
      motDePasse,
      telephone
    }).pipe(timeout(15000)).subscribe({
      next: () => {
        this.isLoading = false;
        this.showAlert('Compte créé avec succès ! Redirection vers la connexion...', 'success');
        setTimeout(() => {
          this.activeTab = 'login';
          this.loginEmail = email;
          this.loginPassword = '';
          this.clearAlert();
        }, 1200);
      },
      error: (err: any) => {
        this.isLoading = false;
        this.showAlert(this.extractHttpError(err, 'Erreur lors de la création du compte.'), 'error');
      }
    });
  }

  onRegisterPro(): void {
    if (!this.proNom || !this.proPrenom || !this.proEmail || !this.proPassword || !this.proTelephone) {
      this.showAlert('Veuillez renseigner toutes vos informations professionnelles.', 'error');
      return;
    }
    if (!this.selectedDiplomeFile) {
      this.showAlert('Veuillez joindre le justificatif professionnel demandé.', 'error');
      return;
    }
    if (this.isLoading) return;

    this.isLoading = true;
    const formData = new FormData();
    formData.append('nom', this.proNom);
    formData.append('prenom', this.proPrenom);
    formData.append('email', this.proEmail);
    formData.append('motDePasse', this.proPassword);
    formData.append('telephone', this.proTelephone);
    formData.append('roleDemande', this.selectedRole);
    formData.append('justificatif', this.selectedDiplomeFile);
    if (this.regAdresse.trim()) formData.append('adresse', this.regAdresse.trim());

    this.authService.registerPro(formData).pipe(timeout(15000)).subscribe({
      next: () => {
        this.isLoading = false;
        this.proRoleLabel = this.selectedRole === 'VETERINAIRE' ? 'Vétérinaire' : 'Pharmacie';
        this.proRegistrationSuccess = true;
        this.clearAlert();
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.isLoading = false;
        this.showAlert(this.extractHttpError(err, 'Erreur lors de l’inscription professionnelle.'), 'error');
      }
    });
  }

  closeProSuccess(): void {
    this.proRegistrationSuccess = false;
    this.activeTab = 'login';
    this.loginEmail = this.proEmail;
    this.cdr.detectChanges();
  }

  onSocialLogin(provider: 'Google' | 'Microsoft'): void {
    if (provider === 'Google') {
      this.redirectToGoogleOAuth();
    } else {
      this.showAlert(`Connexion avec ${provider} non configurée.`, 'info');
    }
  }

  redirectToGoogleOAuth(): void {
    if (typeof window === 'undefined') return;

    const redirectUri = window.location.origin + '/login';
    const stored = localStorage.getItem('google_client_id');
    const clientId = (stored && !stored.includes('YOUR_') && !stored.includes('undefined')) 
      ? stored.trim() 
      : '776964320214-noticvn7h94ru8getp1qbbfsd48ce3gq.apps.googleusercontent.com';
    console.log('[Google OAuth] Client ID utilisé:', clientId);
    const state = 'google_oauth_' + Math.random().toString(36).substring(2);
    const nonce = Math.random().toString(36).substring(2);

    localStorage.setItem('medivet_google_oauth_pending', 'true');
    localStorage.setItem('medivet_google_oauth_state', state);

    // Redirection directe vers Google OAuth (affiche l'écran de sélection de compte Google)
    const googleAuthUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
      `client_id=${encodeURIComponent(clientId)}&` +
      `redirect_uri=${encodeURIComponent(redirectUri)}&` +
      `response_type=token%20id_token&` +
      `scope=${encodeURIComponent('openid email profile')}&` +
      `prompt=select_account&` +
      `state=${encodeURIComponent(state)}&` +
      `nonce=${encodeURIComponent(nonce)}`;

    window.location.href = googleAuthUrl;
  }

  private handleGoogleOAuthCallback(): void {
    if (typeof window === 'undefined') return;

    // Fragment d'URL renvoyé par Google OAuth (ex: #access_token=...&id_token=...)
    const hash = window.location.hash ? window.location.hash.substring(1) : '';
    const search = window.location.search ? window.location.search.substring(1) : '';
    const params = new URLSearchParams(hash || search);

    const idToken = params.get('id_token');
    const accessToken = params.get('access_token');
    const error = params.get('error');

    if (error) {
      this.showAlert(`Authentification Google annulée (${error}).`, 'error');
      localStorage.removeItem('medivet_google_oauth_pending');
      window.history.replaceState({}, document.title, window.location.pathname);
      return;
    }

    if (idToken) {
      try {
        const payload = this.decodeJwt(idToken);
        if (payload && payload.email) {
          this.processGoogleSuccess({
            email: payload.email,
            nom: payload.family_name || payload.name || 'Google',
            prenom: payload.given_name || 'Utilisateur',
            googleId: payload.sub,
            avatarUrl: payload.picture
          });
          return;
        }
      } catch (err) {
        console.error('Erreur décodage token Google:', err);
      }
    }

    if (accessToken) {
      this.http.get<any>('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { 'Authorization': `Bearer ${accessToken}` }
      }).subscribe({
        next: (userInfo) => {
          this.processGoogleSuccess({
            email: userInfo.email,
            nom: userInfo.family_name || userInfo.name || 'Google',
            prenom: userInfo.given_name || 'Utilisateur',
            googleId: userInfo.sub,
            avatarUrl: userInfo.picture
          });
        },
        error: () => {
          this.showAlert('Erreur lors de la récupération des données Google.', 'error');
        }
      });
      return;
    }

    // Support paramètre direct google_email (ex: ?google_email=mayssa.benamr@gmail.com)
    const directEmail = params.get('google_email') || params.get('email');
    if (directEmail && localStorage.getItem('medivet_google_oauth_pending')) {
      const parts = directEmail.split('@')[0].split('.');
      const prenom = parts[0] ? parts[0].charAt(0).toUpperCase() + parts[0].slice(1) : 'Google';
      const nom = parts[1] ? parts[1].charAt(0).toUpperCase() + parts[1].slice(1) : 'Utilisateur';
      this.processGoogleSuccess({ email: directEmail, nom, prenom });
    }
  }

  private decodeJwt(token: string): any {
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(
        atob(base64)
          .split('')
          .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
      return JSON.parse(jsonPayload);
    } catch {
      return null;
    }
  }

  private processGoogleSuccess(googleData: { email: string; nom?: string; prenom?: string; googleId?: string; avatarUrl?: string }): void {
    this.isLoading = true;
    window.history.replaceState({}, document.title, window.location.pathname);
    localStorage.removeItem('medivet_google_oauth_pending');

    this.authService.loginWithGoogle(googleData).subscribe({
      next: (user: LoginResponse) => {
        this.isLoading = false;
        sessionStorage.setItem('profile_data', JSON.stringify({
          nom: user.nom,
          prenom: user.prenom,
          email: user.email,
      telephone: user.telephone || '',
          role: user.role,
          demandeVeterinaire: user.demandeVeterinaire
        }));
        this.showAlert(`Connecté avec succès avec votre compte Google (${user.email}) ! Redirection vers PetPass...`, 'success');
        setTimeout(() => {
          this.router.navigate(['/pets']);
        }, 500);
      },
      error: () => {
        this.isLoading = false;
        this.router.navigate(['/pets']);
      }
    });
  }

  openForgotModal(): void {
    this.clearAlert();
    this.isForgotModalOpen = true;
    this.forgotStep = 1;
    this.forgotEmail = (this.loginEmail || '').trim();
    this.forgotNewPassword = '';
    this.forgotConfirmPassword = '';
    this.showForgotPassword = false;
    this.forgotToken = '';
    this.forgotLoading = false;
    this.forgotError = null;
    this.forgotInfo = null;
    this.cdr.detectChanges();
  }

  closeForgotModal(): void {
    if (this.forgotLoading) return;
    this.isForgotModalOpen = false;
    this.forgotStep = 1;
    this.forgotNewPassword = '';
    this.forgotConfirmPassword = '';
    this.forgotToken = '';
    this.forgotError = null;
    this.forgotInfo = null;
    this.cdr.detectChanges();
  }

  private extractHttpError(err: any, fallback: string): string {
    if (err?.name === 'TimeoutError') {
      return 'Le serveur met trop de temps à répondre. Veuillez réessayer.';
    }
    const raw = err?.error;
    if (typeof raw === 'string' && raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed?.errors && typeof parsed.errors === 'object') {
          const firstFieldMsg = Object.values(parsed.errors).find((v) => typeof v === 'string' && v.trim());
          if (typeof firstFieldMsg === 'string') return firstFieldMsg;
        }
        if (typeof parsed?.message === 'string' && parsed.message.trim()) {
          return parsed.message;
        }
      } catch {
        return raw;
      }
    }
    if (raw?.errors && typeof raw.errors === 'object') {
      const firstFieldMsg = Object.values(raw.errors).find((v) => typeof v === 'string' && v.trim());
      if (typeof firstFieldMsg === 'string') return firstFieldMsg;
    }
    if (typeof raw?.message === 'string' && raw.message.trim()) {
      return raw.message;
    }
    return fallback;
  }

  onForgotRequest(): void {
    const email = (this.forgotEmail || '').trim();
    this.forgotEmail = email;
    this.forgotError = null;
    this.forgotInfo = null;

    if (!email) {
      this.forgotError = 'Veuillez saisir votre adresse email.';
      this.cdr.detectChanges();
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.forgotError = 'Veuillez saisir une adresse email valide.';
      this.cdr.detectChanges();
      return;
    }
    if (this.forgotLoading) return;

    this.forgotLoading = true;
    this.cdr.detectChanges();

    this.authService.forgotPassword(email).pipe(timeout(15000)).subscribe({
      next: (res: string) => {
        this.forgotLoading = false;
        const prefix = 'Token de réinitialisation : ';
        if (res && res.includes(prefix)) {
          this.forgotToken = res.replace(prefix, '').trim();
          this.forgotInfo = 'Jeton temporaire généré (valable 1 heure). Saisissez votre nouveau mot de passe.';
          this.forgotStep = 2;
        } else {
          this.forgotToken = '';
          this.forgotError = 'Aucun compte trouvé avec cette adresse email.';
        }
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.forgotLoading = false;
        this.forgotError = this.extractHttpError(err, 'Erreur lors de la demande de réinitialisation.');
        this.cdr.detectChanges();
      }
    });
  }

  onForgotReset(): void {
    this.forgotError = null;
    this.forgotInfo = null;

    if (!this.forgotToken) {
      this.forgotError = 'Jeton manquant ou expiré. Veuillez recommencer l’étape 1.';
      this.forgotStep = 1;
      this.cdr.detectChanges();
      return;
    }
    if (!this.forgotNewPassword || this.forgotNewPassword.length < 6) {
      this.forgotError = 'Le nouveau mot de passe doit contenir au moins 6 caractères.';
      this.cdr.detectChanges();
      return;
    }
    if (this.forgotNewPassword !== this.forgotConfirmPassword) {
      this.forgotError = 'Les deux mots de passe ne correspondent pas.';
      this.cdr.detectChanges();
      return;
    }
    if (this.forgotLoading) return;

    this.forgotLoading = true;
    this.cdr.detectChanges();

    this.authService.resetPassword(this.forgotToken, this.forgotNewPassword).pipe(timeout(15000)).subscribe({
      next: () => {
        this.forgotLoading = false;
        const emailReset = this.forgotEmail;
        this.closeForgotModal();
        this.loginEmail = emailReset;
        this.loginPassword = '';
        this.showAlert('Mot de passe réinitialisé avec succès ! Vous pouvez maintenant vous connecter.', 'success');
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.forgotLoading = false;
        this.forgotError = this.extractHttpError(err, 'Erreur lors de la réinitialisation du mot de passe.');
        this.cdr.detectChanges();
      }
    });
  }
}
