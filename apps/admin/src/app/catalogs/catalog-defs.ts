import { formatDateKey, type MeDto } from '@platform/shared';
import { hasGrant } from '@platform/ui/session';
import type { CatalogsDto } from '../data/api-types';
import { GRANTS } from '../data/labels';

export type FieldType = 'text' | 'number' | 'toggle' | 'select' | 'date';

export interface CatalogField {
  readonly key: string;
  readonly label: string;
  readonly type: FieldType;
  readonly required?: boolean;
  readonly options?: readonly { readonly value: string | null; readonly label: string }[];
  /** Only editable when creating (a stable key other modules refer to). */
  readonly createOnly?: boolean;
  readonly hint?: string;
  readonly default?: unknown;
  /** Payroll data (D108): shown only to a user with a payroll grant. */
  readonly payrollOnly?: boolean;
  /** Kept in the form (an edit sends the stored value back) but not shown: set by {@link catalogsFor}. */
  readonly hidden?: boolean;
  /** Read-only on a row the platform uses (`isSystem`, PLAN D147): its name and «Activo» never change. */
  readonly systemFixed?: boolean;
}

export interface CatalogColumn {
  readonly key: string;
  readonly label: string;
  readonly format?: (row: Row) => string;
  readonly numeric?: boolean;
  /** Payroll data (D108): shown only to a user with a payroll grant. */
  readonly payrollOnly?: boolean;
}

export type Row = Record<string, unknown> & { readonly id: string };

/** One tab of Catálogos: where its rows are in `GET /v1/catalogs`, its columns, and the fields of its side panel. */
export interface CatalogDef {
  readonly key: string;
  readonly label: string;
  /** Route segment under /v1/catalogs. */
  readonly path: string;
  readonly singular: string;
  readonly rows: (c: CatalogsDto) => readonly Row[];
  readonly columns: readonly CatalogColumn[];
  readonly fields: readonly CatalogField[];
  readonly hasActive: boolean;
  /** The whole tab is payroll data (D108). */
  readonly payrollOnly?: boolean;
  /** Rows that are payroll data (D108), hidden without a payroll grant. */
  readonly payrollRow?: (row: Row) => boolean;
  /** False when a new row needs a hidden field (a bank's SPEI code): «Agregar» is not offered. */
  readonly canCreate?: boolean;
  /** A «Buscar» box over the table (long lists: the 51 municipios), matching the first column (PLAN D131 normaliser). */
  readonly searchable?: boolean;
}

/** PLAN D135: who a document type is asked of. */
export const DOCUMENT_TYPE_SCOPE: Record<string, string> = { both: 'Ambos', candidate: 'Candidatos', employee: 'Empleados' };

const yesNo = (key: string) => (r: Row) => (r[key] ? 'Sí' : 'No');
const active: CatalogField = { key: 'isActive', label: 'Activo', type: 'toggle', default: true };

/** PLAN D147: the lists of motivos, one per `ReasonKind`. */
export type ReasonKind = 'not_suitable' | 'discarded' | 'document_rejection' | 'client_decline';

/** «Pide el texto» for «Otro»; «Lo usa la plataforma» for the rows the platform writes itself (name and «Activo» fixed). */
export function reasonUse(r: Row): string {
  return r['isOther'] ? 'Pide escribir el motivo' : r['isSystem'] ? 'Lo usa la plataforma' : '';
}

/** PLAN D153: «Referido» asks who referred; «Otro» asks which fuente. */
export function sourceUse(r: Row): string {
  return r['isOther'] ? 'Pide escribir la fuente' : r['isReferral'] ? 'Pide «Referido por»' : '';
}

/** One reason catalog tab (PLAN D147): the rows of its kind; the kind travels as a hidden field. */
function reasonCatalog(key: string, kind: ReasonKind, label: string): CatalogDef {
  return {
    key,
    label,
    path: 'reasons',
    singular: 'motivo',
    rows: (c) => (c.reasons as unknown as Row[]).filter((r) => r['kind'] === kind),
    columns: [
      { key: 'nameEs', label: 'Motivo' },
      { key: 'sortOrder', label: 'Orden', numeric: true },
      { key: 'isSystem', label: 'Uso', format: reasonUse },
    ],
    fields: [
      { key: 'kind', label: 'Lista', type: 'text', default: kind, hidden: true },
      { key: 'nameEs', label: 'Nombre', type: 'text', required: true, systemFixed: true },
      { key: 'sortOrder', label: 'Orden', type: 'number', required: true, default: 1 },
      { ...active, systemFixed: true },
    ],
    hasActive: true,
  };
}

