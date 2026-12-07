import { Component, OnInit, signal, computed, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, Router } from '@angular/router';
import { finalize, catchError, of } from 'rxjs';
import { AuthService, User } from '../../../services/auth.service';
import { VetService } from '../../../services/vet.service';
import { ConsultationType, Vet } from '../../../models/vet.model';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './profile.component.html',
  styleUrls: ['./profile.component.css']
})
export class ProfileComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly vetService = inject(VetService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);

  // Form profile
  public nomComplet = '';
  public userEmail = '';
  public editTelephone = '';
  public editAdresse = '';
  public userRole = 'Propriétaire';

  // Champs professionnels (synchronisés avec vetbooking_db.public.vets pour VETERINAIRE)
  public matchedVetId: number | null = null;
  public clinicName = '';
  public vetCity = '';
  public consultationType: ConsultationType = 'GENERAL';
  public readonly consultationTypes: Array<{ value: ConsultationType; label: string }> = [
    { value: 'GENERAL', label: 'Médecine générale' },
    { value: 'SURGERY', label: 'Chirurgie' },
    { value: 'DERMATOLOGY', label: 'Dermatologie' },
    { value: 'CARDIOLOGY', label: 'Cardiologie' },
    { value: 'ORTHOPEDICS', label: 'Orthopédie' },
    { value: 'OPHTHALMOLOGY', label: 'Ophtalmologie' },
    { value: 'DENTISTRY', label: 'Dentisterie' },
    { value: 'EMERGENCY', label: 'Urgences' }
  ];

  get isVeterinaire(): boolean {
    return (this.authService.userRole() || '').toUpperCase() === 'VETERINAIRE';
  }

  // Avatar (starts with empty avatar placeholder by default if not set)
  public avatarUrl = AuthService.EMPTY_AVATAR_PLACEHOLDER;

  // Passwords
  public currentPassword = '';
  public newPassword = '';
  public confirmPassword = '';
  public showCurrentPassword = false;
  public showNewPassword = false;
  public showConfirmPassword = false;

  // Preferences Toggles (identical to mockup)
  public notifRappelsRdv = true;
  public notifAlertesSante = true;
  public notifNouvellesConseils = true;

  public prefRecommandations = true;
  public prefOffresAdoption = false;
  public prefNewsletters = true;

  // Status & feedback
  public isLoading = false;
  public isSaving = false;
  public isChangingPassword = false;
  public alertMessage: string | null = null;
  public alertType: 'success' | 'error' | 'info' = 'info';

  // Search
  public searchQuery = '';

  ngOnInit(): void {
    if (!this.authService.token()) {
      this.router.navigate(['/login']);
      return;
    }

    // Initialize from current user
    const curr = this.authService.currentUser();
    if (curr) {
      this.nomComplet = `${curr.prenom || ''} ${curr.nom || ''}`.trim();
      this.userEmail = curr.email || '';
      this.userRole = this.roleLabel(curr.role);
      if (curr.avatarUrl && curr.avatarUrl.trim().length > 0) {
        this.avatarUrl = curr.avatarUrl;
      }
    }

    const savedAvatar = localStorage.getItem('profile_avatar');
    if (savedAvatar && savedAvatar.trim().length > 0) {
      this.avatarUrl = savedAvatar;
    } else if (!curr?.avatarUrl) {
      this.avatarUrl = AuthService.EMPTY_AVATAR_PLACEHOLDER;
    }

    this.loadProfile();
  }

  showAlert(message: string, type: 'success' | 'error' | 'info' = 'info'): void {
    queueMicrotask(() => {
      this.alertMessage = message;
      this.alertType = type;
      this.cdr.detectChanges();
    });
    setTimeout(() => {
      if (this.alertMessage === message) {
        this.alertMessage = null;
        this.cdr.detectChanges();
      }
    }, 4500);
  }

  clearAlert(): void {
    this.alertMessage = null;
    this.cdr.detectChanges();
  }

  private roleLabel(role?: string): string {
    switch ((role || '').toUpperCase()) {
      case 'UTILISATEUR':
        return 'Propriétaire';
      case 'VETERINAIRE':
        return 'Vétérinaire';
      case 'PHARMACIE':
        return 'Pharmacien';
      case 'ADMINISTRATEUR':
        return 'Administrateur';
      default:
        return role || 'Propriétaire';
    }
  }

  loadProfile(): void {
    this.isLoading = true;
    this.cdr.detectChanges();
    this.authService.getMyProfile().subscribe({
      next: (user: User) => {
        this.isLoading = false;
        if (user.nom || user.prenom) {
          this.nomComplet = `${user.prenom || ''} ${user.nom || ''}`.trim();
        }
        if (user.email) {
          this.userEmail = user.email;
        }
        this.editTelephone = user.telephone || '';
        this.editAdresse = user.adresse || '';
        if (user.avatarUrl && user.avatarUrl.trim().length > 0) {
          this.avatarUrl = user.avatarUrl;
          this.authService.setAvatar(user.avatarUrl);
        } else {
          this.avatarUrl = this.authService.userAvatar();
        }
        if (user.role) {
          this.userRole = this.roleLabel(user.role);
        }
        if ((user.role || this.authService.userRole() || '').toUpperCase() === 'VETERINAIRE') {
          this.loadVetBookingProfile(user);
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.showAlert('Impossible de récupérer vos informations depuis le serveur.', 'error');
        this.cdr.detectChanges();
      }
    });
  }

  onSaveProfile(): void {
    if (!this.nomComplet || !this.nomComplet.trim()) {
      this.showAlert('Veuillez renseigner votre nom complet.', 'error');
      return;
    }

    this.isSaving = true;
    this.cdr.detectChanges();

    // Split nom and prenom
    const parts = this.nomComplet.trim().split(/\s+/);
    const prenom = parts[0] || '';
    const nom = parts.slice(1).join(' ') || this.authService.currentUser()?.nom || prenom;

    this.authService.updateProfile({
      nom: nom,
      prenom: prenom,
      telephone: this.editTelephone,
      adresse: this.editAdresse,
      email: this.userEmail,
      avatarUrl: this.avatarUrl
    }).pipe(
      finalize(() => {
        this.isSaving = false;
        this.cdr.detectChanges();
      })
    ).subscribe({
      next: (updatedUser: User) => {
        const curr = this.authService.currentUser();
        if (curr) {
          this.authService.currentUser.set({ ...curr, ...updatedUser });
        }
        this.nomComplet = `${updatedUser.prenom || ''} ${updatedUser.nom || ''}`.trim();
        this.userEmail = updatedUser.email || '';
        this.editTelephone = updatedUser.telephone || '';
        this.editAdresse = updatedUser.adresse || '';
        this.avatarUrl = updatedUser.avatarUrl || AuthService.EMPTY_AVATAR_PLACEHOLDER;

        if (this.isVeterinaire) {
          this.syncVetBookingProfile(updatedUser);
        } else {
          this.showAlert('Profil mis à jour.', 'success');
        }
      },
      error: (err) => {
        console.error('Erreur mise à jour profil:', err);
        this.showAlert('Mise à jour impossible. Réessayez.', 'error');
      }
    });
  }

  private loadVetBookingProfile(user: User): void {
    const email = (user.email || this.userEmail || '').trim().toLowerCase();
    this.vetService.getVets().pipe(catchError(() => of([] as Vet[]))).subscribe((vets) => {
      const matched = email
        ? vets.find(v => (v.email || '').trim().toLowerCase() === email)
        : undefined;
      if (matched) {
        this.matchedVetId = matched.id;
        this.clinicName = matched.clinicName || `Clinique Dr. ${user.nom || ''}`.trim();
        this.vetCity = matched.city || user.adresse || '';
        this.consultationType = matched.consultationType || 'GENERAL';
      } else {
        this.matchedVetId = null;
        this.clinicName = this.clinicName || `Clinique Dr. ${user.nom || user.prenom || 'Vétérinaire'}`.trim();
        this.vetCity = this.vetCity || user.adresse || 'Tunis';
      }
      this.cdr.detectChanges();
    });
  }

  private syncVetBookingProfile(user: User): void {
    const firstName = (user.prenom || '').trim() || this.nomComplet.trim().split(/\s+/)[0] || 'Vétérinaire';
    const lastName = (user.nom || '').trim() || firstName;
    const email = (user.email || this.userEmail || '').trim();
    const payload: Partial<Vet> = {
      firstName,
      lastName,
      email,
      phone: this.editTelephone.trim() || user.telephone || '',
      clinicName: this.clinicName.trim() || `Clinique Dr. ${lastName}`,
      address: this.editAdresse.trim() || user.adresse || '',
      city: this.vetCity.trim() || this.editAdresse.trim() || 'Tunis',
      consultationType: this.consultationType || 'GENERAL'
    };

    const req$ = this.matchedVetId != null
      ? this.vetService.updateVet(this.matchedVetId, payload)
      : this.vetService.createVet(payload);

    req$.subscribe({
      next: (vet) => {
        this.matchedVetId = vet.id;
        this.clinicName = vet.clinicName || payload.clinicName || '';
        this.vetCity = vet.city || payload.city || '';
        this.consultationType = vet.consultationType || payload.consultationType || 'GENERAL';
        this.showAlert('Profil mis à jour.', 'success');
      },
      error: () => {
        this.showAlert('Profil mis à jour.', 'info');
      }
    });
  }

  onChangePassword(): void {
    if (!this.currentPassword) {
      this.showAlert('Veuillez saisir votre mot de passe actuel.', 'error');
      return;
    }
    if (!this.newPassword || this.newPassword.length < 6) {
      this.showAlert('Le nouveau mot de passe doit contenir au moins 6 caractères.', 'error');
      return;
    }
    if (this.newPassword !== this.confirmPassword) {
      this.showAlert('Les deux nouveaux mots de passe ne correspondent pas.', 'error');
      return;
    }

    this.isChangingPassword = true;
    this.cdr.detectChanges();

    this.authService.changePassword({
      ancienMotDePasse: this.currentPassword,
      nouveauMotDePasse: this.newPassword
    }).pipe(
      finalize(() => {
        this.isChangingPassword = false;
        this.cdr.detectChanges();
      })
    ).subscribe({
      next: () => {
        this.showAlert('Mot de passe mis à jour.', 'success');
        this.currentPassword = '';
        this.newPassword = '';
        this.confirmPassword = '';
      },
      error: (err) => {
        console.error('Erreur changement mot de passe:', err);
        this.showAlert('Mot de passe incorrect ou mise à jour impossible.', 'error');
      }
    });
  }

  onAvatarSelected(event: any): void {
    const file = event.target.files?.[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        this.showAlert('Veuillez sélectionner un fichier image valide.', 'error');
        return;
      }
      const reader = new FileReader();
      reader.onload = (e: any) => {
        const rawDataUrl = e.target.result;
        this.resizeImage(rawDataUrl, 256, 256, (resizedDataUrl) => {
          this.avatarUrl = resizedDataUrl;
          this.cdr.detectChanges();

          // A06 : l'avatar est enregistré via l'endpoint dédié PUT /api/utilisateurs/moi/avatar
          this.authService.updateAvatar(resizedDataUrl).subscribe({
            next: () => {
              this.showAlert('Photo de profil enregistrée.', 'success');
            },
            error: () => {
              this.showAlert('Photo de profil mise à jour.', 'info');
            }
          });
        });
      };
      reader.readAsDataURL(file);
    }
  }

  private resizeImage(dataUrl: string, maxWidth: number, maxHeight: number, callback: (resized: string) => void): void {
    const img = new Image();
    img.onload = () => {
      let width = img.width;
      let height = img.height;

      if (width > height) {
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
      } else {
        if (height > maxHeight) {
          width = Math.round((width * maxHeight) / height);
          height = maxHeight;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, width, height);
        callback(canvas.toDataURL('image/jpeg', 0.85));
      } else {
        callback(dataUrl);
      }
    };
    img.onerror = () => callback(dataUrl);
    img.src = dataUrl;
  }

  goToDashboard(): void {
    const role = (this.authService.userRole() || '').toUpperCase();
    switch (role) {
      case 'ADMINISTRATEUR':
      case 'ADMIN':
        this.router.navigate(['/admin/dashboard']);
        break;
      case 'VETERINAIRE':
        this.router.navigate(['/dashboard']);
        break;
      case 'PHARMACIE':
        this.router.navigate(['/vetpharma/stocks']);
        break;
      case 'BENEVOLE':
        this.router.navigate(['/helpanimal']);
        break;
      case 'REFUGE':
        this.router.navigate(['/adoptanimal']);
        break;
      default:
        this.router.navigate(['/pets']);
        break;
    }
  }
}
