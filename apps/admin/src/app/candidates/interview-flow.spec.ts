import { describe, expect, it } from 'vitest';
import { nextStepAfterResult } from './interview-flow';

describe('nextStepAfterResult (PLAN D142)', () => {
  it('proposes Apto or No apto after «Asistió» while no decision was taken', () => {
    const q = nextStepAfterResult('Juan Pérez García', 'pending', 'attended', 'interview');
    expect(q?.title).toBe('Juan Pérez García asistió. ¿Lo mueves a Apto o No apto?');
    expect(q?.choices.map((c) => c.value)).toEqual(['suitable', 'not_suitable']);
    expect(nextStepAfterResult('Juan', 'pending', 'attended', 'suitable')).toBeNull();
  });

  it('proposes Reprogramar or Descartar after «No se presentó» on an open application', () => {
    const q = nextStepAfterResult('Juan Pérez García', 'pending', 'no_show', 'interview');
    expect(q?.title).toBe('Juan Pérez García no se presentó. ¿Reprogramas o lo descartas?');
    expect(q?.choices.map((c) => c.value)).toEqual(['reschedule', 'discarded']);
    expect(nextStepAfterResult('Juan', 'pending', 'no_show', 'discarded')).toBeNull();
    expect(nextStepAfterResult('Juan', 'pending', 'no_show', 'hired')).toBeNull();
  });

  it('proposes nothing when the result did not change or is not a result', () => {
    expect(nextStepAfterResult('Juan', 'attended', 'attended', 'interview')).toBeNull();
    expect(nextStepAfterResult('Juan', null, 'pending', 'interview')).toBeNull();
    expect(nextStepAfterResult('Juan', 'pending', 'cancelled', 'interview')).toBeNull();
  });
});
