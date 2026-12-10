import { Routes } from '@angular/router';
import { adminGuestGuard, adminMfaGuard } from './core/guards/admin-mfa.guard';
import { unsavedChangesGuard } from './core/guards/unsaved-changes.guard';
import { AdminShellComponent } from './layouts/admin-shell/admin-shell';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'admin/dashboard',
  },
  {
    path: 'admin/auth',
    canActivate: [adminGuestGuard],
    loadComponent: () =>
      import('./features/auth/admin-auth').then((m) => m.AdminAuthComponent),
  },
  {
    path: 'admin',
    component: AdminShellComponent,
    canActivate: [adminMfaGuard],
    canActivateChild: [adminMfaGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'dashboard',
      },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/dashboard/admin-dashboard').then((m) => m.AdminDashboardComponent),
        data: {
          screenId: 'ADM-SCR-003',
          breadcrumb: 'Platform Admin > Dashboard',
          title: 'Platform Dashboard',
          milestoneRef: 'M7-08',
        },
      },
      {
        path: 'users',
        loadComponent: () =>
          import('./features/users/presentation/admin-users/admin-users').then(
            (m) => m.AdminUsersComponent,
          ),
        data: {
          screenId: 'ADM-SCR-004',
          breadcrumb: 'Platform Admin > Users',
          title: 'Users & Organisations Directory',
          milestoneRef: 'M7-08',
        },
      },
      {
        path: 'projects',
        loadComponent: () =>
          import('./features/projects/presentation/admin-projects/admin-projects').then(
            (m) => m.AdminProjectsComponent,
          ),
        data: {
          screenId: 'ADM-SCR-005',
          breadcrumb: 'Platform Admin > Projects',
          title: 'Projects Oversight',
          milestoneRef: 'M7-08',
        },
      },
      {
        path: 'verification',
        loadComponent: () =>
          import('./features/verification/presentation/admin-verification/admin-verification').then(
            (m) => m.AdminVerificationComponent,
          ),
        data: {
          screenId: 'ADM-SCR-006',
          breadcrumb: 'Platform Admin > Verification',
          title: 'Business Verification Queue',
          milestoneRef: 'M7-07',
        },
      },
      {
        path: 'notifications',
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import(
            './features/notifications/presentation/admin-notifications/admin-notifications'
          ).then((m) => m.AdminNotificationsComponent),
        data: {
          screenId: 'ADM-SCR-007',
          breadcrumb: 'Platform Admin > Notifications',
          title: 'Notifications & Announcements',
          milestoneRef: 'M7-09',
        },
      },
      {
        path: 'audit',
        loadComponent: () =>
          import('./features/audit/presentation/admin-audit/admin-audit').then(
            (m) => m.AdminAuditComponent,
          ),
        data: {
          screenId: 'ADM-SCR-008',
          breadcrumb: 'Platform Admin > Audit Log',
          title: 'Platform Audit & Governance Log',
          milestoneRef: 'M7-09',
        },
      },
      {
        path: 'settings',
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import('./features/settings/presentation/admin-settings/admin-settings').then(
            (m) => m.AdminSettingsComponent,
          ),
        data: {
          screenId: 'ADM-SCR-009',
          breadcrumb: 'Platform Admin > Settings',
          title: 'Platform Configuration & Settings',
          milestoneRef: 'M7-09',
        },
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'admin/dashboard',
  },
];
