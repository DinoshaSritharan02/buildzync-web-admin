import { unsavedChangesGuard } from './unsaved-changes.guard';

describe('unsavedChangesGuard (M7-09)', () => {
  it('allows navigation when component is clean or has no canDeactivate hook', async () => {
    expect(unsavedChangesGuard({ canDeactivate: () => true }, {} as never, {} as never, {} as never)).toBe(
      true,
    );
    expect(unsavedChangesGuard({} as never, {} as never, {} as never, {} as never)).toBe(true);
  });

  it('delegates async unsaved-changes confirmation when component is dirty', async () => {
    const blocked = await unsavedChangesGuard(
      { canDeactivate: () => Promise.resolve(false) },
      {} as never,
      {} as never,
      {} as never,
    );
    expect(blocked).toBe(false);
  });
});
