import { describe, expect, it } from 'vitest';
import { CLOSED_STAGES, columnAriaLabel, kanbanPlace, moveTargets, OPEN_STAGES } from './kanban';

describe('Kanban layout (PLAN D143)', () => {
  it('gives every open stage its column and stacks No apto and Descartado under «Cerrados»', () => {
    expect(OPEN_STAGES).toEqual(['new', 'contacted', 'interview', 'suitable', 'hired']);
    expect(CLOSED_STAGES).toEqual(['not_suitable', 'discarded']);
    expect(kanbanPlace('new')).toEqual({ column: '1', row: '1 / -1' });
    expect(kanbanPlace('hired')).toEqual({ column: '5', row: '1 / -1' });
    expect(kanbanPlace('not_suitable')).toEqual({ column: '6', row: '2' });
    expect(kanbanPlace('discarded')).toEqual({ column: '6', row: '3' });
  });

  it('names columns for screen readers', () => {
    expect(columnAriaLabel('contacted', 1)).toBe('Contactado, 1 candidato');
    expect(columnAriaLabel('new', 0)).toBe('Nuevo, sin candidatos');
    expect(columnAriaLabel('suitable', 3)).toBe('Apto, 3 candidatos');
  });

  it('offers every other stage in «Mover a…»', () => {
    expect(moveTargets('interview')).toEqual(['new', 'contacted', 'suitable', 'not_suitable', 'hired', 'discarded']);
  });
});
