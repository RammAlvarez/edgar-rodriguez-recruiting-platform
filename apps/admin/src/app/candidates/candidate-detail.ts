import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTab, MatTabGroup } from '@angular/material/tabs';
import { MatTooltip } from '@angular/material/tooltip';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { apiMessage } from '@platform/api-client';
import { cancelPanel, confirm, DateKeyPipe, MoneyPipe, openSidePanel, TimestampPipe, UiPhone } from '@platform/ui';
import { NO_SHOW_BODY, startDue } from './start-check';
import { DocumentReview } from './document-review';
import { DocumentChecklist, type ChecklistDocument, type ChecklistItem } from '@platform/ui/document-checklist';
import type { CandidateDetailDto, InterviewDto, NoteDto, TimelineEntryDto } from '../data/api-types';
import { OUTCOME, sourceText, STAGE, STAGES, type CandidateStage } from '../data/recruiting-labels';
import { CandidatesRepository, PeopleRepository } from '../data/recruiting-repositories';
import { InterviewFlow } from './interview-flow';
import { interviewerLabel } from './interview-panel';
import { NoteEditor, type NoteDraft } from './note-editor';
import { OtherApplications } from './other-applications';
import { PersonPanel, type PersonPanelData } from './person-panel';
import { pendingAuthorization, StageMove } from './stage-move';
import { DaysPipe } from '../data/days';
import { CLIENT_RESPONSE, clientResponseDetail } from '@platform/shared';
import { urlTab } from '../shell/tab-param';
import { prompt } from '../openings/prompt-dialog';

/** The profile opened over another screen («Ver perfil» on the Pipeline) instead of on its own route. */
export interface CandidatePeek {
  readonly candidateId: string;
  readonly workspace: boolean;
}

const TABS = ['documentos', 'entrevistas', 'historial'];

export function openCandidatePeek(dialog: MatDialog, data: CandidatePeek): void {
  openSidePanel<CandidateDetail, CandidatePeek>(dialog, CandidateDetail, data, '720px');
}

/**
 * «Perfil del candidato» (SPEC §4.2, ARCHITECTURE §9 2b): header with name, vacante, etapa, reclutador; left column
 * Datos personales and Notas (rich text); right column Documentos · Entrevistas · Historial. Same screen in the recruiter
 * workspace (route data `workspace`). Opening it is logged as a profile read.
 */
