/**
 * «2 candidatos sin revisar», «1 mensaje nuevo» on a vacante's card (PLAN D146): what happened since the user last opened it.
 * «sin revisar», not «nuevo», so it never reads as the stage Nuevo next to it (UX inspection CL3, PLAN D156).
 */
export function newsBadges(o: {
  newCandidates?: number | string | null;
  newReplies?: number | string | null;
}): string[] {
  const candidates = Number(o.newCandidates ?? 0);
  const replies = Number(o.newReplies ?? 0);
  return [
    candidates
      ? `${candidates} ${candidates === 1 ? 'candidato sin revisar' : 'candidatos sin revisar'}`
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

/**
 * PLAN D156 (UX inspection CL5): how long the vacante has been, or was, open — «Cubierta en 5 días» once covered, «5 días
 * abierta» otherwise.
 */
export function openForText(status: string, days: string): string {
  return status === 'filled' ? `Cubierta en ${days}` : `${days} abierta`;
}

/**
 * PLAN D156 (UX inspection CL4): the agency's interview with the candidate, said as such; a past one is «Entrevistado el …»,
 * so it never reads as one the client has to attend.
 */
export function interviewLabel(at: string | Date, now: Date = new Date()): string {
  return new Date(at).getTime() < now.getTime() ? 'Entrevistado por el reclutador el' : 'Entrevista con el reclutador:';
}
