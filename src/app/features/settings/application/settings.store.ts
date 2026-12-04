import { Injectable, computed, inject, signal } from '@angular/core';
import {
  AdminProfileInfo,
  AdminSessionRecord,
  NotificationTemplateItem,
  PolicyDocType,
  PolicyHelpDocument,
  PrivacyIsolationRule,
  ProfileSubTab,
  renderSafeTemplatePreview,
  sanitizePolicyPreviewText,
  SavePolicyPayload,
  SaveTemplatePayload,
  ServiceCategoryItem,
  SettingsSection,
  SupportedLanguage,
  validatePolicyPayload,
  validateProfilePayload,
  validateTemplatePayload,
} from '../domain/settings.models';
import { SETTINGS_REPOSITORY } from '../domain/settings.repository';

@Injectable()
export class SettingsStore {
  private readonly repo = inject(SETTINGS_REPOSITORY);

  readonly loading = signal(false);
  readonly error = signal('');
  readonly actionMessage = signal('');
  readonly actionError = signal('');
  readonly saving = signal(false);

  readonly section = signal<SettingsSection>('hub');
  readonly profileTab = signal<ProfileSubTab>('info');
  readonly isDevFixture = signal(false);

  // Domain Collections
  readonly templates = signal<readonly NotificationTemplateItem[]>([]);
  readonly policies = signal<readonly PolicyHelpDocument[]>([]);
  readonly profile = signal<AdminProfileInfo | null>(null);
  readonly sessions = signal<readonly AdminSessionRecord[]>([]);
  readonly categories = signal<readonly ServiceCategoryItem[]>([]);
  readonly privacyControls = signal<readonly PrivacyIsolationRule[]>([]);

  // Template Editor Form (F-ADM-09)
  readonly tplId = signal<string | undefined>(undefined);
  readonly tplKey = signal('');
  readonly tplName = signal('');
  readonly tplChannel = signal<'Email' | 'SMS' | 'InApp'>('Email');
  readonly tplSubject = signal('');
  readonly tplBody = signal('');
  readonly tplStatus = signal<'Draft' | 'Published'>('Draft');
  readonly tplVersion = signal(1);
  readonly tplDirty = signal(false);

  // Policy Editor Form (F-ADM-10)
  readonly polId = signal<string | undefined>(undefined);
  readonly polDocType = signal<PolicyDocType>('Privacy Policy');
  readonly polTitle = signal('');
  readonly polVersionLabel = signal('v1.0');
  readonly polLanguage = signal<SupportedLanguage>('en');
  readonly polMarkdown = signal('');
  readonly polStatus = signal<'Draft' | 'Published'>('Draft');
  readonly polRevision = signal(1);
  readonly polDirty = signal(false);

  // Profile Form (F-ADM-11)
  readonly editingProfile = signal(false);
  readonly profFullName = signal('');
  readonly profPhone = signal('');
  readonly profDepartment = signal('');
  readonly profDirty = signal(false);

  // Service Category Form (ADM-UC-033)
  readonly catCode = signal('');
  readonly catNameEn = signal('');
  readonly catNameTa = signal('');
  readonly catNameSi = signal('');
  readonly catDirty = signal(false);

  // Modals (Session Revoke + Unsaved Changes Confirmation)
  readonly revokeModalOpen = signal(false);
  readonly unsavedModalOpen = signal(false);
  private pendingAction: (() => void) | null = null;
  private pendingDeactivateResolve: ((allow: boolean) => void) | null = null;

  readonly hasAnyDirtyForm = computed(
    () => this.tplDirty() || this.polDirty() || this.profDirty() || this.catDirty(),
  );

  readonly templateCounts = computed(() => {
    const list = this.templates();
    return {
      total: list.length,
      published: list.filter((t) => t.status === 'Published').length,
      draft: list.filter((t) => t.status === 'Draft').length,
    };
  });

  readonly policyCounts = computed(() => {
    const list = this.policies();
    return {
      total: list.length,
      published: list.filter((p) => p.status === 'Published').length,
      draft: list.filter((p) => p.status === 'Draft').length,
    };
  });

  readonly safeTemplatePreview = computed(() =>
    renderSafeTemplatePreview(this.tplSubject(), this.tplBody()),
  );