@Component({
  selector: 'app-candidate-detail',
  imports: [DaysPipe, UiPhone,
    RouterLink,
    MatTooltip,
    MatButton,
    MatIcon,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    MatProgressBar,
    MatTabGroup,
    MatTab,
    DocumentChecklist,
    NoteEditor,
    OtherApplications,
    MoneyPipe,
    DateKeyPipe,
    TimestampPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.peek]': '!!peek' },
  template: `
    <div class="page">
      @if (peek) {
        <button matButton type="button" class="back" (click)="close()">
          <mat-icon fontSet="material-symbols-outlined">close</mat-icon>Cerrar perfil
        </button>
      } @else {
        <a matButton [routerLink]="base" class="back">
          <mat-icon fontSet="material-symbols-outlined">arrow_back</mat-icon>{{ workspace ? 'Mis candidatos' : 'Candidatos' }}
        </a>
      }
      @if (candidate.loading() && !candidate.value()) {
        <mat-progress-bar mode="indeterminate" />
      }
      @if (candidate.error(); as e) {
        <p class="form-alert" role="alert">{{ e.message }}</p>
      }
      @if (candidate.value(); as c) {
        <header class="page-header">
          <h1>
            {{ c.displayName }}
            <span class="subtitle">
              @if (peek) {
                {{ c.openingName }}
              } @else {
                <a [routerLink]="[openingBase, c.openingId]">{{ c.openingName }}</a>
              }
              · Reclutador: {{ c.recruiterName ?? 'Sin reclutador' }}
            </span>
          </h1>
          <!-- PLAN D134 (audit R-13, R-20): the candidate's emails, in a menu, only while the application is open. -->
          @if (c.person.email && isOpen(c)) {
            <button matButton="outlined" type="button" [matMenuTriggerFor]="emails" [disabled]="inviting()">
              <mat-icon fontSet="material-symbols-outlined">forward_to_inbox</mat-icon>Correo al candidato
              <mat-icon fontSet="material-symbols-outlined" iconPositionEnd>expand_more</mat-icon>
            </button>
            <mat-menu #emails="matMenu" xPosition="before">
              <button mat-menu-item type="button" (click)="invite(c)">
                <mat-icon fontSet="material-symbols-outlined">forward_to_inbox</mat-icon>
                <span>{{ c.invitationSentAt ? 'Reenviar invitación a Mi postulación' : 'Enviar invitación a Mi postulación' }}</span>
              </button>
              <button mat-menu-item type="button" (click)="remind(c)">
                <mat-icon fontSet="material-symbols-outlined">notification_important</mat-icon><span>Recordar documentos pendientes</span>
              </button>
            </mat-menu>
          }
          @if (stageMove.canLeave(c.stage)) {
            <button matButton="outlined" type="button" [matMenuTriggerFor]="stages" [disabled]="!canMove(c)">
              <span class="pill" [class]="stageOf(c.stage).tone">{{ stageOf(c.stage).label }}</span>
              <mat-icon fontSet="material-symbols-outlined" iconPositionEnd>expand_more</mat-icon>
            </button>
            <mat-menu #stages="matMenu" xPosition="before">
              @for (s of allStages; track s) {
                @if (s !== c.stage) {
                  <button mat-menu-item type="button" (click)="move(c, s)">Mover a {{ stageOf(s).label }}</button>
                }
              }
            </mat-menu>
          } @else {
            <!-- D109: only an Administrador undoes a hire; a Reclutador sees the stage without a menu. -->
            <span class="pill stage-only" [class]="stageOf(c.stage).tone">{{ stageOf(c.stage).label }}</span>
          }
        </header>
        @if (pendingAuthorization(c)) {
          <p class="consent-chip">
            <span class="pill negative" matTooltip="El cliente verá solo sus iniciales hasta que el candidato lo autorice en Mi postulación.">Pendiente de autorización</span>
          </p>
        }
        @if (startDue(c)) {
          <!-- PLAN D150 (audit R-22): once the fecha de ingreso arrived. -->
          <section class="card start-check" role="group" aria-label="¿Se presentó?">
            <p><strong>¿Se presentó a su ingreso?</strong> <span class="muted">Fecha de ingreso: {{ c.hiredAt | dateKey }}</span></p>
            <div class="start-actions">
              <button matButton="filled" type="button" [disabled]="recordingStart()" (click)="recordStart(c, true)">Ingreso confirmado</button>
              <button matButton="outlined" type="button" class="destructive" [disabled]="recordingStart()" (click)="recordStart(c, false)">No se presentó</button>
            </div>
          </section>
        } @else if (c.startConfirmedAt) {
          <p class="muted reason">Ingreso confirmado el {{ c.startConfirmedAt | timestamp }}</p>
        }
        @if (c.discardReason) {
          <p class="muted reason">Motivo: {{ c.discardReason }}</p>
        }
        <!-- PLAN D145 (audit R-11, C-1): the client's answers from the portal, the one in force first. -->
        @if (c.clientResponses?.length) {
          <section class="client-answers" aria-label="Respuestas del cliente">
            @for (r of c.clientResponses; track r.id; let first = $first) {
              <p [class.earlier]="!first">
                <span class="pill" [class]="response[r.kind].tone">{{ first ? '' : 'Antes: ' }}{{ response[r.kind].staff }}</span>
                @if (responseDetail(r); as text) {
                  <span>{{ text }}</span>
                }
                <span class="muted">{{ r.by }} · {{ r.at | timestamp }}</span>
              </p>
            }
          </section>
        }
        <div class="columns">
          <div class="left">
            <section class="card">
              <div class="card-header">
                <h2>Datos personales</h2>
                <button matButton type="button" (click)="editPerson(c)">
                  <mat-icon fontSet="material-symbols-outlined">edit</mat-icon>Editar
                </button>
              </div>
              <dl>
                <dt>Teléfono</dt><dd><ui-phone [phone]="c.person.mobilePhone" /></dd>
                <dt>Correo</dt><dd>{{ c.person.email ?? '—' }}</dd>
                <dt>Domicilio</dt><dd>{{ address(c) || '—' }}</dd>
                <dt>CURP</dt><dd class="mono">{{ c.person.curp ?? '—' }}</dd>
                <dt>RFC</dt><dd class="mono">{{ c.person.rfc ?? '—' }}</dd>
                <dt>NSS</dt><dd class="mono">{{ c.person.nss ?? '—' }}</dd>
                <dt>Fecha de nacimiento</dt><dd>{{ (c.person.birthDate | dateKey) || '—' }}</dd>
                <dt>Fuente</dt><dd>{{ sourceText(c) }}</dd>
                @if (c.referredBy) {
                  <dt>Referido por</dt><dd>{{ c.referredBy }}</dd>
                }
                <dt>Fecha de captura</dt><dd>{{ c.capturedAt | dateKey }}</dd>
                <dt>Días de proceso</dt><dd>{{ c.daysInProcess | days: 'text' }}</dd>
                <dt>Sueldo ofrecido</dt><dd>{{ (c.offeredSalary | money: true) || '—' }}</dd>
                @if (c.hiredAt) {
                  <dt>Fecha de ingreso</dt><dd>{{ c.hiredAt | dateKey }}</dd>
                }
              </dl>
            </section>
            <!-- PLAN D154 (UX inspection CL2): the lines the client reads next to the name, from Apto and with consent. -->
            <section class="card">
              <div class="card-header">
                <h2>Resumen para el cliente</h2>
                <button matButton type="button" (click)="editSummary(c)">
                  <mat-icon fontSet="material-symbols-outlined">edit</mat-icon>{{ c.clientSummary ? 'Editar' : 'Escribir' }}
                </button>
              </div>
              @if (c.clientSummary) {
                <p class="summary">{{ c.clientSummary }}</p>
              } @else {
                <p class="muted">Sin resumen. Escribe en pocas líneas su experiencia y disponibilidad: el cliente lo verá junto a su nombre.</p>
              }
            </section>
            @if (others.value()?.length) {
              <app-other-applications [applications]="others.value()!" [base]="base" />
            }
            <section class="card">
              <div class="card-header"><h2>Notas internas</h2><span class="muted">Solo las ve el equipo</span></div>
              <app-note-editor #editor [busy]="savingNote()" (saved)="saveNote(c, $event)" (cancelled)="editingNote.set(null)" />
              <div class="notes">
                @for (n of notes.value() ?? []; track n.id) {
                  <article class="note">
                    <div class="note-body" [innerHTML]="n.contentHtml"></div>
                    <div class="muted note-footer">
                      {{ n.author }} · {{ n.createdAt | timestamp }}
                      @if (n.editedAt) { · editada }
                      @if (n.canEdit) {
                        <button matButton type="button" (click)="editNote(n)">Editar</button>
                      }
                    </div>
                  </article>
                } @empty {
                  <p class="muted">Sin notas.</p>
                }
              </div>
            </section>
          </div>
          <div class="right">
            <mat-tab-group mat-stretch-tabs="false" animationDuration="0ms" [selectedIndex]="tab.index()" (selectedIndexChange)="tab.select($event)">
              <mat-tab label="Documentos">
                @if (checklist.value(); as list) {
                  <ui-document-checklist [checklist]="list" [canReview]="true" [uploading]="uploading()"
                                         (upload)="upload(c, $event.item, $event.file)" (view)="view($event)"
                                         (validate)="validate($event)" (reject)="reject($event)" />
                } @else if (checklist.error(); as e) {
                  <p class="form-alert">{{ e.message }}</p>
                }
              </mat-tab>
              <mat-tab label="Entrevistas">
                <div class="tab-actions">
                  <button matButton="filled" type="button" (click)="interview(c, null)">
                    <mat-icon fontSet="material-symbols-outlined">event</mat-icon>Programar entrevista
                  </button>
                </div>
                <div class="list-card">
                  @for (i of interviews.value() ?? []; track i.id) {
                    <div class="list-row clickable" tabindex="0" (click)="interview(c, i)" (keydown.enter)="interview(c, i)">
                      <mat-icon fontSet="material-symbols-outlined" class="muted">event</mat-icon>
                      <div class="grow">
                        <div class="title">{{ i.scheduledAt | timestamp }}</div>
                        <div class="muted">{{ interviewerOf(i) }}@if (i.location) { · {{ i.location }} }</div>
                        <!-- UX inspection R20: what was noted when scheduling (internal). -->
                        @if (i.notes) {
                          <div class="muted interview-notes">{{ i.notes }}</div>
                        }
                      </div>
                      @if (awaitingOutcome(i)) {
                        <!-- A past interview still «Pendiente»: the result in place (UX inspection T3, PLAN D155). -->
                        <span class="result-actions">
                          <button matButton="tonal" type="button" [disabled]="recording() === i.id" (click)="$event.stopPropagation(); record(c, i, 'attended')">Asistió</button>
                          <button matButton type="button" [disabled]="recording() === i.id" (click)="$event.stopPropagation(); record(c, i, 'no_show')">No se presentó</button>
                        </span>
                      } @else {
                        <span class="pill" [class.positive]="i.outcome === 'attended'" [class.negative]="i.outcome === 'no_show'">
                          {{ outcome[i.outcome] }}
                        </span>
                      }
                    </div>
                  } @empty {
                    <p class="list-empty">Sin entrevistas.</p>
                  }
                </div>
              </mat-tab>
              <mat-tab label="Historial">
                <div class="list-card history">
                  @for (h of history.value() ?? []; track $index) {
                    <div class="list-row">
                      <mat-icon fontSet="material-symbols-outlined" class="muted">{{ historyIcon[h.kind] }}</mat-icon>
                      <div class="grow">
                        <div class="title">{{ describe(h) }}</div>
                        <div class="muted">{{ h.author ?? 'Sistema' }} · {{ h.at | timestamp }}</div>
                      </div>
                    </div>
                  }
                </div>
              </mat-tab>
            </mat-tab-group>
          </div>
        </div>
      }
    </div>
  `,
  styles: `
    :host(.peek) {
      display: block;
      height: 100%;
      overflow: auto;
      .columns {
        grid-template-columns: 1fr;
      }
    }
    .summary {
      margin: 0;
      white-space: pre-line;
    }
    .interview-notes {
      white-space: pre-line;
      font: var(--mat-sys-body-small);
    }
    .result-actions {
      display: flex;
      gap: 4px;
      flex-wrap: wrap;
    }
    .consent-chip {
      margin: -16px 0 16px;
    }
    .reason {
      margin: -16px 0 16px;
    }
    .start-check {
      margin: -8px 0 16px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      p {
        margin: 0;
      }
    }
    .start-actions {
      display: flex;
      gap: 8px;
    }
    .client-answers {
      margin: -8px 0 16px;
      p {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 8px;
        margin: 0 0 4px;
      }
      .earlier {
        opacity: 0.75;
        font: var(--mat-sys-body-small);
      }
    }
    .columns {
      display: grid;
      /* Wide enough for an email or a CURP on one line at 1280 px (UX inspection 2026-12-19). */
      grid-template-columns: minmax(380px, 1fr) minmax(0, 1.3fr);
      gap: 24px;
      align-items: start;
    }
    @media (max-width: 959.98px) {
      .columns {
        grid-template-columns: 1fr;
      }
    }
    .left {
      display: flex;
      flex-direction: column;
      gap: 16px;
      min-width: 0;
    }
    .right {
      min-width: 0;
    }
    .card {
      padding: 16px;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 12px;
      h2 {
        margin: 0;
        font: var(--mat-sys-title-medium);
      }
    }
    .card-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 8px;
    }
    .stage-only {
      align-self: center;
    }
    dl {
      display: grid;
      grid-template-columns: max-content minmax(0, 1fr);
      gap: 6px 16px;
      margin: 0;
    }
    dt {
      color: var(--mat-sys-on-surface-variant);
    }
    dd {
      margin: 0;
      /* Breaks a long value only when it cannot fit on its own line. */
      overflow-wrap: break-word;
    }
    .notes {
      display: flex;
      flex-direction: column;
      gap: 12px;
      margin-top: 16px;
    }
    .note {
      padding-top: 12px;
      border-top: 1px solid var(--mat-sys-outline-variant);
    }
    .note-body :first-child {
      margin-top: 0;
    }
    .note-footer {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 4px;
    }
    .history {
      margin-top: 16px;
    }
  `,
})
export class CandidateDetail {
  readonly response = CLIENT_RESPONSE;
  readonly responseDetail = clientResponseDetail;
  private readonly route = inject(ActivatedRoute);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly repo = inject(CandidatesRepository);
  readonly sourceText = sourceText;
  private readonly people = inject(PeopleRepository);
  private readonly review = inject(DocumentReview);
  readonly stageMove = inject(StageMove);
  private readonly flow = inject(InterviewFlow);
  readonly pendingAuthorization = pendingAuthorization;
  /** Route param, read from the snapshot: the live queries start in field initializers, before inputs are bound. */
  readonly peek = inject<CandidatePeek | null>(MAT_DIALOG_DATA, { optional: true });
  private readonly ref = inject<MatDialogRef<CandidateDetail> | null>(MatDialogRef, { optional: true });
  private readonly candidateId = this.peek?.candidateId ?? this.route.snapshot.paramMap.get('id')!;
  readonly workspace = this.peek?.workspace ?? this.route.snapshot.data['workspace'] === true;
  readonly base = this.workspace ? '/mis-candidatos' : '/candidatos';
  readonly openingBase = this.workspace ? '/mis-vacantes' : '/vacantes';

