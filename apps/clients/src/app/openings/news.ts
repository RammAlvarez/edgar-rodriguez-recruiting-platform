/** «2 candidatos nuevos», «1 mensaje nuevo» on a vacante's card (PLAN D146): what happened since the user last opened it. */
export function newsBadges(o: {
  newCandidates?: number | string | null;
  newReplies?: number | string | null;
}): string[] {
  const candidates = Number(o.newCandidates ?? 0);
  const replies = Number(o.newReplies ?? 0);
  return [
    candidates
      ? `${candidates} ${candidates === 1 ? 'candidato nuevo' : 'candidatos nuevos'}`
      : null,
    replies ? `${replies} ${replies === 1 ? 'mensaje nuevo' : 'mensajes nuevos'}` : null,
  ].filter((b): b is string => !!b);
}

/** Audit C-7: the toast after the client writes, naming the vacante's responsable. */
export function commentSentToast(lead: string | null | undefined): string {
  return lead ? `Enviado a ${lead}.` : 'Enviado al equipo de reclutamiento.';
}

/** Audit C-7: the empty thread names who will read it. */
export function emptyThreadText(lead: string | null | undefined): string {
  return lead
    ? `Aún no hay comentarios. Escribe aquí a ${lead}, responsable de la vacante.`
    : 'Aún no hay comentarios. Escribe aquí al equipo de reclutamiento de la vacante.';
}

/**
 * PLAN D150 (audit C-5): the required documents a hire still has to deliver, by name only — «Falta entregar: INE, CURP.»; null
 * when nothing is missing.
 */
export function missingDocumentsText(names: readonly string[] | null | undefined): string | null {
  return names?.length ? `Falta entregar: ${names.join(', ')}.` : null;
}