  readonly safePolicyPreview = computed(() =>
    sanitizePolicyPreviewText(this.polMarkdown()),
  );

  load(initialSection?: SettingsSection): void {
    this.loading.set(true);
    this.error.set('');
    this.repo.getSettingsSnapshot().subscribe({
      next: (snap) => {
        this.templates.set(snap.templates);
        this.policies.set(snap.policies);
        this.profile.set(snap.profile);
        this.sessions.set(snap.sessions);
        this.categories.set(snap.categories);
        this.privacyControls.set(snap.privacyControls);
        this.isDevFixture.set(snap.isDevFixture);

        if (snap.templates[0]) {
          this.applyTemplateToForm(snap.templates[0]);
        }
        if (snap.policies[0]) {
          this.applyPolicyToForm(snap.policies[0]);
        }
        this.applyProfileToForm(snap.profile);

        if (initialSection) {
          this.section.set(initialSection);
        }
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(
          err?.problem?.detail ||
            err?.error?.detail ||
            err?.message ||
            'Failed to load configuration hub.',
        );
        this.loading.set(false);
      },
    });
  }

  clearMessages(): void {
    this.actionMessage.set('');
    this.actionError.set('');
  }

  requestSectionChange(target: SettingsSection): void {
    if (this.section() === target) return;
    this.runWithDirtyCheck(() => {
      this.clearMessages();
      this.editingProfile.set(false);
      this.section.set(target);
    });
  }

  requestProfileTabChange(target: ProfileSubTab): void {
    if (this.profileTab() === target) return;
    this.runWithDirtyCheck(() => {
      this.clearMessages();
      this.editingProfile.set(false);
      this.profileTab.set(target);
    });
  }

  selectTemplate(tpl: NotificationTemplateItem): void {
    this.runWithDirtyCheck(() => {
      this.clearMessages();
      this.applyTemplateToForm(tpl);
    });
  }

  startNewTemplate(): void {
    this.runWithDirtyCheck(() => {
      this.clearMessages();
      this.tplId.set(undefined);
      this.tplKey.set('');
      this.tplName.set('');
      this.tplChannel.set('Email');
      this.tplSubject.set('');
      this.tplBody.set('');
      this.tplStatus.set('Draft');
      this.tplVersion.set(1);
      this.tplDirty.set(false);
    });
  }

  markTemplateDirty(): void {
    this.tplDirty.set(true);
  }

  saveTemplate(): void {
    if (this.saving()) return;
    this.clearMessages();
    const payload: SaveTemplatePayload = {
      id: this.tplId(),
      templateKey: this.tplKey(),
      name: this.tplName(),
      channel: this.tplChannel(),
      subject: this.tplSubject(),
      body: this.tplBody(),
      status: this.tplStatus(),
      expectedVersion: this.tplVersion(),
    };
    const valid = validateTemplatePayload(payload);
    if (!valid.valid) {
      this.actionError.set(valid.error ?? 'Invalid template payload.');
      return;
    }

    this.saving.set(true);
    this.repo.saveTemplate(payload).subscribe({
      next: (saved) => {
        this.templates.update((list) => {
          const exists = list.some((t) => t.id === saved.id);
          return exists ? list.map((t) => (t.id === saved.id ? saved : t)) : [saved, ...list];
        });
        this.applyTemplateToForm(saved);
        this.saving.set(false);
        this.actionMessage.set(`Template ${saved.templateKey} (v${saved.version}) saved as ${saved.status}.`);
      },
      error: (err) => {
        this.saving.set(false);
        this.actionError.set((err?.problem?.detail || err?.error?.detail || err?.message) || 'Template save failed.');
      },
    });
  }

  selectPolicy(doc: PolicyHelpDocument): void {
    this.runWithDirtyCheck(() => {
      this.clearMessages();
      this.applyPolicyToForm(doc);
    });
  }

  startNewPolicy(): void {
    this.runWithDirtyCheck(() => {
      this.clearMessages();
      this.polId.set(undefined);
      this.polDocType.set('Privacy Policy');
      this.polTitle.set('');
      this.polVersionLabel.set('v1.0');
      this.polLanguage.set('en');
      this.polMarkdown.set('');
      this.polStatus.set('Draft');
      this.polRevision.set(1);
      this.polDirty.set(false);
    });
  }

