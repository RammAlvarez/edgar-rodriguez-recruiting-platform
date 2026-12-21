import type { OpeningDetailDto } from '../data/api-types';
import type { CandidateStage } from '../data/recruiting-labels';

/** Stages still in process: what a pause, a cancel or a reopen changes for the candidate (PLAN D118). */
const OPEN_STAGES: readonly CandidateStage[] = ['new', 'contacted', 'interview', 'suitable'];

type Counts = Pick<OpeningDetailDto, 'stageCounts' | 'upcomingInterviews'>;

export function openCandidates(o: Counts): number {
  return o.stageCounts.filter((s) => OPEN_STAGES.includes(s.stage)).reduce((n, s) => n + Number(s.count), 0);
}

/** One phrase or the other by count; `#` is the number. */
const pl = (n: number, one: string, many: string) => (n === 1 ? one : many).replace('#', String(n));

/** The motivo of Pausar and Cancelar reaches the client's portal (PLAN D118): the dialog says so under the field. */
export const REASON_HINT = 'El cliente verá este motivo en su portal.';

/** What happens to the candidates and the interviews, in the confirmation of each status change (PLAN D118). */
export function statusChangeBody(o: Counts & Pick<OpeningDetailDto, 'status'>, to: 'paused' | 'cancelled' | 'open'): string {
  const people = openCandidates(o);
  const upcoming = Number(o.upcomingInterviews);
  const nobody = 'No hay candidatos en proceso.';
  switch (to) {
    case 'paused':
      return [
        'No se podrán mover candidatos hasta reabrirla.',
        people > 0
          ? pl(people,
              'El candidato en proceso verá en su postulación que la vacante está en pausa, sin la entrevista; no se le envía correo.',
              'Los # candidatos en proceso verán en su postulación que la vacante está en pausa, sin la entrevista; no se les envía correo.')
          : nobody,
        upcoming > 0
          ? pl(upcoming,
              'La entrevista pendiente se conserva: cancélala desde el candidato si no va a ocurrir.',
              'Las # entrevistas pendientes se conservan: cancélalas desde cada candidato si no van a ocurrir.')
          : '',
      ].filter(Boolean).join(' ');
    case 'cancelled':
      return [
        upcoming > 0 ? pl(upcoming, 'Se cancelará la entrevista pendiente.', 'Se cancelarán las # entrevistas pendientes.') : 'No hay entrevistas pendientes.',
        people > 0
          ? pl(people,
              'El candidato en proceso recibirá un correo breve de que la vacante se canceló (sin el motivo) y conserva su etapa por si la reabres.',
              'Los # candidatos en proceso recibirán un correo breve de que la vacante se canceló (sin el motivo) y conservan su etapa por si la reabres.')
          : nobody,
      ].join(' ');
    default:
      if (o.status === 'cancelled')
        return [
          people > 0
            ? pl(people, 'El candidato que seguía en proceso volverá a verlo; no se le envía correo.',
                'Los # candidatos que seguían en proceso volverán a verlo; no se les envía correo.')
            : nobody,
          'Las entrevistas que se cancelaron siguen canceladas: prográmalas de nuevo si hace falta.',
        ].join(' ');
      return people > 0
        ? pl(people, 'El candidato en proceso volverá a ver su proceso y su entrevista pendiente; no se le envía correo.',
            'Los # candidatos en proceso volverán a ver su proceso y sus entrevistas pendientes; no se les envía correo.')
        : nobody;
  }
}