export const CATALOGS: readonly CatalogDef[] = [
  {
    key: 'zones',
    label: 'Zonas',
    path: 'zones',
    singular: 'zona',
    rows: (c) => c.zones as unknown as Row[],
    columns: [
      { key: 'nameEs', label: 'Municipio / zona' },
      { key: 'state', label: 'Estado' },
    ],
    searchable: true,
    fields: [
      { key: 'nameEs', label: 'Nombre', type: 'text', required: true },
      { key: 'state', label: 'Estado', type: 'text', required: true, default: 'Nuevo León' },
      active,
    ],
    hasActive: true,
  },
  {
    key: 'positions',
    label: 'Puestos',
    path: 'positions',
    singular: 'puesto',
    rows: (c) => c.positions as unknown as Row[],
    columns: [{ key: 'nameEs', label: 'Puesto' }],
    fields: [{ key: 'nameEs', label: 'Nombre', type: 'text', required: true }, active],
    hasActive: true,
  },
  {
    key: 'educationLevels',
    label: 'Niveles de estudio',
    path: 'education-levels',
    singular: 'nivel de estudios',
    rows: (c) => c.educationLevels as unknown as Row[],
    columns: [
      { key: 'nameEs', label: 'Nivel' },
      { key: 'sortOrder', label: 'Orden', numeric: true },
    ],
    fields: [
      { key: 'nameEs', label: 'Nombre', type: 'text', required: true },
      { key: 'sortOrder', label: 'Orden', type: 'number', required: true, default: 0 },
      active,
    ],
    hasActive: true,
  },
  {
    key: 'benefits',
    label: 'Prestaciones',
    path: 'benefits',
    singular: 'prestación',
    rows: (c) => c.benefits as unknown as Row[],
    columns: [
      { key: 'nameEs', label: 'Prestación' },
      { key: 'isDefault', label: 'Predeterminada', format: yesNo('isDefault') },
    ],
    fields: [
      { key: 'nameEs', label: 'Nombre', type: 'text', required: true },
      { key: 'isDefault', label: 'Marcada de entrada en una vacante nueva', type: 'toggle', default: false },
      active,
    ],
    hasActive: true,
  },
  {
    key: 'banks',
    label: 'Bancos',
    path: 'banks',
    singular: 'banco',
    rows: (c) => c.banks as unknown as Row[],
    columns: [
      { key: 'speiCode', label: 'Clave SPEI', payrollOnly: true },
      { key: 'name', label: 'Banco' },
      {
        key: 'supportsRegistration',
        label: 'Alta masiva',
        format: (r) => ({ banorte: 'Banorte', banregio: 'Banregio' })[r['supportsRegistration'] as string] ?? '—',
        payrollOnly: true,
      },
      { key: 'supportsMassivePayment', label: 'Pagos masivos', format: yesNo('supportsMassivePayment'), payrollOnly: true },
    ],
    fields: [
      { key: 'name', label: 'Nombre', type: 'text', required: true },
      { key: 'speiCode', label: 'Clave SPEI', type: 'text', required: true, hint: '3 dígitos de Banxico', payrollOnly: true },
      {
        key: 'supportsRegistration',
        label: 'Layout de alta masiva',
        type: 'select',
        default: null,
        options: [
          { value: null, label: 'Ninguno' },
          { value: 'banorte', label: 'Banorte' },
          { value: 'banregio', label: 'Banregio' },
        ],
        payrollOnly: true,
      },
      { key: 'supportsMassivePayment', label: 'Pagos masivos (Banco Azteca)', type: 'toggle', default: false, payrollOnly: true },
      active,
    ],
    hasActive: true,
  },
  {
    key: 'documentTypes',
    label: 'Tipos de documento',
    path: 'document-types',
    singular: 'tipo de documento',
    rows: (c) => c.documentTypes as unknown as Row[],
    // No «Clave» column: an internal code the screens never show; it stays in the form (UX inspection 2026-12-19).
    columns: [
      { key: 'nameEs', label: 'Documento' },
      { key: 'scope', label: 'Se pide a', format: (r) => DOCUMENT_TYPE_SCOPE[r['scope'] as string] ?? '—' },
      {
        key: 'hasExpiry',
        label: 'Vigencia',
        format: (r) => (r['hasExpiry'] ? (r['defaultValidityDays'] ? `${r['defaultValidityDays']} días` : 'Fecha de vencimiento') : '—'),
      },
      { key: 'sortOrder', label: 'Orden', numeric: true },
    ],
    payrollRow: (r) => isPayrollDocumentType(r['code'] as string),
    fields: [
      { key: 'code', label: 'Clave', type: 'text', required: true, createOnly: true, hint: 'Mayúsculas, sin espacios: ACTA_NAC' },
      { key: 'nameEs', label: 'Nombre', type: 'text', required: true },
      { key: 'hasExpiry', label: 'Vence', type: 'toggle', default: false },
      { key: 'defaultValidityDays', label: 'Vigencia predeterminada (días)', type: 'number', hint: 'Solo si vence; vacío = se captura la fecha' },
      { key: 'sortOrder', label: 'Orden', type: 'number', required: true, default: 0 },
      {
        key: 'scope',
        label: 'Se pide a',
        type: 'select',
        default: 'both',
        hint: 'Las plantillas de candidatos solo ofrecen los de «Candidatos» y «Ambos»',
        options: [
          { value: 'both', label: DOCUMENT_TYPE_SCOPE['both'] },
          { value: 'candidate', label: DOCUMENT_TYPE_SCOPE['candidate'] },
          { value: 'employee', label: DOCUMENT_TYPE_SCOPE['employee'] },
        ],
      },
      active,
    ],
    hasActive: true,
  },
  reasonCatalog('notSuitableReasons', 'not_suitable', 'Motivos de No apto'),
  reasonCatalog('discardedReasons', 'discarded', 'Motivos de Descartado'),
  reasonCatalog('documentRejectionReasons', 'document_rejection', 'Motivos de rechazo de documento'),
  reasonCatalog('clientDeclineReasons', 'client_decline', 'Motivos de «No me interesa» (cliente)'),
  // PLAN D153 (UX inspection R7): what «Fuente» offers at capture; «Referido» and «Otro» are the platform's own.
  {
    key: 'sources',
    label: 'Fuentes de reclutamiento',
    path: 'sources',
    singular: 'fuente',
    rows: (c) => c.sources as unknown as Row[],
    columns: [
      { key: 'nameEs', label: 'Fuente' },
      { key: 'sortOrder', label: 'Orden', numeric: true },
      { key: 'isSystem', label: 'Uso', format: sourceUse },
    ],
    fields: [
      { key: 'nameEs', label: 'Nombre', type: 'text', required: true, systemFixed: true },
      { key: 'sortOrder', label: 'Orden', type: 'number', required: true, default: 1 },
      { ...active, systemFixed: true },
    ],
    hasActive: true,
  },
  {
    key: 'holidays',
    label: 'Días festivos',
    path: 'holidays',
    singular: 'día festivo',
    rows: (c) => c.holidays as unknown as Row[],
    columns: [
      { key: 'date', label: 'Fecha', format: (r) => formatDateKey(r['date'] as string) },
      { key: 'nameEs', label: 'Festivo' },
      { key: 'isMandatory', label: 'Descanso obligatorio', format: yesNo('isMandatory') },
    ],
    fields: [
      { key: 'date', label: 'Fecha', type: 'date', required: true },
      { key: 'nameEs', label: 'Nombre', type: 'text', required: true },
      { key: 'isMandatory', label: 'Descanso obligatorio (LFT art. 74)', type: 'toggle', default: true },
    ],
    hasActive: false,
    payrollOnly: true,
  },
];

