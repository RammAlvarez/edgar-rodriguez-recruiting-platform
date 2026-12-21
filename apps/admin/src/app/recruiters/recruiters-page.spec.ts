import { conversion } from './recruiters-page';

describe('conversion (PLAN D149)', () => {
  it('is contratados over presentados (ever reached Apto), truncated', () => {
    expect(conversion({ candidatesPresented: 3, candidatesHired: 2 })).toBe('66 %');
    expect(conversion({ candidatesPresented: 0, candidatesHired: 0 })).toBe('—');
  });
});
