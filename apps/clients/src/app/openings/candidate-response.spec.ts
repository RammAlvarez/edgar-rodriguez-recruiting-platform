import { describe, expect, it } from 'vitest';
import { alreadyAnswered, canSend, responseRequest, sentToast, type ResponseDraft } from './candidate-response';

const draft = (d: Partial<ResponseDraft> = {}): ResponseDraft => ({
  reason: null,
  otherReason: '',
  preferredDates: '',
  notes: '',
  ...d,
});

describe('client answer per candidate (PLAN D145)', () => {
  it('sends only the fields of the chosen answer', () => {
    expect(
      responseRequest(
        'interview_requested',
        draft({ preferredDates: ' Lunes 10:00 ', reason: 'Otro', notes: ' ' }),
      ),
    ).toEqual({
      kind: 'interview_requested',
      reason: null,
      otherReason: null,
      preferredDates: 'Lunes 10:00',
      notes: null,
    });
    expect(
      responseRequest(
        'not_interested',
        draft({ reason: 'Otro', otherReason: 'No habla inglés', preferredDates: 'x' }),
      ),
    ).toEqual({
      kind: 'not_interested',
      reason: 'Otro',
      otherReason: 'No habla inglés',
      preferredDates: null,
      notes: null,
    });
  });

  it('needs a motivo for «No me interesa» and the text of «Otro»', () => {
    expect(canSend('interested', draft())).toBe(true);
    expect(canSend('not_interested', draft())).toBe(false);
    expect(canSend('not_interested', draft({ reason: 'Otro' }))).toBe(false);
    expect(canSend('not_interested', draft({ reason: 'Otro', otherReason: 'x' }))).toBe(true);
    expect(canSend('not_interested', draft({ reason: 'Le falta experiencia' }))).toBe(true);
  });

  it('says who heard of it', () => {
    expect(sentToast('Mónica Soto')).toBe('Respuesta enviada. Le avisamos a Mónica Soto.');
    expect(sentToast(null)).toBe('Respuesta enviada. Le avisamos al equipo.');
  });

  it('does nothing for «Me interesa» when that is already the answer (review round 1)', () => {
    expect(alreadyAnswered('interested', 'interested')).toBe(true);
    expect(alreadyAnswered('interested', 'not_interested')).toBe(false);
    expect(alreadyAnswered('interested', null)).toBe(false);
    // The other two open their form to change the details.
    expect(alreadyAnswered('interview_requested', 'interview_requested')).toBe(false);
  });
});
