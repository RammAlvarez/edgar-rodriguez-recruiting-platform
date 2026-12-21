import { cancelledInterviewsText, closingBody, hireWarning, needsInterview, noInterviewWarning, pendingAuthorization, reverseBody, reversesDecision, TRANSFER_WARNING, transferWarning } from './stage-move';

describe('hireWarning (PLAN D114)', () => {
  it('lists what is missing and what nobody validated yet', () => {
    expect(hireWarning(['RFC', 'NSS'], ['CURP'])).toBe(' Faltan 2 documentos obligatorios: RFC, NSS. Sin revisar: CURP.');
    expect(hireWarning(['RFC'], [])).toBe(' Falta 1 documento obligatorio: RFC.');
    expect(hireWarning([], [])).toBe('');
  });
});

describe('transfer consent (PLAN D129)', () => {
  it('warns on a move to Apto or Contratado without the consent, never otherwise', () => {
    expect(transferWarning('suitable', false)).toBe(TRANSFER_WARNING);
    expect(transferWarning('hired', false)).toBe(TRANSFER_WARNING);
    expect(transferWarning('suitable', true)).toBeNull();
    expect(transferWarning('interview', false)).toBeNull();
    expect(transferWarning('suitable', undefined)).toBeNull();
    expect(TRANSFER_WARNING).toBe('El candidato aún no autoriza compartir sus datos con el cliente; verá solo sus iniciales.');
  });

  it('shows the chip at Apto or later while the consent is missing', () => {
    expect(pendingAuthorization({ stage: 'suitable', clientTransferAuthorized: false })).toBe(true);
    expect(pendingAuthorization({ stage: 'hired', clientTransferAuthorized: false })).toBe(true);
    expect(pendingAuthorization({ stage: 'suitable', clientTransferAuthorized: true })).toBe(false);
    expect(pendingAuthorization({ stage: 'interview', clientTransferAuthorized: false })).toBe(false);
  });
});

describe('reversing a decision (PLAN D132)', () => {
  it('asks a reason out of Apto, No apto and Descartado, but not on to Contratado', () => {
    expect(reversesDecision('suitable', 'new')).toBe(true);
    expect(reversesDecision('not_suitable', 'suitable')).toBe(true);
    expect(reversesDecision('discarded', 'contacted')).toBe(true);
    expect(reversesDecision('suitable', 'hired')).toBe(false);
    expect(reversesDecision('interview', 'new')).toBe(false);
  });

  it('reminds that the client already saw a candidate leaving Apto', () => {
    expect(reverseBody('suitable', 'new', true)).toBe('Pasa de Apto a Nuevo. El cliente ya vio su nombre. El motivo queda en el historial.');
    expect(reverseBody('suitable', 'new', false)).toContain('solo con sus iniciales');
    expect(reverseBody('discarded', 'new', true)).toBe('Pasa de Descartado a Nuevo. El motivo queda en el historial.');
  });
});

describe('interviews and the stage (PLAN D142)', () => {
  const now = new Date('2027-01-05T16:00:00Z');

  it('opens «Programar entrevista» unless an upcoming one is pending', () => {
    expect(needsInterview([], now)).toBe(true);
    expect(needsInterview([{ outcome: 'pending', scheduledAt: new Date('2027-01-04T16:00:00Z') }], now)).toBe(true);
    expect(needsInterview([{ outcome: 'cancelled', scheduledAt: new Date('2027-01-06T16:00:00Z') }], now)).toBe(true);
    expect(needsInterview([{ outcome: 'pending', scheduledAt: new Date('2027-01-06T16:00:00Z') }], now)).toBe(false);
  });

  it('says how many interviews a move called off, and warns when none was scheduled', () => {
    expect(cancelledInterviewsText(0)).toBe('');
    expect(cancelledInterviewsText(1)).toBe(' Se canceló 1 entrevista pendiente.');
    expect(cancelledInterviewsText(2)).toBe(' Se cancelaron 2 entrevistas pendientes.');
    expect(noInterviewWarning('Juan Pérez García')).toBe('Juan Pérez García quedó en Entrevista sin entrevista programada.');
  });
});

describe('closingBody (PLAN D147)', () => {
  it('says the effects, and what a reversal or an undone hire means', () => {
    expect(closingBody('interview', 'discarded', true)).toBe('Sus entrevistas pendientes se cancelan y le enviamos un correo breve de cierre, sin el motivo.');
    expect(closingBody('not_suitable', 'discarded', true)).toContain('No se le envía otro correo.');
    expect(closingBody('suitable', 'not_suitable', true)).toContain('El cliente ya vio su nombre.');
    expect(closingBody('hired', 'discarded', true)).toMatch(/^Deshace la contratación/);
  });
});
