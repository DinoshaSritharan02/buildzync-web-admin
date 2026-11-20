import { Routes } from '@angular/router';
import { adminGuestGuard, adminMfaGuard } from './core/guards/admin-mfa.guard';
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
      },
      {
        path: 'users',
        loadComponent: () =>
          import('./features/governance-shells/admin-section-placeholder/admin-section-placeholder').then(
            (m) => m.AdminSectionPlaceholderComponent,
          ),
        data: {
          screenId: 'ADM-SCR-004',
          breadcrumb: 'Platform Admin > Users',
          title: 'Users & Organizations Directory',
          subtitle: 'Audit, filter, suspend, and reactivate platform accounts across Sri Lanka.',
          privacyNote:
            'Account state (Active/Suspended) is independent of Contractor verification status (ADM-STATE-01). Self-suspension is blocked.',
          milestoneRef: 'M7-08',
        },
      },
      {
        path: 'projects',
        loadComponent: () =>
          import('./features/governance-shells/admin-section-placeholder/admin-section-placeholder').then(
            (m) => m.AdminSectionPlaceholderComponent,
          ),
        data: {
          screenId: 'ADM-SCR-005',
          breadcrumb: 'Platform Admin > Projects',
          title: 'Projects Oversight',
          subtitle: 'Metadata-only construction portfolio monitoring.',
          privacyNote:
            'ADM-PRIV-01: Contract sums, financial progress, street plot addresses, Owner contacts, private chats, and Company AI Vaults are omitted by default.',
          milestoneRef: 'M7-08',
        },
      },
      {
        path: 'verification',
        loadComponent: () =>
          import('./features/governance-shells/admin-section-placeholder/admin-section-placeholder').then(
            (m) => m.AdminSectionPlaceholderComponent,
          ),
        data: {
          screenId: 'ADM-SCR-006',
          breadcrumb: 'Platform Admin > Verification',
          title: 'Business Verification & Compliance Queue',
          subtitle: 'Adjudicate Contractor BRN/CIDA evidence submissions and appeals (ADM-UC-035).',
          privacyNote:
            'Evidence previews require short-lived server grants. Approval requires completed checklist and exact case rowVersion.',
          milestoneRef: 'M7-07',
        },
      },
      {
        path: 'notifications',
        loadComponent: () =>
          import('./features/governance-shells/admin-section-placeholder/admin-section-placeholder').then(
            (m) => m.AdminSectionPlaceholderComponent,
          ),
        data: {
          screenId: 'ADM-SCR-007',
          breadcrumb: 'Platform Admin > Notifications',
          title: 'Platform Communications & Announcements',
          subtitle: 'Manage platform inbox, targeted broadcasts, and outbox delivery retries.',
          privacyNote:
            'Announcement delivery retries must be idempotent; read status never constitutes legal or contract acknowledgement.',
          milestoneRef: 'M7-09',
        },
      },
      {
        path: 'audit',
        loadComponent: () =>
          import('./features/governance-shells/admin-section-placeholder/admin-section-placeholder').then(
            (m) => m.AdminSectionPlaceholderComponent,
          ),
        data: {
          screenId: 'ADM-SCR-008',
          breadcrumb: 'Platform Admin > Audit Log',
          title: 'Platform Audit & Security Forensics',
          subtitle: 'Immutable chronological ledger for Activity, Sign-In & MFA, and Access Denied events.',
          privacyNote:
            'Auth tokens, secrets, and raw confidential payloads are redacted server-side; CSV exports are audited.',
          milestoneRef: 'M7-09',
        },
      },
      {
        path: 'settings',
        loadComponent: () =>
          import('./features/governance-shells/admin-section-placeholder/admin-section-placeholder').then(
            (m) => m.AdminSectionPlaceholderComponent,
          ),
        data: {
          screenId: 'ADM-SCR-009',
          breadcrumb: 'Platform Admin > Settings',
          title: 'Platform Configuration & Settings Hub',
          subtitle: 'Notification templates, legal policies, trade categories, and Admin profile/sessions.',
          privacyNote:
            'Admin profile updates cannot escalate roles; session revocation invalidates secondary privileged tokens.',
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
