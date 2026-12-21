import { deactivatedToast, deactivationLines } from './deactivate-client-dialog';

describe('«Desactivar cliente» (PLAN D152)', () => {
  it('lists what the client leaves behind', () => {
    const lines = deactivationLines({
      openOpenings: [{ id: '1', name: 'HEB – Cajero', status: 'open' }],
      portalUsers: [
        { id: 'a', displayName: 'Gabriela Ruiz', email: 'g@x.mx' },
        { id: 'b', displayName: 'Luis Peña', email: 'l@x.mx' },
      ],
      canDeactivatePortalUsers: true,
    });
    expect(lines[1]).toBe('Tiene 1 vacante abierta o en proceso: HEB – Cajero. Siguen como están salvo que las pauses.');
    expect(lines[2]).toBe('2 usuarios del portal siguen activos: Gabriela Ruiz, Luis Peña. Pueden seguir entrando al portal, pero ya no recibirán el resumen diario.');
    expect(deactivationLines({ openOpenings: [], portalUsers: [], canDeactivatePortalUsers: false }).slice(1)).toEqual([
      'No tiene vacantes abiertas ni en proceso.',
      'No tiene usuarios activos en el portal.',
    ]);
  });

  it('says what was done', () => {
    expect(deactivatedToast(0, 0)).toBe('Cliente desactivado.');
    expect(deactivatedToast(2, 1)).toBe('Cliente desactivado. Se pausaron 2 vacantes. Se desactivó 1 usuario del portal.');
  });
});
