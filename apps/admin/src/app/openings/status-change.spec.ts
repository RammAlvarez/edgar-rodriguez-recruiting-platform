import { describe, expect, it } from 'vitest';
import type { CandidateStage } from '../data/recruiting-labels';
import { openCandidates, statusChangeBody } from './status-change';

const opening = (counts: Partial<Record<CandidateStage, number>>, upcoming: number, status: 'in_progress' | 'paused' | 'cancelled' = 'in_progress') => ({
  status,
  upcomingInterviews: upcoming,
  stageCounts: (['new', 'contacted', 'interview', 'suitable', 'not_suitable', 'hired', 'discarded'] as CandidateStage[]).map((stage) => ({
    stage,
    count: counts[stage] ?? 0,
  })),
});

describe('status change confirmations (PLAN D118)', () => {
  const o = opening({ new: 1, suitable: 1, hired: 1, discarded: 2 }, 1);

  it('counts only candidates still in process', () => {
    expect(openCandidates(o)).toBe(2);
  });

  it('says what a pause does to candidates and interviews', () => {
    const body = statusChangeBody(o, 'paused');
    expect(body).toContain('Los 2 candidatos en proceso verán en su postulación que la vacante está en pausa');
    expect(body).toContain('no se les envía correo');
    expect(body).toContain('La entrevista pendiente se conserva');
  });

  it('says a cancel calls off the interviews and emails the open candidates, without the motivo', () => {
    const body = statusChangeBody(o, 'cancelled');
    expect(body).toContain('Se cancelará la entrevista pendiente.');
    expect(body).toContain('recibirán un correo breve de que la vacante se canceló (sin el motivo)');
    expect(statusChangeBody(opening({}, 0), 'cancelled')).toBe('No hay entrevistas pendientes. No hay candidatos en proceso.');
  });

  it('warns that reopening a cancelled vacante leaves its interviews cancelled', () => {
    expect(statusChangeBody({ ...o, status: 'cancelled' }, 'open')).toContain('Las entrevistas que se cancelaron siguen canceladas');
    expect(statusChangeBody({ ...o, status: 'paused' }, 'open')).toContain('sus entrevistas pendientes');
  });
});
