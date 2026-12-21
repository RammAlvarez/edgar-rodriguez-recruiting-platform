import type { components } from './generated/api';

type ClientResponseKind = NonNullable<components['schemas']['ClientResponseKind']>;

/**
 * The client's answer about a presented candidate (PLAN D145): how the portal names its buttons and how staff read the answer.
 */
export const CLIENT_RESPONSE: Record<
  ClientResponseKind,
  { action: string; staff: string; tone: '' | 'positive' | 'negative'; icon: string }
> = {
  interested: {
    action: 'Me interesa',
    staff: 'Le interesa al cliente',
    tone: 'positive',
    icon: 'thumb_up',
  },
  interview_requested: {
    action: 'Agendar entrevista',
    staff: 'El cliente pide entrevista',
    tone: 'positive',
    icon: 'event',
  },
  not_interested: {
    action: 'No me interesa',
    staff: 'No le interesa al cliente',
    tone: 'negative',
    icon: 'thumb_down',
  },
};

/** «Otro: no habla inglés», the motivo as the API counts it. */
export function clientResponseReason(r: {
  reason?: string | null;
  otherReason?: string | null;
}): string | null {
  if (!r.reason) return null;
  return r.reason === 'Otro' && r.otherReason ? `Otro: ${r.otherReason}` : r.reason;
}

/** One line with what the client said beyond the answer: the motivo, the preferred dates, the notes. */
export function clientResponseDetail(r: {
  kind: ClientResponseKind;
  reason?: string | null;
  otherReason?: string | null;
  preferredDates?: string | null;
  notes?: string | null;
}): string {
  const parts = [
    r.kind === 'not_interested' ? clientResponseReason(r) : null,
    r.kind === 'interview_requested' && r.preferredDates ? `Prefiere: ${r.preferredDates}` : null,
    r.notes || null,
  ].filter((p): p is string => !!p);
  return parts.join(' · ');
}
