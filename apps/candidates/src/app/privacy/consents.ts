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