  /** `?tab=documentos` from a bell (PLAN D141). Over another screen the URL is that screen's, so the tab stays local. */
  readonly tab = this.peek ? localTab() : urlTab(TABS);
  readonly candidate = this.repo.detail(() => this.candidateId);
  readonly notes = this.repo.notes(() => this.candidateId);
  readonly interviews = this.repo.interviews(() => this.candidateId);
  readonly history = this.repo.history(() => this.candidateId);
  readonly others = this.repo.otherApplications(() => this.candidateId);
  private readonly personId = computed(() => this.candidate.value()?.person.id ?? null);
  readonly checklist = this.people.checklist(
    () => this.personId(),
    () => this.candidate.value()?.documentTemplateId ?? null,
  );

  private readonly editor = viewChild<NoteEditor>('editor');
  readonly allStages = STAGES;
  readonly outcome = OUTCOME;
  readonly savingNote = signal(false);
  readonly editingNote = signal<string | null>(null);
  readonly uploading = signal<{ documentTypeId: string; progress: number } | null>(null);

  constructor() {
    // The checklist needs the person id, which arrives with the candidate: load it once the id is known.
    effect(() => {
      if (this.personId()) untracked(() => this.checklist.reload());
    });
  }

  /** The panel guard asks «¿Descartar los cambios?» while a note is half written. */
  get form(): { dirty: boolean } {
    return { dirty: !!this.peek && this.editor()?.empty() === false };
  }

