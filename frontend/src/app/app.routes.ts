import { Routes } from '@angular/router';
import { LoginComponent } from './pages/auth/login/login.component';
import { RegisterComponent } from './pages/auth/register/register.component';
import { ForgotPasswordComponent } from './pages/auth/forgot-password/forgot-password.component';
import { BookingComponent } from './pages/booking/booking.component';
import { DashboardComponent } from './pages/dashboard/dashboard.component';
import { VetScheduleComponent } from './pages/vet-schedule/vet-schedule.component';
import { VetPatientsComponent } from './pages/vet-patients/vet-patients.component';
import { AdoptAnimalComponent } from './pages/adoptanimal/adoptanimal.component';
import { MesCandidaturesComponent } from './pages/mes-candidatures/mes-candidatures.component';
import { VetPharmaComponent } from './pages/vetpharma/vetpharma.component';
import { VetPharmaStocksComponent } from './pages/vetpharma-stocks/vetpharma-stocks.component';
import { VetPharmaCatalogueComponent } from './pages/vetpharma-catalogue/vetpharma-catalogue.component';
import { VetPharmaPharmaciesComponent } from './pages/vetpharma-pharmacies/vetpharma-pharmacies.component';
import { VetPharmaReserveComponent } from './pages/vetpharma-reserve/vetpharma-reserve.component';
import { VetPharmaTempReservationComponent } from './pages/vetpharma-temp-reservation/vetpharma-temp-reservation.component';
import { VetPharmaVetReservationsComponent } from './pages/vetpharma-vet-reservations/vetpharma-vet-reservations.component';
import { HelpAnimalPage } from './pages/helpanimal/help-animal/help-animal-page';
import { RescueCoordinationComponent } from './pages/rescuecoordination/rescue-coordination.component';
import { RescueMissionsComponent } from './pages/rescue-missions/rescue-missions.component';
import { PetsComponent } from './pages/pets/pets.component';
import { ProfileComponent } from './pages/auth/profile/profile.component';
import { AuthGuard } from './auth.guard';
import { AdminGuard } from './admin.guard';
import { RoleGuard } from './role.guard';
import { AdminDashboardComponent } from './pages/admin-dashboard/admin-dashboard.component';
import { AdminModerationComponent } from './pages/admin-moderation/admin-moderation.component';
import { VetVaccinationsComponent } from './pages/vet-vaccinations/vet-vaccinations.component';

