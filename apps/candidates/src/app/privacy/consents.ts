/** The checkboxes of the candidate's aviso de privacidad (PLAN D129); the demo and the specs find them by these labels. */
export const CONSENT = {
  dataUse:
    'He leído el aviso de privacidad y acepto el tratamiento de mis datos, incluido el sueldo ofrecido, para las finalidades necesarias.',
  clientTransfer:
    'Autorizo que, cuando me seleccionen, la empresa de la vacante vea mi nombre, el sueldo ofrecido, mi entrevista y el avance de mis documentos.',
  talentPool: 'Acepto que conserven mi perfil para ofrecerme otras vacantes (bolsa de talento).',
} as const;

/** A version published after the one the candidate accepted asks again with this title. */
export function privacyTitle(status: { accepted: boolean; acceptedVersion: unknown }): string {
  return !status.accepted && status.acceptedVersion != null ? 'Actualizamos nuestro aviso de privacidad' : 'Aviso de privacidad';
}

/** The two optional consents as «Mis autorizaciones» shows them (PLAN D129). */
export interface ConsentChoice {
  readonly clientTransfer: boolean;
  readonly talentPool: boolean;
}

const same = (a: ConsentChoice, b: ConsentChoice) => a.clientTransfer === b.clientTransfer && a.talentPool === b.talentPool;

/**
 * Whether a fresh read of the consents may replace the checkboxes (review round 1): at first, while the candidate has not
 * changed them since the last read, or when they already say the same. A refetch never undoes a change not yet saved.
 */
export function mayReseedConsents(seeded: ConsentChoice | null, local: ConsentChoice, server: ConsentChoice): boolean {
  return !seeded || same(local, seeded) || same(local, server);
}