  close(): void {
    void cancelPanel(this.ref!);
  }

  stageOf(s: CandidateStage) {
    return STAGE[s];
  }

  /** An application still in process: the invitation to «Mi postulación» only makes sense there (not once it closed). */
  isOpen(c: CandidateDetailDto): boolean {
    return !['hired', 'not_suitable', 'discarded'].includes(c.stage) && c.openingStatus !== 'filled' && c.openingStatus !== 'cancelled';
  }

  canMove(c: CandidateDetailDto): boolean {
    return c.openingStatus !== 'paused' && c.openingStatus !== 'cancelled';
  }

  address(c: CandidateDetailDto): string {
    const p = c.person;
    return [p.street && `${p.street} ${p.extNumber ?? ''}`.trim(), p.neighborhood, p.postalCode && `CP ${p.postalCode}`, p.municipality, p.state]
      .filter(Boolean)
      .join(', ');
  }

  describe(h: TimelineEntryDto): string {
    if (h.kind !== 'stage') return h.text ?? '';
    const to = h.toStage ? STAGE[h.toStage].label : '';
    const text = h.fromStage ? `${STAGE[h.fromStage].label} → ${to}` : `Capturado como ${to}`;
    return h.text ? `${text} · ${h.text}` : text;
  }

  async move(c: CandidateDetailDto, to: CandidateStage): Promise<void> {
    await this.stageMove.move({ id: c.id, displayName: c.displayName, stage: c.stage, clientTransferAuthorized: c.clientTransferAuthorized, capturedAt: c.capturedAt }, to);
  }

