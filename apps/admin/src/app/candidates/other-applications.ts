import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatDateKey, formatTimestamp } from '@platform/shared';
import type { OtherApplicationDto } from '../data/api-types';
import { STAGE } from '../data/recruiting-labels';

/**
 * The vacante as the row may name it (PLAN D148, review round 1): out of the caller's scope the API sends no name, as D124 does
 * for the interview clash, and the row says «Otra vacante».
 */
export function otherOpeningName(o: Pick<OtherApplicationDto, 'openingName'>, inSentence = false): string {
  return o.openingName ?? (inSentence ? 'otra vacante' : 'Otra vacante');
}

/** «Reclutador: Laura Treviño · Entrevista 06/01/2027 10:00 · Capturado 04/01/2027» (PLAN D148). */
export function otherApplicationLine(o: OtherApplicationDto): string {
  const parts = [o.recruiterName ? `Reclutador: ${o.recruiterName}` : 'Sin reclutador'];
  if (o.nextInterviewAt) parts.push(`Entrevista ${formatTimestamp(o.nextInterviewAt)}`);
  if (o.stage === 'hired' && o.hiredAt) parts.push(`Ingresa ${formatDateKey(o.hiredAt)}`);
  else parts.push(`Capturado ${formatDateKey(o.capturedAt)}`);
  if (!o.isOpen && o.stage !== 'hired' && o.stage !== 'not_suitable' && o.stage !== 'discarded')
    parts.push(o.openingStatus === 'cancelled' ? 'Vacante cancelada' : 'Vacante cubierta');
  return parts.join(' · ');
}

/**
 * The warning of «Nuevo candidato» when the person picked from the registry is in process elsewhere or was hired (PLAN D148,
 * audit R-2): «Ya está en proceso en HEB – Cajero con Mónica Soto.» Null when there is nothing to say.
 */
export function inProcessWarning(applications: readonly OtherApplicationDto[]): string | null {
  const lines: string[] = [];
  const open = applications.filter((a) => a.isOpen);
  if (open.length)
    lines.push(`Ya está en proceso en ${open.map((a) => (a.recruiterName ? `${otherOpeningName(a, true)} con ${a.recruiterName}` : otherOpeningName(a, true))).join(' y en ')}.`);
  const hired = applications.filter((a) => a.stage === 'hired');
  if (hired.length)
    lines.push(`Contratado en ${hired.map((a) => (a.hiredAt ? `${otherOpeningName(a, true)} (ingreso ${formatDateKey(a.hiredAt)})` : otherOpeningName(a, true))).join(' y en ')}.`);
  return lines.length ? lines.join(' ') : null;
}

/** The open ones a hire may close (PLAN D148): «Cerrar sus otras postulaciones». */
export function closable(applications: readonly OtherApplicationDto[]): OtherApplicationDto[] {
  return applications.filter((a) => a.isOpen);
}

/**
 * «Otras postulaciones» on the candidate profile (PLAN D148, audit R-2, R-26): vacante, etapa, reclutador, next interview. A link
 * only when the application is in the caller's scope; the other applications' notes stay with them (owner 2026-12-20).
 */
@Component({
  selector: 'app-other-applications',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card" aria-labelledby="other-applications">
      <div class="card-header"><h2 id="other-applications">Otras postulaciones</h2></div>
      <ul>
        @for (o of applications(); track $index) {
          <li>
            <div class="title">
              @if (o.candidateId) {
                <a [routerLink]="[base(), o.candidateId]">{{ name(o) }}</a>
              } @else {
                <span>{{ name(o) }}</span>
              }
              <span class="pill" [class]="stage[o.stage].tone">{{ stage[o.stage].label }}</span>
            </div>
            <div class="muted">{{ line(o) }}</div>
          </li>
        }
      </ul>
    </section>
  `,
  styles: `
    .card {
      padding: 16px;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 12px;
      h2 {
        margin: 0 0 8px;
        font: var(--mat-sys-title-medium);
      }
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .title {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
    }
    .muted {
      font: var(--mat-sys-body-small);
    }
  `,
})
export class OtherApplications {
  readonly applications = input.required<readonly OtherApplicationDto[]>();
  /** `/mis-candidatos` or `/candidatos`. */
  readonly base = input.required<string>();
  readonly stage = STAGE;
  readonly line = otherApplicationLine;
  readonly name = (o: OtherApplicationDto) => otherOpeningName(o);
}
