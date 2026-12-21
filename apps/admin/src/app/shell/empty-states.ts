/**
 * Audit E-13 (PLAN D139): the empty tables of «Vacantes» / «Candidatos» say the next step instead of «con estos filtros»
 * when no filter is set, and speak about the covered recruiter in «Ver como reclutador».
 */
export function openingsEmpty(workspace: boolean, filtered: boolean, covering: string | null): string {
  if (filtered || !workspace) return filtered ? 'Sin vacantes con estos filtros.' : 'Aún no hay vacantes. Registra la primera con «Nueva vacante».';
  return covering
    ? `${covering} aún no tiene vacantes asignadas.`
    : 'Aún no tienes vacantes. Un administrador te las asigna; te llegará un aviso.';
}

export function candidatesEmpty(workspace: boolean, filtered: boolean, covering: string | null): string {
  if (filtered) return 'Sin candidatos con estos filtros.';
  if (!workspace) return 'Aún no hay candidatos. Captura el primero con «Nuevo candidato».';
  return covering
    ? `${covering} aún no tiene candidatos.`
    : 'Aún no tienes candidatos. Cuando tengas una vacante asignada, captúralos con «Nuevo candidato».';
}

/** Why «Nuevo candidato» is disabled: no vacante open or in process to capture for. Null when it can be used. */
export function newCandidateBlocked(openings: number | null): string | null {
  return openings === 0 ? 'No hay vacantes abiertas o en proceso donde capturarlo.' : null;
}
