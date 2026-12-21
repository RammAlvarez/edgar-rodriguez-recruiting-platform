import { describe, expect, it } from 'vitest';
import { CLIENT_RESPONSE, clientResponseDetail, clientResponseReason } from './client-response';

describe('client responses (PLAN D145)', () => {
  it('names the portal buttons', () => {
    expect(Object.values(CLIENT_RESPONSE).map((r) => r.action)).toEqual([
      'Me interesa',
      'Agendar entrevista',
      'No me interesa',
    ]);
  });

  it('shows «Otro» with its text', () => {
    expect(clientResponseReason({ reason: 'Otro', otherReason: 'No habla inglés' })).toBe(
      'Otro: No habla inglés',
    );
    expect(clientResponseReason({ reason: 'Le falta experiencia' })).toBe('Le falta experiencia');
    expect(clientResponseReason({})).toBeNull();
  });

  it('puts the motivo, the dates and the notes on one line', () => {
    expect(
      clientResponseDetail({
        kind: 'interview_requested',
        preferredDates: 'Lunes 10:00',
        notes: 'En Centro',
      }),
    ).toBe('Prefiere: Lunes 10:00 · En Centro');
    expect(clientResponseDetail({ kind: 'not_interested', reason: 'Ya cubrimos la plaza' })).toBe(
      'Ya cubrimos la plaza',
    );
    expect(clientResponseDetail({ kind: 'interested' })).toBe('');
  });
});