  markPolicyDirty(): void {
    this.polDirty.set(true);
  }

  savePolicy(status: 'Draft' | 'Published'): void {
    if (this.saving()) return;
    this.clearMessages();
    const payload: SavePolicyPayload = {
      id: this.polId(),
      docType: this.polDocType(),
      title: this.polTitle(),
      versionLabel: this.polVersionLabel(),
      language: this.polLanguage(),
      contentMarkdown: this.polMarkdown(),
      status,
      expectedRevision: this.polRevision(),
    };
    const valid = validatePolicyPayload(payload);
    if (!valid.valid) {
      this.actionError.set(valid.error ?? 'Invalid policy content.');
      return;
    }

    this.saving.set(true);
    this.repo.savePolicy(payload).subscribe({
      next: (saved) => {
        this.policies.update((list) => {
          const exists = list.some((p) => p.id === saved.id);
          return exists ? list.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...list];
        });
        this.applyPolicyToForm(saved);
        this.saving.set(false);
        this.actionMessage.set(
          `Policy ${saved.title} (${saved.versionLabel}, rev #${saved.revisionNumber}) saved as ${saved.status}.`,
        );
      },
      error: (err) => {
        this.saving.set(false);
        this.actionError.set((err?.problem?.detail || err?.error?.detail || err?.message) || 'Policy save failed.');
      },
    });
  }

  startEditProfile(): void {
    const p = this.profile();
    if (!p) return;
    this.clearMessages();
    this.applyProfileToForm(p);
    this.editingProfile.set(true);
  }

  cancelEditProfile(): void {
    this.editingProfile.set(false);
    this.profDirty.set(false);
    const p = this.profile();
    if (p) {
      this.applyProfileToForm(p);
    }
    this.clearMessages();
  }

  markProfileDirty(): void {
    this.profDirty.set(true);
  }

  saveProfile(): void {
    if (this.saving()) return;
    this.clearMessages();
    const payload = {
      fullName: this.profFullName(),
      phone: this.profPhone(),
      department: this.profDepartment(),
    };
    const valid = validateProfilePayload(payload);
    if (!valid.valid) {
      this.actionError.set(valid.error ?? 'Invalid profile details.');
      return;
    }

    this.saving.set(true);
    this.repo.updateProfile(payload).subscribe({
      next: (updated) => {
        this.profile.set(updated);
        this.applyProfileToForm(updated);
        this.editingProfile.set(false);
        this.saving.set(false);
        this.actionMessage.set('Administrator contact details updated cleanly.');
      },
      error: (err) => {
        this.saving.set(false);
        this.actionError.set((err?.problem?.detail || err?.error?.detail || err?.message) || 'Profile update failed.');
      },
    });
  }

  requestRevokeSessions(): void {
    this.clearMessages();
    this.revokeModalOpen.set(true);
  }

  confirmRevokeSessions(): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.repo.revokeOtherSessions().subscribe({
      next: (res) => {
        this.sessions.set(res.sessions);
        this.profile.update((p) =>
          p
            ? {
                ...p,
                activeSessionCount: res.sessions.filter((s) => s.status === 'Active').length,
              }
            : p,
        );
        this.saving.set(false);
        this.revokeModalOpen.set(false);
        this.actionMessage.set(
          res.simulationNote
            ? `Revoked ${res.revokedCount} secondary session(s). (${res.simulationNote})`
            : `Revoked ${res.revokedCount} secondary active session(s).`,
        );
      },
      error: (err) => {
        this.saving.set(false);
        this.revokeModalOpen.set(false);
        this.actionError.set((err?.problem?.detail || err?.error?.detail || err?.message) || 'Failed to revoke secondary sessions.');
      },
    });
  }

  markCategoryDirty(): void {
    this.catDirty.set(true);
  }

  createCategory(): void {
    if (this.saving()) return;
    this.clearMessages();
    this.saving.set(true);
    this.repo
      .createCategory({
        code: this.catCode(),
        nameEn: this.catNameEn(),
        nameTa: this.catNameTa(),
        nameSi: this.catNameSi(),
      })
      .subscribe({
        next: (created) => {
          this.categories.update((list) => [...list, created]);
          this.resetCategoryForm();
          this.saving.set(false);
          this.actionMessage.set(`Category ${created.code} created cleanly.`);
        },
        error: (err) => {
          this.saving.set(false);
          this.actionError.set((err?.problem?.detail || err?.error?.detail || err?.message) || 'Failed to create category.');
        },
      });
  }

  toggleCategory(cat: ServiceCategoryItem): void {
    if (this.saving()) return;
    this.clearMessages();
    this.saving.set(true);
    this.repo.toggleCategoryStatus(cat.id, cat.version).subscribe({
      next: (updated) => {
        this.categories.update((list) =>
          list.map((c) => (c.id === updated.id ? updated : c)),
        );
        this.saving.set(false);
        this.actionMessage.set(`${updated.code} status updated to ${updated.status}.`);
      },
      error: (err) => {
        this.saving.set(false);
        this.actionError.set((err?.problem?.detail || err?.error?.detail || err?.message) || 'Category status update failed.');
      },
    });
  }

  canDeactivate(): boolean | Promise<boolean> {
    if (!this.hasAnyDirtyForm()) {
      return true;
    }
    return new Promise<boolean>((resolve) => {
      this.pendingAction = null;
      this.pendingDeactivateResolve = resolve;
      this.unsavedModalOpen.set(true);
    });
  }

  keepEditing(): void {
    this.unsavedModalOpen.set(false);
    this.pendingAction = null;
    if (this.pendingDeactivateResolve) {
      const resolve = this.pendingDeactivateResolve;
      this.pendingDeactivateResolve = null;
      resolve(false);
    }
  }

  discardAndContinue(): void {
    this.unsavedModalOpen.set(false);
    this.clearAllDirtyFlags();
    if (this.pendingDeactivateResolve) {
      const resolve = this.pendingDeactivateResolve;
      this.pendingDeactivateResolve = null;
      resolve(true);
      return;
    }
    if (this.pendingAction) {
      const act = this.pendingAction;
      this.pendingAction = null;
      act();
    }
  }

  private runWithDirtyCheck(action: () => void): void {
    if (!this.hasAnyDirtyForm()) {
      action();
      return;
    }
    this.pendingDeactivateResolve = null;
    this.pendingAction = action;
    this.unsavedModalOpen.set(true);
  }

  private clearAllDirtyFlags(): void {
    this.tplDirty.set(false);
    this.polDirty.set(false);
    this.profDirty.set(false);
    this.catDirty.set(false);
    this.editingProfile.set(false);
    const currentProf = this.profile();
    if (currentProf) this.applyProfileToForm(currentProf);
    this.resetCategoryForm();
  }

  private applyTemplateToForm(tpl: NotificationTemplateItem): void {
    this.tplId.set(tpl.id);
    this.tplKey.set(tpl.templateKey);
    this.tplName.set(tpl.name);
    this.tplChannel.set(tpl.channel);
    this.tplSubject.set(tpl.subject);
    this.tplBody.set(tpl.body);
    this.tplStatus.set(tpl.status);
    this.tplVersion.set(tpl.version);
    this.tplDirty.set(false);
  }

  private applyPolicyToForm(doc: PolicyHelpDocument): void {
    this.polId.set(doc.id);
    this.polDocType.set(doc.docType);
    this.polTitle.set(doc.title);
    this.polVersionLabel.set(doc.versionLabel);
    this.polLanguage.set(doc.language);
    this.polMarkdown.set(doc.contentMarkdown);
    this.polStatus.set(doc.status);
    this.polRevision.set(doc.revisionNumber);
    this.polDirty.set(false);
  }

  private applyProfileToForm(p: AdminProfileInfo): void {
    this.profFullName.set(p.fullName);
    this.profPhone.set(p.phone);
    this.profDepartment.set(p.department);
    this.profDirty.set(false);
  }

  private resetCategoryForm(): void {
    this.catCode.set('');
    this.catNameEn.set('');
    this.catNameTa.set('');
    this.catNameSi.set('');
    this.catDirty.set(false);
  }
}
