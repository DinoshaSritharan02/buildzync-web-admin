import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ADMIN_ALLOW_MOCK_ADAPTERS } from '../../../../../testing/mock-admin-governance.adapter';
import { renderSafeTemplatePreview, sanitizePolicyPreviewText } from '../../domain/settings.models';
import { SETTINGS_REPOSITORY } from '../../domain/settings.repository';
import { MockSettingsRepository } from '../../../../../testing/mock-settings.repository';
import { AdminSettingsComponent } from './admin-settings';

describe('AdminSettingsComponent (M7-09 / ADM-SCR-009)', () => {
  function setup(sectionParam?: string) {
    TestBed.configureTestingModule({
      imports: [AdminSettingsComponent],
      providers: [
        provideRouter([]),
        MockSettingsRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
        { provide: SETTINGS_REPOSITORY, useExisting: MockSettingsRepository },
      ],
    });
    const fixture = TestBed.createComponent(AdminSettingsComponent);
    fixture.detectChanges();
    if (sectionParam === 'profile') {
      fixture.componentInstance.store.requestSectionChange('profile');
      fixture.detectChanges();
    }
    return { fixture, component: fixture.componentInstance };
  }

  it('opens subviews cleanly and triggers unsaved changes confirmation before leaving dirty template edits', () => {
    const { fixture, component } = setup();
    component.store.requestSectionChange('templates');
    fixture.detectChanges();

    component.store.tplBody.set('Modified template body {{caseId}}');
    component.store.markTemplateDirty();
    expect(component.store.tplDirty()).toBe(true);

    component.store.requestSectionChange('hub');
    expect(component.store.unsavedModalOpen()).toBe(true);
    expect(component.store.section()).toBe('templates');

    component.store.keepEditing();
    expect(component.store.unsavedModalOpen()).toBe(false);
    expect(component.store.section()).toBe('templates');

    component.store.saveTemplate();
    fixture.detectChanges();
    expect(component.store.tplDirty()).toBe(false);
    expect(component.store.actionMessage()).toContain('saved');
  });

  it('renders trilingual service categories, read-only privacy rules, and escapes unsafe preview HTML', () => {
    const preview = renderSafeTemplatePreview('Sub <img src=x>', 'Hi {{unknownToken}} and {{fullName}}');
    expect(preview.subjectPreview).not.toContain('<');
    expect(preview.bodyPreview).toContain('[BLOCKED:unknownToken]');
    expect(sanitizePolicyPreviewText('# Heading\n<script>evil()</script>Safe text')).not.toContain(
      '<script>',
    );

    const { fixture, component } = setup();
    component.store.requestSectionChange('taxonomy');
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Structural Civil Works');
    expect(fixture.nativeElement.textContent).toContain('Read-Only Privacy Isolation Rules');

    const firstCat = component.store.categories()[0];
    component.store.toggleCategory(firstCat);
    fixture.detectChanges();
    expect(component.store.categories()[0].status).toBe('Inactive');
  });

  it('prevents role escalation in My Profile, keeps MFA read-only, and confirms session revocation', () => {
    const { fixture, component } = setup('profile');
    expect(fixture.nativeElement.textContent).toContain('PlatformAdmin (Read-Only Role)');
    expect(fixture.nativeElement.textContent).toContain('PlatformAdmin (Read-Only)');

    component.store.startEditProfile();
    component.store.profFullName.set('Modified Admin Name');
    component.store.markProfileDirty();
    fixture.detectChanges();
    expect(component.store.editingProfile()).toBe(true);

    component.store.cancelEditProfile();
    fixture.detectChanges();
    expect(component.store.editingProfile()).toBe(false);
    expect(component.store.profDirty()).toBe(false);

    component.store.requestProfileTabChange('security');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Never exposed in client console');
    expect(fixture.nativeElement.textContent).not.toContain('Disable MFA');

    component.store.requestProfileTabChange('sessions');
    fixture.detectChanges();
    component.store.requestRevokeSessions();
    expect(component.store.revokeModalOpen()).toBe(true);

    component.store.confirmRevokeSessions();
    fixture.detectChanges();
    expect(component.store.revokeModalOpen()).toBe(false);
    expect(component.store.profile()?.activeSessionCount).toBe(1);
    expect(component.store.actionMessage()).toContain('Revoked 2');
  });
});
