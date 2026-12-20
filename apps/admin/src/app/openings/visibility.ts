/**
 * «Visible para el cliente / Oculta» (audit R-9, A-11; PLAN D144): whether the vacante shows in the client's portal and, in the
 * header, how many active portal users would see it.
 */
export interface VisibilityChip {
  readonly label: string;
  readonly tone: '' | 'positive';
  readonly tooltip: string;
}

export function visibilityChip(
  visible: boolean,
  portalUsers?: number | string | null,
  short = false,
): VisibilityChip {
  if (!visible)
    return {
      label: short ? 'Oculta' : 'Oculta al cliente',
      tone: '',
      tooltip: 'El cliente no ve esta vacante en su portal. Se cambia en «Editar».',
    };
  const users = portalUsers === undefined || portalUsers === null ? null : Number(portalUsers);
  const who =
    users === null
      ? ''
      : users === 0
        ? ' · sin usuarios en el portal'
        : users === 1
          ? ' · 1 usuario'
          : ` · ${users} usuarios`;
  return {
    label: short ? 'Visible' : `Visible para el cliente${who}`,
    tone: 'positive',
    tooltip:
      users === 0
        ? 'El cliente la verá en su portal cuando invites a uno de sus contactos.'
        : 'El cliente ve esta vacante y sus candidatos (iniciales hasta Apto) en su portal.',
  };
}