  /** Scheduled in the past and still «Pendiente». */
  awaitingOutcome(i: InterviewDto): boolean {
    return i.outcome === 'pending' && new Date(i.scheduledAt).getTime() < Date.now();
  }

  async editSummary(c: CandidateDetailDto): Promise<void> {
    const text = await prompt(this.dialog, {
      title: `Resumen para el cliente de ${c.displayName}`,
      body: 'El cliente lo verá junto al nombre cuando el candidato sea Apto y haya autorizado compartir sus datos.',
      label: 'Resumen',
      hint: 'Por ejemplo: 3 años como cajero en tienda de autoservicio; disponible para turno mixto.',
      confirm: 'Guardar',
      kind: 'text',
      initial: c.clientSummary ?? '',
      optional: true,
      rows: 5,
      maxLength: 500,
    });
    if (text === null) return;
    try {
      await this.repo.setClientSummary(c.id, text || null);
      this.snack.open(text ? 'Resumen guardado' : 'Resumen borrado', undefined, { duration: 4000 });
    } catch (e) {
      this.snack.open(apiMessage(e, 'No se pudo guardar el resumen.'), undefined, { duration: 6000 });
    }
  }

  editPerson(c: CandidateDetailDto): void {
    openSidePanel<PersonPanel, PersonPanelData>(this.dialog, PersonPanel, { person: c.person });
  }

