import type { CandidateListItemDto, OpeningListItemDto } from './api-types';

/**
 * PLAN D142 (audit R-23): «Mis candidatos» starts on applications still in process — not Contratado, No apto or Descartado.
 * (A closed vacante's applications drop out on the API's side of «Mi día»; the list keeps them under «Todas».)
 */
export function isActiveApplication(c: Pick<CandidateListItemDto, 'stage'>): boolean {
  return c.stage !== 'hired' && c.stage !== 'not_suitable' && c.stage !== 'discarded';
}

/** «Activas» for vacantes: abierta or en proceso. */
export function isActiveOpening(o: Pick<OpeningListItemDto, 'status'>): boolean {
  return o.status === 'open' || o.status === 'in_progress';
}

/** Whole days since an instant (stage age), or null when unknown. */
export function daysSince(at: Date | string | null | undefined, now = new Date()): number | null {
  if (!at) return null;
  return Math.max(0, Math.floor((now.getTime() - new Date(at).getTime()) / 86_400_000));
}
