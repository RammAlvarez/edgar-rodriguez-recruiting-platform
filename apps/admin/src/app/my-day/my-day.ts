import { daysShort, todayKey } from '@platform/shared';

/** «en esta etapa 6 d» / «en esta etapa < 1 d» (PLAN D142, audit R-16). */
export function stageAge(days: number | string | null | undefined): string {
  return days == null ? '' : `en esta etapa ${daysShort(days)}`;
}

/** «Hoy 15:00», «Mañana 10:00», or «Lun 4/1 15:00» for an older one waiting for its result (Monterrey). */
export function interviewWhen(at: Date | string, now = new Date()): string {
  const date = new Date(at);
  const time = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Monterrey', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
  const day = todayKey(date);
  const today = todayKey(now);
  const tomorrow = todayKey(new Date(now.getTime() + 86_400_000));
  if (day === today) return `Hoy ${time}`;
  if (day === tomorrow) return `Mañana ${time}`;
  const [, m, d] = day.split('-');
  return `${Number(d)}/${Number(m)} ${time}`;
}

/** Whether an interview of today already happened and waits for «Marcar resultado». */
export function isPast(at: Date | string, now = new Date()): boolean {
  return new Date(at).getTime() <= now.getTime();
}

/** «Mi día»'s empty sections say what to do next (audit E-13 style, PLAN D142). */
export const MY_DAY_EMPTY = {
  interviews: 'No tienes entrevistas hoy ni mañana. Al mover a alguien a Entrevista se abre «Programar entrevista».',
  documents: 'Ningún documento espera revisión. Si faltan, usa «Recordar documentos pendientes» en el perfil del candidato.',
  comments: 'No hay comentarios del cliente sin responder.',
  responses: 'No hay respuestas del cliente pendientes. Las verás aquí cuando el cliente responda en su portal sobre un candidato Apto.',
  stalled: (days: number | string) => `Todos tus candidatos en proceso cambiaron de etapa en los últimos ${days} días.`,
  authorization: 'Todos tus candidatos Apto o Contratado autorizaron compartir sus datos con el cliente.',
} as const;

/** «Fecha de ingreso: lunes 4/1»: the fecha de ingreso of a «¿Se presentó?» row (PLAN D150). */
export function startLine(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const weekday = new Intl.DateTimeFormat('es-MX', { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
  return `Fecha de ingreso: ${weekday} ${d}/${m}`;
}

/** The page's line under the title: what needs attention today, or that nothing does. */
export function myDaySummary(counts: {
  interviews: number;
  awaiting: number;
  documents: number;
  comments: number;
  responses?: number;
  starts?: number;
  stalled: number;
  authorization: number;
}): string {
  const parts = [
    counts.starts ? `${counts.starts} ${counts.starts === 1 ? 'ingreso' : 'ingresos'} por confirmar` : null,
    counts.interviews ? `${counts.interviews} ${counts.interviews === 1 ? 'entrevista' : 'entrevistas'}` : null,
    counts.awaiting ? `${counts.awaiting} sin resultado` : null,
    counts.documents ? `${counts.documents} con documentos por revisar` : null,
    counts.comments ? `${counts.comments} ${counts.comments === 1 ? 'comentario' : 'comentarios'} del cliente` : null,
    counts.responses ? `${counts.responses} ${counts.responses === 1 ? 'respuesta' : 'respuestas'} del cliente` : null,
    counts.stalled ? `${counts.stalled} ${counts.stalled === 1 ? 'detenido' : 'detenidos'}` : null,
    counts.authorization ? `${counts.authorization} sin autorización` : null,
  ].filter(Boolean);
  return parts.length ? `Pendientes: ${parts.join(' · ')}.` : 'Todo al día. Revisa tus vacantes para capturar más candidatos.';
}

/**
 * UX inspection R26: an interview's line in Mi día — the vacante, the place when there is one, and the interviewer only when it
 * is not the signed-in user («Con el cliente» and colleagues are named).
 */
export function interviewLine(
  i: { openingName: string; location?: string | null; interviewer?: string | null },
  me: string | null,
): string {
  const parts = [i.openingName];
  if (i.location) parts.push(i.location);
  if (i.interviewer && i.interviewer !== me) parts.push(i.interviewer);
  else if (!i.interviewer) parts.push('Sin entrevistador');
  return parts.join(' · ');
}