  /** PLAN D142: a new result proposes the next stage (Apto / No apto, Reprogramar / Descartar). */
  interview(c: CandidateDetailDto, i: InterviewDto | null): void {
    this.flow.open({ id: c.id, displayName: c.displayName, stage: c.stage, clientTransferAuthorized: c.clientTransferAuthorized }, i);
  }

  readonly interviewerOf = interviewerLabel;

  /** The interview whose result is being saved: its buttons wait (a double click would propose the next step twice). */
  readonly recording = signal<string | null>(null);

  async record(c: CandidateDetailDto, i: InterviewDto, outcome: 'attended' | 'no_show'): Promise<void> {
    if (this.recording()) return;
    this.recording.set(i.id);
    try {
      await this.flow.recordResult(c.id, i.id, outcome);
    } finally {
      this.recording.set(null);
    }
  }

  editNote(n: NoteDto): void {
    this.editingNote.set(n.id);
    this.editor()?.load(n.contentJson ?? null, n.contentHtml);
  }

  async saveNote(c: CandidateDetailDto, draft: NoteDraft): Promise<void> {
    this.savingNote.set(true);
    try {
      await this.repo.saveNote(c.id, this.editingNote(), draft.html, draft.json);
      this.editor()?.reset();
      this.editingNote.set(null);
    } catch (e) {
      this.snack.open(apiMessage(e, 'No se pudo guardar la nota.'), undefined, { duration: 6000 });
    } finally {
      this.savingNote.set(false);
    }
  }

