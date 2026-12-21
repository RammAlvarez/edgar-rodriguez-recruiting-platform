/** «Laura Pérez», «Laura Pérez y Ana Ruiz», «Laura Pérez, Ana Ruiz y Mario Gil». */
function names(list: readonly string[]): string {
  return list.length <= 1
    ? (list[0] ?? '')
    : `${list.slice(0, -1).join(', ')} y ${list[list.length - 1]}`;
}

/**
 * The toast after a comment (audit C-7, R-13; PLAN D146): a reply visible to the client names who will hear of it in their daily
 * digest, or says the client will see it in the portal, or that it will not see it at all; an internal note says so.
 */
export function replyToast(c: {
  visibleToClient: boolean;
  clientSees?: boolean | null;
  clientRecipients?: readonly string[] | null;
}): string {
  if (!c.visibleToClient) return 'Nota interna guardada. El cliente no la ve.';
  if (c.clientSees === false)
    return 'Respuesta guardada. La vacante está oculta al cliente: la verá cuando se publique en su portal.';
  const to = c.clientRecipients ?? [];
  return to.length
    ? `Enviado a ${names(to)}. Se lo avisamos en su resumen diario.`
    : 'Enviado. El cliente lo verá en su portal.';
}
