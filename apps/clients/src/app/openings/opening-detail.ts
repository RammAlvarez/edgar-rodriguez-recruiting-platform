import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatProgressBar } from '@angular/material/progress-bar';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { daysText } from '@platform/shared';
import { DateKeyPipe, MoneyPipe, TimestampPipe } from '@platform/ui/pipes';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
import { ClientPortal, OPENING_STATUS, STAGE, type ClientCandidateDto } from '../data/portal';
import { CandidateResponse } from './candidate-response';
import { CommentThread } from './comment-thread';
import { interviewLabel, missingDocumentsText, openForText } from './news';

/**
 * Vacante detail of the portal (SPEC §4.6): the candidate list — before Apto only initials, fuente, etapa and fecha de
 * captura; from Apto the full name, sueldo ofrecido, fecha de entrevista and «Documentos validados: N %» (PLAN D114); once hired the fecha de
 * ingreso instead of the interview and documents (PLAN D105); the client's answer per candidate (D145) — and the comment thread. From Apto, the name and the rest
 * only once the candidate authorized it in the aviso de privacidad (PLAN D129): until then «Pendiente de autorización del
 * candidato», and a hire's fecha de ingreso.
 */
@Component({
  selector: 'app-opening-detail',
  imports: [RouterLink, MatButton, MatIcon, MatProgressBar, DateKeyPipe, MoneyPipe, TimestampPipe, CommentThread, CandidateResponse],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <a matButton routerLink="/vacantes" class="back"><mat-icon fontSet="material-symbols-outlined">arrow_back</mat-icon>Mis vacantes</a>
      @if (detail.loading() && !detail.value()) {
        <mat-progress-bar mode="indeterminate" />
      }
      @if (invalid) {
        <p class="form-alert" role="alert">La vacante no existe.</p>
      } @else if (detail.error(); as e) {
        <p class="form-alert" role="alert">{{ e.message }}</p>
      }
      @if (detail.value(); as d) {
        <header class="page-header">
          <h1>
            {{ d.opening.displayName }}
            <span class="subtitle">Solicitada el {{ d.opening.requestedAt | dateKey }} · {{ openFor(d.opening.status, days(d.opening.daysOpen)) }}</span>
          </h1>
          <span class="pill" [class]="statusOf(d.opening.status).tone">{{ statusOf(d.opening.status).label }}</span>
        </header>
        @if (d.opening.statusReason) {
          <p class="status-reason">{{ statusOf(d.opening.status).label }}. Motivo: {{ d.opening.statusReason }}</p>
        }
        <div class="kpis">
          <div class="kpi"><div class="label">Contratados</div><div class="value">{{ d.opening.hired }} de {{ d.opening.headcountRequested }}</div></div>
          <div class="kpi"><div class="label">Candidatos</div><div class="value">{{ d.candidates.length }}</div></div>
          @if (d.opening.leadRecruiterName) {
            <div class="kpi lead-kpi">
              <div class="label">Responsable</div>
              <div class="lead">{{ d.opening.leadRecruiterName }}</div>
              @if (d.opening.leadRecruiterPhone) {
                <a [href]="'tel:' + d.opening.leadRecruiterPhone">{{ d.opening.leadRecruiterPhone }}</a>
              }
            </div>
          }
        </div>
        <!-- Audit C-4, PLAN D144: the client-safe terms of the job order; never Sexo or Edad. -->
        <section class="terms list-card" aria-labelledby="terms-title">
          <h2 id="terms-title" class="section">Datos de la vacante</h2>
          <dl>
            <dt>Puesto</dt><dd>{{ d.terms.positionName }}</dd>
            <dt>Vacantes solicitadas</dt><dd>{{ d.terms.headcountRequested }}</dd>
            <dt>Turno / horario</dt><dd>{{ d.terms.schedule || '—' }}</dd>
            <dt>Zona</dt><dd>{{ d.terms.zoneName || '—' }}</dd>
            <dt>Sueldo mensual</dt><dd>{{ (d.terms.monthlySalary | money: true) || '—' }}</dd>
            <dt>Prestaciones</dt><dd>{{ d.terms.benefits.join(', ') || '—' }}</dd>
            <dt>Escolaridad</dt><dd>{{ d.terms.educationLevel || '—' }}</dd>
          </dl>
        </section>
        <div class="layout">
          <section>
            <h2 class="section">Candidatos</h2>
            <div class="list-card">
              @for (c of d.candidates; track c.id) {
                <div class="candidate">
                  <div class="who">
                    <div class="name" [class.masked]="!c.isIdentified">
                      {{ c.name }}
                      <!-- PLAN D146: presented since the last visit (kept while the page is open). -->
                      @if (isNew(c)) {
                        <span class="pill positive">Sin revisar</span>
                      }
                    </div>
                    <div class="muted">Capturado el {{ c.capturedAt | dateKey }}</div>
                    <!-- PLAN D154 (UX inspection CL2): what the recruiter tells the client about a candidate seen by name. -->
                    @if (c.isIdentified && c.summary) {
                      <p class="summary">{{ c.summary }}</p>
                    }
                    @if (c.isIdentified && c.stage === 'hired') {
                      <div class="facts">
                        @if (c.hiredAt) {
                          <span>Fecha de ingreso: <strong>{{ c.hiredAt | dateKey }}</strong></span>
                        }
                        @if (c.offeredSalary) {
                          <span>Sueldo ofrecido: <strong>{{ c.offeredSalary | money: true }}</strong></span>
                        }
                        @if (missing(c); as text) {
                          <span class="pending">{{ text }}</span>
                        }
                      </div>
                    } @else if (c.pendingAuthorization) {
                      <div class="facts">
                        <span class="pending">Pendiente de autorización del candidato</span>
                        @if (c.hiredAt) {
                          <span>Fecha de ingreso: <strong>{{ c.hiredAt | dateKey }}</strong></span>
                        }
                      </div>
                    } @else if (c.isIdentified) {
                      <div class="facts">
                        @if (c.offeredSalary) {
                          <span>Sueldo ofrecido: <strong>{{ c.offeredSalary | money: true }}</strong></span>
                        }
                        @if (c.interviewAt) {
                          <span>{{ interviewLabel(c.interviewAt) }} <strong>{{ c.interviewAt | timestamp }}</strong></span>
                        }
                        @if (c.documentsCompleteness !== null) {
                          <span>Documentos validados: <strong>{{ percent(c) }} %</strong></span>
                        }
                      </div>
                    }
                    <!-- PLAN D145: «Me interesa · Agendar entrevista · No me interesa» about a candidate seen by name. -->
                    @if (c.isIdentified) {
                      <app-candidate-response [candidate]="c" [reasons]="d.responseReasons" [lead]="d.opening.leadRecruiterName" />
                    }
                  </div>
                  <span class="pill" [class]="stageOf(c).tone">{{ stageOf(c).label }}</span>
                </div>
              } @empty {
                <p class="list-empty">Aún no hay candidatos para esta vacante.</p>
              }
            </div>
            <p class="muted note">
              Los nombres aparecen cuando el candidato es Apto y autoriza compartir sus datos contigo; antes solo se muestran sus iniciales.
            </p>
          </section>
          <section>
            <h2 class="section">Comentarios</h2>
            <app-comment-thread [candidates]="identified(d.candidates)" [lead]="d.opening.leadRecruiterName" />
          </section>
        </div>
      }
    </div>
  `,
  styles: `
    .status-reason {
      margin: -8px 0 16px;
      color: var(--mat-sys-on-surface-variant);
    }
    .section {
      margin: 8px 0 12px;
      font: var(--mat-sys-title-medium);
    }
    .terms {
      margin-bottom: 24px;
      padding: 12px 16px;
      .section {
        margin-top: 0;
      }
      dl {
        display: grid;
        grid-template-columns: minmax(140px, max-content) 1fr;
        gap: 6px 16px;
        margin: 0;
      }
      dt {
        color: var(--mat-sys-on-surface-variant);
      }
      dd {
        margin: 0;
      }
    }
    .layout {
      display: grid;
      grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
      gap: 24px;
      @media (max-width: 840px) {
        grid-template-columns: minmax(0, 1fr);
      }
    }
    .lead {
      font: var(--mat-sys-title-small);
    }
    /* UX inspection §5: at 375 px the third tile sat alone in a half-empty row; it takes the whole row there. */
    @media (max-width: 599.98px) {
      .lead-kpi {
        grid-column: 1 / -1;
      }
    }
    .pending {
      color: var(--mat-sys-on-surface-variant);
      font-style: italic;
    }
    .candidate {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 16px;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
      &:last-child {
        border-bottom: 0;
      }
      .name {
        font-weight: 500;
        &.masked {
          letter-spacing: 0.04em;
        }
      }
      .facts {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 16px;
        margin-top: 4px;
      }
      .summary {
        margin: 6px 0 0;
        white-space: pre-line;
      }
    }
    .note {
      margin-top: 8px;
      font: var(--mat-sys-body-small);
    }
  `,
})
export class OpeningDetail {
  /** Route param, read from the snapshot: the live query starts in the field initializer, before inputs are bound. */
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id')!;
  /** A malformed link (audit E-17): «La vacante no existe.», never «Inténtalo de nuevo». */
  readonly invalid = !UUID.test(this.id);
  private readonly portal = inject(ClientPortal);
  readonly detail = this.portal.opening(() => this.id);
  /** The «Nuevo» candidates of the first load: a refetch after the visit is recorded does not take them away. */
  private readonly fresh = signal<ReadonlySet<string> | null>(null);

  constructor() {
    // PLAN D146: once the vacante is shown, it counts as seen (the cards' badges start again from now).
    effect(() => {
      const d = this.detail.value();
      if (!d || this.fresh()) return;
      this.fresh.set(new Set(d.candidates.filter((c) => c.isNew).map((c) => c.id)));
      void this.portal.markSeen(this.id).catch(() => undefined);
    });
  }

  isNew(c: ClientCandidateDto): boolean {
    return this.fresh()?.has(c.id) ?? c.isNew;
  }
  /** The staff app's wording (UX inspection §5): «Menos de 1 día», «1 día», «12 días». */
  readonly days = daysText;

  statusOf(s: keyof typeof OPENING_STATUS) {
    return OPENING_STATUS[s];
  }

  stageOf(c: ClientCandidateDto) {
    return STAGE[c.stage];
  }

  /** PLAN D150: a hire's required documents still missing, by name. */
  missing(c: ClientCandidateDto): string | null {
    return missingDocumentsText(c.missingDocuments);
  }

  readonly openFor = openForText;
  readonly interviewLabel = (at: string | Date) => interviewLabel(at);

  /** The candidates a comment may be about: those the client sees by name (PLAN D145). */
  identified(list: readonly ClientCandidateDto[]): ClientCandidateDto[] {
    return list.filter((c) => c.isIdentified);
  }

  percent(c: ClientCandidateDto): string {
    return String(Math.trunc(Number(c.documentsCompleteness)));
  }
}
