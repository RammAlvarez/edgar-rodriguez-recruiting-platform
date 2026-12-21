import type { components } from '@platform/shared';

type S = components['schemas'];
type Item = Pick<S['ChecklistItemDto'], 'isRequired' | 'inTemplate' | 'nameEs'> & {
  readonly current?: Pick<S['PersonDocumentDto'], 'status'> | null;
};

/** Who reads the checklist: staff say «Entregado»; the candidate reads «En revisión» (PLAN D114). */
export type ChecklistAudience = 'staff' | 'candidate';

const LABELS: Record<ChecklistAudience, Record<string, string>> = {
  staff: { pending: 'Pendiente', delivered: 'Entregado', validated: 'Validado', rejected: 'Rechazado', expired: 'Vencido' },
  candidate: { pending: 'Pendiente', delivered: 'En revisión', validated: 'Validado', rejected: 'Rechazado', expired: 'Vencido' },
};

const TONES: Record<string, string> = { validated: 'positive', rejected: 'negative', expired: 'negative' };

/** The status pill of a checklist row. The API already reads an expired document as `expired` (D115). */
export function documentStatusLabel(status: string | null | undefined, audience: ChecklistAudience): { label: string; tone: string } {
  const s = status ?? 'pending';
  return { label: LABELS[audience][s] ?? LABELS[audience]['pending']!, tone: TONES[s] ?? '' };
}

/**
 * The required documents of a checklist by state (PLAN D114): `delivered` counts every file in (delivered or validated),
 * `validated` only those reviewed and not expired; `missing` names what is not in (none, rejected or expired) and
 * `unreviewed` what is in but nobody validated yet.
 */
export function requiredDocuments(items: readonly Item[]): {
  required: number;
  delivered: number;
  validated: number;
  missing: string[];
  unreviewed: string[];
} {
  const required = items.filter((i) => i.isRequired && i.inTemplate !== false);
  const status = (i: Item) => i.current?.status ?? 'pending';
  return {
    required: required.length,
    delivered: required.filter((i) => status(i) === 'delivered' || status(i) === 'validated').length,
    validated: required.filter((i) => status(i) === 'validated').length,
    missing: required.filter((i) => !['delivered', 'validated'].includes(status(i))).map((i) => i.nameEs),
    unreviewed: required.filter((i) => status(i) === 'delivered').map((i) => i.nameEs),
  };
}

/** «1 entregado», «4 entregados». */
export function plural(n: number, singular: string, pluralForm = `${singular}s`): string {
  return `${n} ${n === 1 ? singular : pluralForm}`;
}

/**
 * PLAN D125 (UX inspection §2): the typed CURP or NSS never replaces the official document; the CURP and NSS rows say so
 * while the document is not validated. Null for other rows.
 */
export function officialProofNote(code: string, status: string | null | undefined, audience: ChecklistAudience): string | null {
  if ((code !== 'CURP' && code !== 'NSS') || status === 'validated') return null;
  const what = code === 'CURP' ? 'la CURP' : 'el NSS';
  return audience === 'candidate'
    ? // UX inspection C4 (PLAN D156): true whether or not the candidate typed it in Mi perfil.
      `Escribir ${what} en Mi perfil no basta: sube el documento oficial.`
    : `${what === 'la CURP' ? 'La CURP capturada' : 'El NSS capturado'} no sustituye el documento oficial.`;
}