/** The document type of the bank account (the payroll deposit, D108): seed code `CUENTA_BANCO`. */
export const PAYROLL_DOCUMENT_TYPES: readonly string[] = ['CUENTA_BANCO'];

export function isPayrollDocumentType(code: string | null | undefined): boolean {
  return !!code && PAYROLL_DOCUMENT_TYPES.includes(code);
}

/** Any payroll grant (the modules starting with `payroll_`): what shows the payroll catalogs (D108). */
export function hasPayrollGrant(me: MeDto | null | undefined): boolean {
  return GRANTS.some((g) => g.module.startsWith('payroll_') && hasGrant(me, g.module));
}

/**
 * The tabs as a user sees them (D108): with a payroll grant, all of it; without one, no «Días festivos», no bank-account
 * document type and none of the banks' SPEI / bulk-file columns or fields. A hidden field stays in the form, so editing a
 * bank's name sends its SPEI code back unchanged; a new bank needs that code, so «Agregar» is not offered there.
 */
export function catalogsFor(payroll: boolean, defs: readonly CatalogDef[] = CATALOGS): readonly CatalogDef[] {
  if (payroll) return defs;
  return defs
    .filter((d) => !d.payrollOnly)
    .map((d) => {
      const payrollRow = d.payrollRow;
      return {
        ...d,
        rows: payrollRow ? (c: CatalogsDto) => d.rows(c).filter((r) => !payrollRow(r)) : d.rows,
        columns: d.columns.filter((c) => !c.payrollOnly),
        fields: d.fields.map((f) => (f.payrollOnly ? { ...f, hidden: true } : f)),
        canCreate: d.canCreate !== false && !d.fields.some((f) => f.payrollOnly && f.required),
      };
    });
}

/** The request body of a catalog panel: every field, empty text/number → null, numbers as numbers. */
export function toRequest(def: CatalogDef, value: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    def.fields.map((f) => {
      const v = value[f.key];
      if (f.type === 'number') return [f.key, v === '' || v === null || v === undefined ? null : Number(v)];
      if (f.type === 'text' || f.type === 'date') return [f.key, typeof v === 'string' && v.trim() !== '' ? v.trim() : null];
      return [f.key, v ?? null];
    }),
  );
}
