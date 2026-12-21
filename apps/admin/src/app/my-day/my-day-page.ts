import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatProgressBar } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';
import { CLIENT_RESPONSE } from '@platform/shared';
import { TimestampPipe } from '@platform/ui';
import { Session } from '@platform/ui/session';
import type { MyDayCandidateDto, MyDayInterviewDto } from '../data/api-types';
import { InterviewFlow } from '../candidates/interview-flow';
import { STAGE } from '../data/recruiting-labels';
import { MyDayRepository } from '../data/recruiting-repositories';
import { CoverMode } from '../shell/cover-mode';
import { interviewLine, interviewWhen, isPast, MY_DAY_EMPTY, myDaySummary, stageAge, startLine } from './my-day';

/**
 * «Mi día» (PLAN D142, audit §9 #12: R-3, R-23): the recruiter's start screen — today's and tomorrow's interviews (and those
 * waiting for a result), hires whose start is to confirm («¿Se presentó?», D150), uploads to review, client comments without a reply, the client's answers about Apto candidates (D145), candidates stalled for 5 days or more, and Apto
 * without the client-transfer consent (D129). Every row opens the screen and tab where the work is done. An Administrador
 * covering a recruiter sees hers (the API scopes it by X-Acting-For).
 */
@Component({
  selector: 'app-my-day-page',
  imports: [RouterLink, NgTemplateOutlet, MatButton, MatIcon, MatProgressBar, TimestampPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-header">
        <h1>
          Mi día
          <span class="subtitle">{{ covering() ? covering()!.name + ' · ' : '' }}{{ today }}</span>
        </h1>
      </header>
      @if (day.loading() && !day.value()) {
        <mat-progress-bar mode="indeterminate" />
      }
      @if (day.error(); as e) {
        <p class="form-alert" role="alert">{{ e.message }}</p>
      }
      <!-- UX inspection T3 (PLAN D155): the result in place; the next step is proposed as from the profile. -->
      <ng-template #result let-i>
        <span class="result-actions">
          <button matButton="tonal" type="button" [disabled]="saving() === i.interviewId" (click)="record(i, 'attended')">Asistió</button>
          <button matButton type="button" [disabled]="saving() === i.interviewId" (click)="record(i, 'no_show')">No se presentó</button>
        </span>
      </ng-template>
      @if (day.value(); as d) {
        <p class="summary">{{ summary() }}</p>
        <div class="sections">
          @if (d.startsToConfirm.length) {
            <!-- PLAN D150 (audit R-22): hires whose fecha de ingreso arrived; answered on the profile. -->
            <section class="list-card" aria-labelledby="h-starts">
              <h2 id="h-starts"><mat-icon fontSet="material-symbols-outlined">how_to_reg</mat-icon>¿Se presentó?
                <span class="count">{{ d.startsToConfirm.length }}</span></h2>
              @for (s of d.startsToConfirm; track s.candidateId) {
                <a class="row" [routerLink]="['/mis-candidatos', s.candidateId]">
                  <span class="grow">
                    <strong>{{ s.candidateName }}</strong>
                    <span class="muted line">{{ s.openingName }} · {{ startLine(s.startDate) }}</span>
                  </span>
                  <span class="pill tertiary">Confirmar ingreso</span>
                </a>
              }
            </section>
          }

          <section class="list-card" aria-labelledby="h-interviews">
            <h2 id="h-interviews"><mat-icon fontSet="material-symbols-outlined">event</mat-icon>Entrevistas de hoy y mañana
              <span class="count">{{ d.interviews.length }}</span></h2>
            @for (i of d.interviews; track i.interviewId) {
              <div class="row with-actions">
                <a class="row-link" [routerLink]="['/mis-candidatos', i.candidateId]" [queryParams]="{ tab: 'entrevistas' }">
                  <span class="when" [class.tomorrow]="i.tomorrow">{{ when(i.scheduledAt) }}</span>
                  <span class="grow">
                    <strong>{{ i.candidateName }}</strong>
                    <span class="muted line">{{ interviewLine(i) }}</span>
                  </span>
                </a>
                @if (past(i.scheduledAt)) {
                  <ng-container *ngTemplateOutlet="result; context: { $implicit: i }" />
                }
              </div>
            } @empty {
              <p class="list-empty">{{ empty.interviews }}</p>
            }
          </section>

          @if (d.awaitingResult.length) {
            <section class="list-card" aria-labelledby="h-awaiting">
              <h2 id="h-awaiting"><mat-icon fontSet="material-symbols-outlined">pending_actions</mat-icon>Entrevistas sin resultado
                <span class="count">{{ d.awaitingResult.length }}</span></h2>
              @for (i of d.awaitingResult; track i.interviewId) {
                <div class="row with-actions">
                  <a class="row-link" [routerLink]="['/mis-candidatos', i.candidateId]" [queryParams]="{ tab: 'entrevistas' }">
                    <span class="when">{{ when(i.scheduledAt) }}</span>
                    <span class="grow">
                      <strong>{{ i.candidateName }}</strong>
                      <span class="muted line">{{ i.openingName }} · ¿Asistió o no se presentó?</span>
                    </span>
                  </a>
                  <ng-container *ngTemplateOutlet="result; context: { $implicit: i }" />
                </div>
              }
            </section>
          }

          <section class="list-card" aria-labelledby="h-documents">
            <h2 id="h-documents"><mat-icon fontSet="material-symbols-outlined">fact_check</mat-icon>Documentos por revisar
              <span class="count">{{ d.documentsToReview.length }}</span></h2>
            @for (r of d.documentsToReview; track r.candidateId) {
              <a class="row" [routerLink]="['/mis-candidatos', r.candidateId]" [queryParams]="{ tab: 'documentos' }">
                <span class="grow">
                  <strong>{{ r.candidateName }}</strong>
                  <span class="muted line">{{ r.documents.join(', ') }}</span>
                  <span class="muted line">{{ r.openingName }} · desde {{ r.since | timestamp }}</span>
                </span>
              </a>
            } @empty {
              <p class="list-empty">{{ empty.documents }}</p>
            }
          </section>

          <section class="list-card" aria-labelledby="h-comments">
            <h2 id="h-comments"><mat-icon fontSet="material-symbols-outlined">forum</mat-icon>Comentarios del cliente sin responder
              <span class="count">{{ d.unansweredComments.length }}</span></h2>
            @for (c of d.unansweredComments; track c.openingId) {
              <a class="row" [routerLink]="['/mis-vacantes', c.openingId]" [queryParams]="{ tab: 'comentarios' }">
                <span class="grow">
                  <strong>{{ c.openingName }}</strong>
                  <span class="line quote">«{{ c.body }}»</span>
                  <span class="muted line">{{ c.at | timestamp }}</span>
                </span>
              </a>
            } @empty {
              <p class="list-empty">{{ empty.comments }}</p>
            }
          </section>

          <!-- PLAN D145: what the client answered in the portal and nobody acted on yet. -->
          <section class="list-card" aria-labelledby="h-responses">
            <h2 id="h-responses"><mat-icon fontSet="material-symbols-outlined">thumbs_up_down</mat-icon>Respuestas del cliente
              <span class="count">{{ d.clientResponses.length }}</span></h2>
            <p class="hint muted">Quedan aquí hasta que muevas al candidato o programes una entrevista.</p>
            @for (r of d.clientResponses; track r.candidateId) {
              <a class="row" [routerLink]="['/mis-candidatos', r.candidateId]">
                <span class="grow">
                  <strong>{{ r.candidateName }}</strong>
                  <span class="muted line">{{ r.openingName }}</span>
                  @if (r.detail) {
                    <span class="line quote">«{{ r.detail }}»</span>
                  }
                  <span class="muted line">{{ r.at | timestamp }}</span>
                </span>
                <span class="pill" [class]="response[r.kind].tone">{{ response[r.kind].staff }}</span>
              </a>
            } @empty {
              <p class="list-empty">{{ empty.responses }}</p>
            }
          </section>

          <section class="list-card" aria-labelledby="h-stalled">
            <h2 id="h-stalled"><mat-icon fontSet="material-symbols-outlined">hourglass_bottom</mat-icon>Candidatos detenidos
              <span class="count">{{ d.stalled.length }}</span></h2>
            <p class="hint muted">Sin cambio de etapa en {{ d.stalledDays }} días o más.</p>
            @for (c of d.stalled; track c.candidateId) {
              <a class="row" [routerLink]="['/mis-candidatos', c.candidateId]">
                <span class="grow">
                  <strong>{{ c.candidateName }}</strong>
                  <span class="muted line">{{ c.openingName }}</span>
                </span>
                <span class="pill" [class]="stage(c).tone">{{ stage(c).label }}</span>
                <span class="muted age">{{ age(c.daysInStage) }}</span>
              </a>
            } @empty {
              <p class="list-empty">{{ empty.stalled(d.stalledDays) }}</p>
            }
          </section>

          <section class="list-card" aria-labelledby="h-authorization">
            <h2 id="h-authorization"><mat-icon fontSet="material-symbols-outlined">lock_person</mat-icon>Pendientes de autorización
              <span class="count">{{ d.pendingAuthorization.length }}</span></h2>
            <p class="hint muted">El cliente ve solo sus iniciales hasta que el candidato lo autorice en Mi postulación.</p>
            @for (c of d.pendingAuthorization; track c.candidateId) {
              <a class="row" [routerLink]="['/mis-candidatos', c.candidateId]">
                <span class="grow">
                  <strong>{{ c.candidateName }}</strong>
                  <span class="muted line">{{ c.openingName }}</span>
                </span>
                <span class="pill" [class]="stage(c).tone">{{ stage(c).label }}</span>
              </a>
            } @empty {
              <p class="list-empty">{{ empty.authorization }}</p>
            }
          </section>
        </div>
      }
    </div>
  `,
  styles: `
    .summary {
      margin: -8px 0 16px;
      color: var(--mat-sys-on-surface-variant);
    }
    .sections {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(460px, 100%), 1fr));
      gap: 16px;
      align-items: start;
    }
    h2 {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0;
      padding: 12px 16px;
      font: var(--mat-sys-title-medium);
      border-bottom: 1px solid var(--mat-sys-outline-variant);
      mat-icon {
        color: var(--mat-sys-primary);
      }
    }
    .count {
      margin-left: auto;
      min-width: 24px;
      padding: 0 8px;
      border-radius: 10px;
      background: var(--mat-sys-surface-container-highest);
      font: var(--mat-sys-label-medium);
      text-align: center;
    }
    .hint {
      margin: 0;
      padding: 8px 16px 0;
      font: var(--mat-sys-body-small);
    }
    .row {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 10px 16px;
      color: inherit;
      text-decoration: none;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
      &:last-child {
        border-bottom: 0;
      }
      &:hover {
        background: color-mix(in srgb, var(--mat-sys-on-surface) 8%, transparent);
      }
      &:focus-visible {
        outline: 2px solid var(--mat-sys-primary);
        outline-offset: -2px;
      }
    }
    .row.with-actions {
      padding: 0 16px 0 0;
      flex-wrap: wrap;
      &:hover {
        background: none;
      }
    }
    .row-link {
      flex: 1 1 260px;
      min-width: 0;
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 10px 0 10px 16px;
      color: inherit;
      text-decoration: none;
      border-radius: 4px;
      &:hover {
        background: color-mix(in srgb, var(--mat-sys-on-surface) 8%, transparent);
      }
      &:focus-visible {
        outline: 2px solid var(--mat-sys-primary);
        outline-offset: -2px;
      }
    }
    .result-actions {
      display: flex;
      gap: 4px;
      flex: none;
      margin-left: auto;
      padding: 4px 0 4px 16px;
    }
    .grow {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .line {
      font: var(--mat-sys-body-small);
      overflow-wrap: anywhere;
    }
    .quote {
      font-style: italic;
    }
    .when {
      flex: none;
      min-width: 96px;
      font: var(--mat-sys-title-small);
      font-variant-numeric: tabular-nums;
      &.tomorrow {
        color: var(--mat-sys-on-surface-variant);
      }
    }
    .age {
      flex: none;
      font: var(--mat-sys-body-small);
    }
  `,
})
export class MyDayPage {
  readonly day = inject(MyDayRepository).day();
  readonly covering = inject(CoverMode).active;
  readonly empty = MY_DAY_EMPTY;
  readonly response = CLIENT_RESPONSE;
  readonly today = new Date().toLocaleDateString('es-MX', { timeZone: 'America/Monterrey', weekday: 'long', day: 'numeric', month: 'long' });

  readonly summary = computed(() => {
    const d = this.day.value();
    return d
      ? myDaySummary({
          starts: d.startsToConfirm.length,
          interviews: d.interviews.length,
          awaiting: d.awaitingResult.length,
          documents: d.documentsToReview.length,
          comments: d.unansweredComments.length,
          responses: d.clientResponses.length,
          stalled: d.stalled.length,
          authorization: d.pendingAuthorization.length,
        })
      : '';
  });

  readonly startLine = startLine;
  private readonly flow = inject(InterviewFlow);
  private readonly me = inject(Session).me;
  /** The interview whose result is being saved (its buttons wait). */
  readonly saving = signal<string | null>(null);

  async record(i: MyDayInterviewDto, outcome: 'attended' | 'no_show'): Promise<void> {
    if (this.saving()) return;
    this.saving.set(i.interviewId);
    try {
      await this.flow.recordResult(i.candidateId, i.interviewId, outcome);
    } finally {
      this.saving.set(null);
    }
  }

  /** UX inspection R26: the vacante, the place if any, and the interviewer only when it is someone else. */
  interviewLine(i: MyDayInterviewDto): string {
    return interviewLine(i, this.me()?.displayName ?? null);
  }

  when(at: Date | string): string {
    return interviewWhen(at);
  }

  past(at: Date | string): boolean {
    return isPast(at);
  }

  age(days: number | string): string {
    return stageAge(days);
  }

  stage(c: MyDayCandidateDto) {
    return STAGE[c.stage];
  }
}