  async upload(c: CandidateDetailDto, item: ChecklistItem, file: File): Promise<void> {
    this.uploading.set({ documentTypeId: item.documentTypeId, progress: 0 });
    try {
      await this.people.upload(c.person.id, item, file, (progress) => this.uploading.set({ documentTypeId: item.documentTypeId, progress }));
      this.snack.open(`${item.nameEs} entregado`, undefined, { duration: 4000 });
    } catch (e) {
      this.snack.open(apiMessage(e, 'No se pudo subir el archivo.'), undefined, { duration: 6000 });
    } finally {
      this.uploading.set(null);
    }
  }

  async view(d: ChecklistDocument): Promise<void> {
    // Open the tab first (popup blockers allow it only inside the click), then point it at the presigned URL.
    const tab = window.open('', '_blank');
    try {
      const { url } = await this.people.url(d.id, false);
      if (tab) tab.location.href = url;
      else window.open(url, '_blank', 'noopener');
    } catch (e) {
      tab?.close();
      this.snack.open(apiMessage(e, 'No se pudo abrir el documento.'), undefined, { duration: 6000 });
    }
  }

  /** Asks the date of a type that expires (PLAN D115); a stale page gets a toast and a fresh checklist (D116). */
  validate(item: ChecklistItem): Promise<void> {
    return this.review.validate(item, () => this.checklist.reload());
  }

  reject(item: ChecklistItem): Promise<void> {
    return this.review.reject(item, () => this.checklist.reload(), true);
  }

  readonly historyIcon: Record<TimelineEntryDto['kind'], string> = {
    stage: 'sync_alt',
    note: 'sticky_note_2',
    interview: 'event',
    email: 'mail',
    document: 'description',
  };

  readonly inviting = signal(false);
  readonly recordingStart = signal(false);
  readonly startDue = (c: CandidateDetailDto) => startDue(c);

  /** «¿Se presentó?» (PLAN D150): a no-show asks first; it reopens the plaza. */
  async recordStart(c: CandidateDetailDto, showedUp: boolean): Promise<void> {
    if (!showedUp && !(await confirm(this.dialog, { title: `¿${c.displayName} no se presentó?`, body: NO_SHOW_BODY, confirm: 'No se presentó', destructive: true })))
      return;
    this.recordingStart.set(true);
    try {
      await this.repo.recordStart(c.id, showedUp);
      this.snack.open(showedUp ? 'Ingreso confirmado.' : 'Registrado: no se presentó. La plaza vuelve a estar en proceso.', undefined, { duration: 5000 });
    } catch (e) {
      this.snack.open(apiMessage(e, 'No se pudo registrar el ingreso.'), undefined, { duration: 6000 });
    } finally {
      this.recordingStart.set(false);
    }
  }

  /** PLAN D134: emails the missing, rejected or expired required documents; once a day (the API says so otherwise). */
  async remind(c: CandidateDetailDto): Promise<void> {
    this.inviting.set(true);
    try {
      const r = await this.repo.remindDocuments(c.id);
      this.snack.open(`Le enviamos un correo a ${r.email} con ${r.documents.length === 1 ? '1 documento pendiente' : `${r.documents.length} documentos pendientes`}.`,
        undefined, { duration: 6000 });
    } catch (e) {
      this.snack.open(apiMessage(e, 'No se pudo enviar el recordatorio.'), undefined, { duration: 6000 });
    } finally {
      this.inviting.set(false);
    }
  }

  /** The capture invitation again (the first one goes out with «Nuevo candidato», PLAN D77). */
  async invite(c: CandidateDetailDto): Promise<void> {
    this.inviting.set(true);
    try {
      const r = await this.repo.invite(c.id);
      this.snack.open(r.sent ? `Le enviamos un correo a ${r.email} con su invitación.` : 'No se pudo enviar el correo; inténtalo más tarde.', undefined,
        { duration: r.sent ? 4000 : 6000 });
    } catch (e) {
      this.snack.open(apiMessage(e, 'Ocurrió un error inesperado.'), undefined, { duration: 6000 });
    } finally {
      this.inviting.set(false);
    }
  }
}

/** The tabs of the profile when it is not a page of its own. */
function localTab() {
  const index = signal(0);
  return { index: index.asReadonly(), select: (i: number) => index.set(i) };
}
