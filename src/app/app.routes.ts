import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { roleGuard } from './core/guards/role.guard';
import { AuthComponent } from './features/auth/auth.component';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'login',
  },
  {
    path: 'login',
    component: AuthComponent,
    data: { mode: 'login' },
  },
  {
    path: 'register',
    component: AuthComponent,
    data: { mode: 'register' },
  },
  {
    path: 'app',
    canActivate: [authGuard, roleGuard],
    data: { roles: ['USER'] },
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'calendar',
      },
      {
        path: 'calendar',
        loadComponent: () =>
          import('./features/tracker/calendar.component').then((m) => m.CalendarComponent),
      },
      {
        path: 'add-symptom',
        loadComponent: () =>
          import('./features/tracker/symptom-form.component').then((m) => m.SymptomFormComponent),
      },
      {
        path: 'privacy',
        loadComponent: () =>
          import('./features/privacy/privacy.component').then((m) => m.PrivacyComponent),
      },
    ],
  },
  {
    path: 'admin',
    canActivate: [authGuard, roleGuard],
    data: { roles: ['ADMIN'] },
    loadComponent: () =>
      import('./features/admin/admin.component').then((m) => m.AdminComponent),
  },
  {
    path: '**',
    redirectTo: 'login',
  },
];