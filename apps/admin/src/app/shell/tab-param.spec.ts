import { describe, expect, it } from 'vitest';
import { tabIndex } from './tab-param';

describe('tabIndex (PLAN D141)', () => {
  const tabs = ['documentos', 'entrevistas', 'historial'];

  it('selects the tab a link names', () => {
    expect(tabIndex(tabs, 'documentos')).toBe(0);
    expect(tabIndex(tabs, 'historial')).toBe(2);
  });

  it('falls back to the first tab', () => {
    expect(tabIndex(tabs, null)).toBe(0);
    expect(tabIndex(tabs, 'otra')).toBe(0);
  });
});
