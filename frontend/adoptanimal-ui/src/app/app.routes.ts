import { Routes } from '@angular/router';
import { ShellComponent } from './layout/shell.component';

export const routes: Routes = [
  {
    path: '',
    component: ShellComponent,
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'adopt-animal' },
      {
        path: 'adopt-animal',
        title: 'AdoptAnimal',
        loadComponent: () => import('./pages/adopt-animal.component').then(m => m.AdoptAnimalComponent)
      },
      {
        path: ':section',
        loadComponent: () => import('./pages/placeholder.component').then(m => m.PlaceholderComponent)
      }
    ]
  }
];
