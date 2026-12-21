import { describe, expect, it } from 'vitest';
import { replyToast } from './reply-toast';

describe('reply toast (PLAN D146, audit C-7)', () => {
  it('names who will hear of a reply', () => {
    expect(
      replyToast({ visibleToClient: true, clientSees: true, clientRecipients: ['Laura Pérez'] }),
    ).toBe('Enviado a Laura Pérez. Se lo avisamos en su resumen diario.');
    expect(
      replyToast({ visibleToClient: true, clientSees: true, clientRecipients: ['A', 'B', 'C'] }),
    ).toBe('Enviado a A, B y C. Se lo avisamos en su resumen diario.');
  });

  it('says the client sees it in the portal when nobody is emailed', () => {
    expect(replyToast({ visibleToClient: true, clientSees: true, clientRecipients: [] })).toBe(
      'Enviado. El cliente lo verá en su portal.',
    );
  });

  it('says when the client does not see it', () => {
    expect(
      replyToast({ visibleToClient: true, clientSees: false, clientRecipients: [] }),
    ).toContain('oculta al cliente');
    expect(replyToast({ visibleToClient: false })).toBe(
      'Nota interna guardada. El cliente no la ve.',
    );
  });
});
