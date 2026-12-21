import { describe, expect, it, vi } from 'vitest';
import { refreshOnFocus } from './refresh-on-focus';

describe('refreshOnFocus (audit E-14)', () => {
  it('re-fetches when the page is visible again, at most once per gap', () => {
    let listener: (() => void) | null = null;
    const doc = {
      visibilityState: 'hidden' as DocumentVisibilityState,
      addEventListener: (_: string, l: () => void) => (listener = l),
      removeEventListener: vi.fn(),
    };
    let t = 0;
    const refresh = vi.fn();
    const stop = refreshOnFocus(doc as never, refresh, () => t, 30_000);

    t = 60_000;
    listener!();
    expect(refresh).not.toHaveBeenCalled();
    doc.visibilityState = 'visible';
    listener!();
    expect(refresh).toHaveBeenCalledOnce();
    t = 70_000;
    listener!();
    expect(refresh).toHaveBeenCalledOnce();
    stop();
    expect(doc.removeEventListener).toHaveBeenCalledOnce();
  });
});