export const routes: Routes = [
  { path: '',              redirectTo: '/auth/login', pathMatch: 'full' },
  { path: 'auth/login',           component: LoginComponent },
  { path: 'login',                component: LoginComponent },
  { path: 'auth/register',        component: RegisterComponent },
  { path: 'register',             component: RegisterComponent },
  { path: 'auth/forgot-password', component: ForgotPasswordComponent },
  { path: 'forgot-password',      component: ForgotPasswordComponent },
  { path: 'admin',         redirectTo: '/admin/dashboard', pathMatch: 'full' },
  { path: 'admin/dashboard', component: AdminDashboardComponent, canActivate: [AdminGuard] },
  { path: 'admin/dashboard-preview', component: AdminDashboardComponent, canActivate: [AdminGuard], data: { preview: true } },
  { path: 'admin/moderation', component: AdminModerationComponent, canActivate: [AdminGuard] },
  { path: 'admin/roles', component: AdminModerationComponent, canActivate: [AdminGuard] },
  { path: 'admin/moderation-preview', component: AdminModerationComponent, canActivate: [AdminGuard], data: { preview: true } },
  { path: 'admin-roles', component: AdminModerationComponent, canActivate: [AdminGuard] },
  { path: 'pets', component: PetsComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['UTILISATEUR'] } },
  { path: 'profile',       component: ProfileComponent, canActivate: [AuthGuard] },
  { path: 'booking', component: BookingComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['UTILISATEUR'] } },
  { path: 'dashboard', component: DashboardComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['VETERINAIRE'] } },
  { path: 'vet-schedule', component: VetScheduleComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['VETERINAIRE'] } },
  { path: 'agenda', component: VetScheduleComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['VETERINAIRE'] } },
  { path: 'vet-patients', component: VetPatientsComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['VETERINAIRE'] } },
  { path: 'vet-consultations', component: PetsComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['VETERINAIRE'] } },
  { path: 'mes-patients', component: VetPatientsComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['VETERINAIRE'] } },
  { path: 'vet-vaccinations', component: VetVaccinationsComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['VETERINAIRE'] } },
  { path: 'vaccinations-traitements', component: VetVaccinationsComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['VETERINAIRE'] } },
  { path: 'adoptanimal',   component: AdoptAnimalComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['UTILISATEUR', 'VETERINAIRE', 'REFUGE'] } },
  { path: 'mes-candidatures', component: MesCandidaturesComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['UTILISATEUR', 'VETERINAIRE', 'REFUGE'] } },
  { path: 'vetpharma', component: VetPharmaComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['UTILISATEUR', 'VETERINAIRE', 'PHARMACIE'] } },
  { path: 'vetpharma/catalogue', component: VetPharmaCatalogueComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['UTILISATEUR', 'VETERINAIRE', 'PHARMACIE'] } },
  { path: 'vetpharma-catalogue', component: VetPharmaCatalogueComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['UTILISATEUR', 'VETERINAIRE', 'PHARMACIE'] } },
  { path: 'vetpharma/pharmacies', component: VetPharmaPharmaciesComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['UTILISATEUR', 'VETERINAIRE', 'PHARMACIE'] } },
  { path: 'vetpharma-pharmacies', component: VetPharmaPharmaciesComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['UTILISATEUR', 'VETERINAIRE', 'PHARMACIE'] } },
  { path: 'vetpharma/reserver', component: VetPharmaReserveComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['UTILISATEUR', 'VETERINAIRE'] } },
  { path: 'vetpharma-reserver', component: VetPharmaReserveComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['UTILISATEUR', 'VETERINAIRE'] } },
  { path: 'vetpharma/reservation-temporaire', component: VetPharmaTempReservationComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['UTILISATEUR', 'VETERINAIRE'] } },
  { path: 'reservation-temporaire', component: VetPharmaTempReservationComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['UTILISATEUR', 'VETERINAIRE'] } },
  { path: 'vetpharma/reservations-medicaments', component: VetPharmaVetReservationsComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['PHARMACIE', 'VETERINAIRE'] } },
  { path: 'reservations-medicaments', component: VetPharmaVetReservationsComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['PHARMACIE', 'VETERINAIRE'] } },
  { path: 'vetpharma/stocks', component: VetPharmaStocksComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['PHARMACIE'] } },
  { path: 'gestion-stocks', component: VetPharmaStocksComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['PHARMACIE'] } },
  { path: 'helpanimal',    component: HelpAnimalPage, canActivate: [AuthGuard, RoleGuard], data: { roles: ['UTILISATEUR', 'VETERINAIRE', 'BENEVOLE'] } },
  { path: 'rescuecoordination', component: RescueCoordinationComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['UTILISATEUR', 'VETERINAIRE', 'BENEVOLE'] } },
  { path: 'rescue',        component: RescueCoordinationComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['UTILISATEUR', 'VETERINAIRE', 'BENEVOLE'] } },
  { path: 'rescue-missions', component: RescueMissionsComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['UTILISATEUR', 'VETERINAIRE', 'BENEVOLE'] } },
  { path: 'missions-sauvetage', component: RescueMissionsComponent, canActivate: [AuthGuard, RoleGuard], data: { roles: ['UTILISATEUR', 'VETERINAIRE', 'BENEVOLE'] } },
  { path: '**',            redirectTo: '/auth/login' }
];
