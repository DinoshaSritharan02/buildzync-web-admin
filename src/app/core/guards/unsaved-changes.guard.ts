import { CanDeactivateFn } from '@angular/router';

export interface HasUnsavedChanges {
  canDeactivate(): boolean | Promise<boolean>;
}

/**
 * Prevents accidental navigation away from dirty Admin forms (Announcement composer,
 * Templates, Policies, Profile, Service Categories). Supports in-component async
 * confirmation modal resolution or fallback browser confirmation.
 */
export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = (component) => {
  if (!component || typeof component.canDeactivate !== 'function') {
    return true;
  }
  return component.canDeactivate();
};
