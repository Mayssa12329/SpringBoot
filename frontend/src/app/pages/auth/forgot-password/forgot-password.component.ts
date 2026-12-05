import { Component, NO_ERRORS_SCHEMA, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, Router } from '@angular/router';
import { AuthService } from '../../../services/auth.service';
import { timeout } from 'rxjs';

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  schemas: [NO_ERRORS_SCHEMA],
  templateUrl: './forgot-password.component.html',
  styleUrls: ['./forgot-password.component.css']
})
export class ForgotPasswordComponent {
  public step = 1;
  public email = '';
  public newPassword = '';
  public isLoading = false;
  public alertMessage: string | null = null;
  public alertType: 'success' | 'error' | 'info' = 'info';

  // Le token est privé — jamais affiché dans l'interface
  private _token = '';

  constructor(private authService: AuthService, private router: Router, private cdr: ChangeDetectorRef) {}

  showAlert(message: string, type: 'success' | 'error' | 'info' = 'info'): void {
    this.alertMessage = message;
    this.alertType = type;
    this.cdr.detectChanges();
  }

  clearAlert(): void {
    this.alertMessage = null;
    this.cdr.detectChanges();
  }

  private extractHttpError(err: any, fallback: string): string {
    const raw = err?.error;
    if (typeof raw === 'string' && raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed?.errors && typeof parsed.errors === 'object') {
          const firstFieldMsg = Object.values(parsed.errors).find((v) => typeof v === 'string' && v.trim());
          if (typeof firstFieldMsg === 'string') return firstFieldMsg;
        }
        if (typeof parsed?.message === 'string' && parsed.message.trim()) return parsed.message;
      } catch {
        return raw;
      }
    }
    if (typeof raw?.message === 'string' && raw.message.trim()) return raw.message;
    return fallback;
  }

  onRequestReset(): void {
    const cleanEmail = (this.email || '').trim();
    this.email = cleanEmail;
    if (!cleanEmail) {
      this.showAlert('Veuillez saisir votre adresse email.', 'error');
      return;
    }

    this.isLoading = true;
    this.cdr.detectChanges();
    this.authService.forgotPassword(cleanEmail).pipe(timeout(15000)).subscribe({
      next: (res: string) => {
        this.isLoading = false;
        const prefix = 'Token de réinitialisation : ';
        if (res && res.includes(prefix)) {
          this._token = res.replace(prefix, '').trim();
          this.showAlert('Jeton temporaire généré. Saisissez votre nouveau mot de passe.', 'success');
          this.step = 2;
        } else {
          this._token = '';
          this.showAlert('Aucun compte trouvé avec cette adresse email.', 'error');
        }
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.isLoading = false;
        this.showAlert(this.extractHttpError(err, 'Erreur lors de la demande de réinitialisation.'), 'error');
        this.cdr.detectChanges();
      }
    });
  }

  onResetPassword(): void {
    if (!this._token) {
      this.showAlert('Jeton manquant ou expiré. Veuillez recommencer.', 'error');
      this.step = 1;
      return;
    }
    if (!this.newPassword || this.newPassword.length < 6) {
      this.showAlert('Le mot de passe doit contenir au moins 6 caractères.', 'error');
      return;
    }

    this.isLoading = true;
    this.cdr.detectChanges();
    this.authService.resetPassword(this._token, this.newPassword).pipe(timeout(15000)).subscribe({
      next: () => {
        this.isLoading = false;
        this.showAlert('Mot de passe changé avec succès ! Redirection vers la page de connexion...', 'success');
        this.cdr.detectChanges();
        setTimeout(() => this.router.navigate(['/login'], { queryParams: { email: this.email } }), 1500);
      },
      error: (err: any) => {
        this.isLoading = false;
        this.showAlert(this.extractHttpError(err, 'Erreur lors de la réinitialisation.'), 'error');
        this.cdr.detectChanges();
      }
    });
  }
}
