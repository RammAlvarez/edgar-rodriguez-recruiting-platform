import { todayKey } from '@platform/shared';
import type { CandidateDetailDto } from '../data/api-types';

type Start = Pick<CandidateDetailDto, 'stage' | 'hiredAt' | 'startConfirmedAt' | 'openingStatus'>;

/**
 * «¿Se presentó?» (PLAN D150, audit R-22): a hire whose fecha de ingreso arrived with no start recorded, on a vacante neither
 * paused nor cancelled (as «Mi día» and the bell ask, review round 2). `today` is the Monterrey date key.
 */
export function startDue(c: Start, today: string = todayKey()): boolean {
  return c.stage === 'hired' && !!c.hiredAt && String(c.hiredAt) <= today && !c.startConfirmedAt &&
    c.openingStatus !== 'cancelled' && c.openingStatus !== 'paused';
}

/** The no-show confirmation: what it does, in the staff's words. */
export const NO_SHOW_BODY =
  'Pasa a Descartado con el motivo «No se presentó a su ingreso». La vacante vuelve a quedar en proceso si faltan plazas, ' +
  'el cliente lo verá en su resumen diario y al candidato no se le envía correo.';

/** «Cerrar a los demás» (PLAN D150): the confirmation of a Cubierta vacante's leftover applications. */
export function closeRemainingBody(count: number): string {
  const who = count === 1 ? '1 candidato sigue' : `${count} candidatos siguen`;
  return `${who} en proceso. Pasarán a Descartado con el motivo «Vacante cubierta», se cancelan sus entrevistas pendientes ` +
    'y cada uno recibe un correo breve de cierre, sin el motivo.';
}

/** The toast after «Cerrar a los demás». */
export function closeRemainingToast(closed: number, emailed: number): string {
  const head = closed === 1 ? 'Se cerró 1 postulación.' : `Se cerraron ${closed} postulaciones.`;
  return emailed ? `${head} ${emailed === 1 ? 'Se envió 1 correo de cierre.' : `Se enviaron ${emailed} correos de cierre.`}` : head;
}
