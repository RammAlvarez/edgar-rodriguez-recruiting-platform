import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatDialog } from '@angular/material/dialog';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTab, MatTabGroup } from '@angular/material/tabs';
import { MatTooltip } from '@angular/material/tooltip';
import { MatSortModule } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { apiMessage } from '@platform/api-client';
import { confirm, DateKeyPipe, MoneyPipe, openSidePanel, Pager, type SortValue, TimestampPipe, UiPager } from '@platform/ui';
import type { CandidateDetailDto, CandidateListItemDto, OpeningDetailDto, OpeningEventDto } from '../data/api-types';
import { CandidatePanel, type CandidatePanelData } from '../candidates/candidate-panel';
import { OPENING_STATUS, PRIORITY, SOURCE, STAGE, type OpeningEventKind, type OpeningStatus } from '../data/recruiting-labels';
import { CandidatesRepository, OpeningsRepository } from '../data/recruiting-repositories';
import { CatalogsRepository } from '../data/repositories';
import { AssignRecruiterPanel, type AssignRecruiterData } from './assign-recruiter-panel';
import { Kanban } from './kanban';
import { OpeningPanel, type OpeningPanelData } from './opening-panel';
import { prompt } from './prompt-dialog';
import { REASON_HINT, statusChangeBody } from './status-change';
import { DaysPipe } from '../data/days';
import { urlTab } from '../shell/tab-param';
import { replyToast } from './reply-toast';
import { visibilityChip } from './visibility';
import { closeRemainingBody, closeRemainingToast } from '../candidates/start-check';
import { providePlatformSelect } from '@platform/ui/select-config';

/**
 * «Detalle de vacante» (SPEC §4.1, ARCHITECTURE §9 2a): "Cliente – Puesto", status, counters, líder; tabs Pipeline (Kanban),
 * Candidatos, Documentos requeridos, Comentarios del cliente, Actividad, Datos de la vacante (PLAN D143). In «Mis vacantes» (route data `workspace`) the
 * Administrador actions are hidden: a Reclutador only comments (SPEC §4.8).
 */
@Component({
  // «Todos» / «Sin …» options with a null value (kept out of the initial bundle, PLAN D62).
  providers: [providePlatformSelect()],
  selector: 'app-opening-detail',
  imports: [DaysPipe, MatSortModule, UiPager, 
    FormsModule,
    RouterLink,
    MatButton,
    MatIcon,
    MatProgressBar,
    MatTabGroup,
    MatTab,
    MatTableModule,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    MatFormField,
    MatLabel,
    MatInput,
    MatSelect,
    MatOption,
    MatButtonToggleGroup,
    MatButtonToggle,
    Kanban,
    MatTooltip,
    MoneyPipe,
    DateKeyPipe,
    TimestampPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <a matButton [routerLink]="base" class="back">
        <mat-icon fontSet="material-symbols-outlined">arrow_back</mat-icon>{{ workspace ? 'Mis vacantes' : 'Vacantes' }}
      </a>
      @if (opening.loading() && !opening.value()) {
        <mat-progress-bar mode="indeterminate" />
      }
      @if (opening.error(); as e) {
        <p class="form-alert" role="alert">{{ e.message }}</p>
      }
      @if (opening.value(); as o) {
        <header class="page-header">
          <h1>
            {{ o.displayName }}
            <span class="subtitle">
              <span class="pill" [class]="status(o.status).tone">{{ status(o.status).label }}</span>
              <!-- PLAN D144 (audit R-9, A-11): what the client sees. -->
              @let v = visibility(o);
              <span class="pill" [class]="v.tone" [matTooltip]="v.tooltip">{{ v.label }}</span>
              Prioridad {{ priority[o.priority] }} · {{ o.zoneName ?? 'Sin zona' }} · Líder: {{ o.leadRecruiterName ?? 'Sin líder' }}
              @if (support(o); as s) { · Apoyo: {{ s }} }
            </span>
          </h1>
          @if (!workspace) {
            <button matButton="outlined" type="button" (click)="assign(o)">
              <mat-icon fontSet="material-symbols-outlined">person_add</mat-icon>Asignar reclutador
            </button>
            <button matButton="outlined" type="button" (click)="edit(o)">
              <mat-icon fontSet="material-symbols-outlined">edit</mat-icon>Editar
            </button>
            <button matButton type="button" [matMenuTriggerFor]="more" aria-label="Más acciones">
              <mat-icon fontSet="material-symbols-outlined">more_vert</mat-icon>Más
            </button>
            <mat-menu #more="matMenu" xPosition="before">
              <button mat-menu-item type="button" (click)="duplicate(o)">
                <mat-icon fontSet="material-symbols-outlined">content_copy</mat-icon><span>Duplicar vacante</span>
              </button>
              @if (o.status === 'open' || o.status === 'in_progress') {
                <button mat-menu-item type="button" (click)="setStatus(o, 'paused')">
                  <mat-icon fontSet="material-symbols-outlined">pause_circle</mat-icon><span>Pausar</span>
                </button>
              }
              @if (o.status === 'open' || o.status === 'in_progress' || o.status === 'paused') {
                <button mat-menu-item type="button" (click)="setStatus(o, 'cancelled')">
                  <mat-icon fontSet="material-symbols-outlined">cancel</mat-icon><span>Cancelar vacante</span>
                </button>
              }
              @if (o.status === 'filled' && remaining().length) {
                <!-- PLAN D150: the leftover applications of a Cubierta vacante. -->
                <button mat-menu-item type="button" (click)="closeRemaining(o)">
                  <mat-icon fontSet="material-symbols-outlined">group_remove</mat-icon><span>Cerrar a los demás ({{ remaining().length }})</span>
                </button>
              }
              @if (o.status === 'paused' || o.status === 'cancelled') {
                <button mat-menu-item type="button" (click)="setStatus(o, 'open')">
                  <mat-icon fontSet="material-symbols-outlined">play_circle</mat-icon><span>Reabrir</span>
                </button>
              }
            </mat-menu>
          }
        </header>
        <div class="kpis stats">
          <div class="kpi"><div class="label">Solicitadas</div><div class="value">{{ o.headcountRequested }}</div></div>
          <div class="kpi"><div class="label">Contratados</div><div class="value">{{ o.hired }}</div></div>
          <div class="kpi"><div class="label">Candidatos</div><div class="value">{{ total(o) }}</div></div>
          <div class="kpi"><div class="label">Días abierta</div><div class="value">{{ o.daysOpen | days }}</div></div>
          <div class="kpi wide"><div class="label">Sueldo mensual</div><div class="value">{{ (o.monthlySalary | money: true) || '—' }}</div></div>
        </div>
        <mat-tab-group mat-stretch-tabs="false" animationDuration="0ms" [selectedIndex]="tab.index()" (selectedIndexChange)="tab.select($event)">
          <mat-tab label="Pipeline">
            <div class="tab-actions">
              @if (o.status === 'open' || o.status === 'in_progress') {
                <button matButton="filled" type="button" (click)="newCandidate(o)">
                  <mat-icon fontSet="material-symbols-outlined">person_add</mat-icon>Nuevo candidato
                </button>
              }
            </div>
            <app-kanban [candidates]="candidates.value() ?? []" [canMove]="o.status !== 'paused' && o.status !== 'cancelled'"
                        [candidateBase]="candidateBase" />
          </mat-tab>
          <mat-tab label="Candidatos">
            <div class="table-card tab-table">
              <table mat-table matSort [matSortActive]="pager.sort().active" [matSortDirection]="pager.sort().direction" (matSortChange)="pager.sortChange($event)" [dataSource]="pager.slice(candidates.value() ?? [], sortBy)">
                <ng-container matColumnDef="name">
                  <th mat-header-cell mat-sort-header="name" *matHeaderCellDef>Nombre</th>
                  <td mat-cell *matCellDef="let c"><strong>{{ c.fullName }}</strong></td>
                </ng-container>
                <ng-container matColumnDef="stage">
                  <th mat-header-cell mat-sort-header="stage" *matHeaderCellDef>Etapa</th>
                  <td mat-cell *matCellDef="let c"><span class="pill" [class]="stageOf(c).tone">{{ stageOf(c).label }}</span></td>
                </ng-container>
                <ng-container matColumnDef="source">
                  <th mat-header-cell mat-sort-header="source" *matHeaderCellDef>Fuente</th>
                  <td mat-cell *matCellDef="let c">{{ sourceOf(c) }}</td>
                </ng-container>
                <ng-container matColumnDef="recruiter">
                  <th mat-header-cell mat-sort-header="recruiter" *matHeaderCellDef>Reclutador</th>
                  <td mat-cell *matCellDef="let c">{{ c.recruiterName ?? 'Sin reclutador' }}</td>
                </ng-container>
                <ng-container matColumnDef="days">
                  <th mat-header-cell mat-sort-header="days" *matHeaderCellDef class="num">Días de proceso</th>
                  <td mat-cell *matCellDef="let c" class="num">{{ c.daysInProcess | days }}</td>
                </ng-container>
                <tr mat-header-row *matHeaderRowDef="candidateColumns"></tr>
                <tr mat-row *matRowDef="let c; columns: candidateColumns" class="clickable" tabindex="0"
                    (click)="openCandidate(c.id)" (keydown.enter)="openCandidate(c.id)"></tr>
                <tr class="mat-mdc-row empty-row" *matNoDataRow>
                  <td [attr.colspan]="candidateColumns.length">Sin candidatos todavía.</td>
                </tr>
              </table>
              <ui-pager [pager]="pager" [total]="(candidates.value() ?? []).length" />
            </div>
          </mat-tab>
          <mat-tab label="Documentos requeridos">
            <div class="list-card tab-table">
              <p class="list-empty">Plantilla: <strong>{{ template(o)?.nameEs ?? '—' }}</strong></p>
              @for (i of templateItems(o); track i.code) {
                <div class="list-row">
                  <mat-icon fontSet="material-symbols-outlined" class="muted" aria-hidden="true">description</mat-icon>
                  <div class="grow"><div class="title">{{ i.name }}</div></div>
                  <span class="pill" [class.positive]="i.required">{{ i.required ? 'Obligatorio' : 'Opcional' }}</span>
                </div>
              }
            </div>
          </mat-tab>
          <mat-tab label="Comentarios del cliente">
            <div class="list-card tab-table">
              @for (c of comments.value() ?? []; track c.id) {
                <div class="list-row">
                  <div class="grow">
                    <div class="title">{{ c.author }} <span class="muted">{{ c.createdAt | timestamp }}</span></div>
                    @if (c.candidateName) {
                      <div class="muted about">Sobre: <a [routerLink]="[candidateBase, c.candidateId]">{{ c.candidateName }}</a></div>
                    }
                    <div>{{ c.body }}</div>
                  </div>
                  @if (!c.visibleToClient) {
                    <span class="pill">Nota interna</span>
                  }
                </div>
              } @empty {
                <p class="list-empty">Sin comentarios. El cliente verá este hilo en su portal.</p>
              }
            </div>
            <form class="comment-form" (ngSubmit)="postComment(o)">
              <!-- Both choices named (UX inspection 2026-12-19): a reply the client reads in the portal, or a note only staff see. -->
              <mat-button-toggle-group name="visible" [(ngModel)]="commentVisible" aria-label="Quién lo ve" hideSingleSelectionIndicator>
                <mat-button-toggle [value]="true">Respuesta visible para el cliente</mat-button-toggle>
                <mat-button-toggle [value]="false">Nota interna (solo el equipo)</mat-button-toggle>
              </mat-button-toggle-group>
              <div class="comment-row">
                <!-- PLAN D145: a message may be about one candidate. -->
                <mat-form-field class="about-field" subscriptSizing="dynamic">
                  <mat-label>Sobre (opcional)</mat-label>
                  <mat-select name="about" [(ngModel)]="commentAbout">
                    <mat-option [value]="null">Toda la vacante</mat-option>
                    @for (c of candidates.value() ?? []; track c.id) {
                      <mat-option [value]="c.id">{{ c.fullName }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
                <mat-form-field class="grow" subscriptSizing="dynamic">
                  <mat-label>{{ commentVisible ? 'Respuesta para el cliente' : 'Nota interna' }}</mat-label>
                  <textarea matInput name="comment" [(ngModel)]="commentText" rows="2" maxlength="2000"></textarea>
                </mat-form-field>
                <button matButton="filled" type="submit" [disabled]="!commentText.trim() || posting()">
                  {{ commentVisible ? 'Enviar al cliente' : 'Guardar nota' }}
                </button>
              </div>
            </form>
          </mat-tab>
          <mat-tab label="Actividad">
            <div class="list-card tab-table">
              @for (e of events.value() ?? []; track e.id) {
                <div class="list-row">
                  <mat-icon fontSet="material-symbols-outlined" class="muted">{{ icon(e) }}</mat-icon>
                  <div class="grow">
                    <div class="title">{{ describe(e) }}</div>
                    <div class="muted">{{ e.author ?? 'Sistema' }} · {{ e.occurredAt | timestamp }}</div>
                  </div>
                </div>
              } @empty {
                <p class="list-empty">Sin actividad.</p>
              }
            </div>
          </mat-tab>
          <!-- PLAN D143 (UX inspection item 14): the details live in a tab, so the board is the first thing seen. -->
          <mat-tab label="Datos de la vacante">
            <section class="details">
              <dl>
                <dt>Fecha de solicitud</dt><dd>{{ o.requestedAt | dateKey }}</dd>
                <dt>Fecha cubierta</dt><dd>{{ (o.filledAt | dateKey) || '—' }}</dd>
                <dt>Horario</dt><dd>{{ o.schedule ?? '—' }}</dd>
                <dt>Prestaciones</dt><dd>{{ o.benefits.join(', ') || '—' }}</dd>
                <dt>Banco de pago</dt>
                <dd>
                  {{ banksOf(o) || '—' }}
                  <div class="muted hint">Banco en el que el cliente paga la nómina; hay candidatos que no aceptan si tienen adeudo en ese banco.</div>
                </dd>
                <dt>Nivel de estudios</dt><dd>{{ educationOf(o) ?? '—' }}</dd>
                <dt>Experiencia</dt><dd>{{ experience(o) }}</dd>
                @if (!workspace) {
                  <dt>Sexo / Edad (interno)</dt><dd>{{ gender(o) }} · {{ o.ageRange ?? '—' }}</dd>
                }
                <dt>Observaciones</dt><dd>{{ o.notes ?? '—' }}</dd>
              </dl>
            </section>
          </mat-tab>
        </mat-tab-group>
      }
    </div>
  `,
  styles: `
    .subtitle .pill {
      margin-right: 8px;
    }
    .tab-table {
      margin-top: 16px;
    }
    .comment-form {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 12px;
      margin-top: 12px;
    }
    .about-field {
      width: 220px;
    }
    .about {
      font: var(--mat-sys-body-small);
    }
    .comment-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      align-self: stretch;
      .grow {
        flex: 1;
        min-width: 240px;
      }
    }
    /* One row at 1280 px, the amount never split over two lines (UX inspection 2026-12-19). */
    .stats {
      display: flex;
      flex-wrap: wrap;
      .kpi {
        flex: 1 1 120px;
      }
      .kpi.wide {
        flex: 2 1 200px;
      }
      .value {
        white-space: nowrap;
      }
    }
    .hint {
      font: var(--mat-sys-body-small);
    }
    .details {
      margin-top: 16px;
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
  `,
})
export class OpeningDetail {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly repo = inject(OpeningsRepository);
  /** Route param, read from the snapshot: the live queries start in field initializers, before inputs are bound. */
  private readonly openingId = this.route.snapshot.paramMap.get('id')!;
  readonly workspace = this.route.snapshot.data['workspace'] === true;
  readonly base = this.workspace ? '/mis-vacantes' : '/vacantes';
  readonly candidateBase = this.workspace ? '/mis-candidatos' : '/candidatos';

  /** `?tab=comentarios` from a bell (PLAN D141). */
  readonly tab = urlTab(['pipeline', 'candidatos', 'documentos', 'comentarios', 'actividad', 'datos']);
  readonly opening = this.repo.detail(() => this.openingId);
  readonly sortBy: Record<string, (c: CandidateListItemDto) => SortValue> = {
    name: (c) => c.fullName,
    stage: (c) => this.stageOf(c).label,
    source: (c) => this.sourceOf(c),
    recruiter: (c) => c.recruiterName,
    days: (c) => c.daysInProcess,
  };
  readonly pager = new Pager();
  private readonly candidatesRepo = inject(CandidatesRepository);
  readonly candidates = this.candidatesRepo.list(() => this.openingId);
  /** Applications still in process (Nuevo … Apto), for «Cerrar a los demás» (PLAN D150). */
  readonly remaining = computed(() =>
    (this.candidates.value() ?? []).filter((c) => ['new', 'contacted', 'interview', 'suitable'].includes(c.stage)));
  readonly events = this.repo.events(() => this.openingId);
  readonly comments = this.repo.comments(() => this.openingId);
  private readonly catalogs = inject(CatalogsRepository).catalogs();

  readonly priority = PRIORITY;
  readonly candidateColumns = ['name', 'stage', 'source', 'recruiter', 'days'];
  readonly posting = signal(false);
  commentText = '';
  commentVisible = true;
  commentAbout: string | null = null;

  readonly genders = { unspecified: 'Indistinto', male: 'Masculino', female: 'Femenino' } as const;

  stageOf(c: CandidateListItemDto) {
    return STAGE[c.stage];
  }

  sourceOf(c: CandidateListItemDto): string {
    return c.source ? SOURCE[c.source] : '—';
  }

  status(s: OpeningStatus) {
    return OPENING_STATUS[s];
  }

  total(o: OpeningDetailDto): number {
    return o.stageCounts.reduce((sum, s) => sum + Number(s.count), 0);
  }

  visibility(o: OpeningDetailDto) {
    return visibilityChip(o.visibleToClient, o.clientPortalUsers);
  }

  support(o: OpeningDetailDto): string {
    return o.recruiters.filter((r) => !r.isLead).map((r) => r.displayName).join(', ');
  }

  gender(o: OpeningDetailDto): string {
    return this.genders[o.genderRequirement];
  }

  readonly template = (o: OpeningDetailDto) => {
    const all = this.catalogs.value()?.documentTemplates ?? [];
    return o.documentTemplateId ? all.find((t) => t.id === o.documentTemplateId) : all.find((t) => t.scope === 'candidate' && t.isDefault);
  };

  templateItems(o: OpeningDetailDto) {
    const types = new Map((this.catalogs.value()?.documentTypes ?? []).map((t) => [t.id, t]));
    // Mandatory first, each group in the template's order (UX inspection 2026-12-19).
    return (this.template(o)?.items ?? [])
      .map((i) => ({
        code: types.get(i.documentTypeId)?.code ?? i.documentTypeId,
        name: types.get(i.documentTypeId)?.nameEs ?? '—',
        required: i.isRequired,
      }))
      .sort((a, b) => Number(b.required) - Number(a.required));
  }

  /** «2 años · Atención a clientes», «Atención a clientes», or «Sin requisito» when neither was captured. */
  experience(o: OpeningDetailDto): string {
    const years = Number(o.yearsExperience ?? 0);
    const parts = [years > 0 ? (years === 1 ? '1 año' : `${years} años`) : null, o.requiredExperience?.trim() || null].filter(Boolean);
    return parts.length ? parts.join(' · ') : 'Sin requisito';
  }

  banksOf(o: OpeningDetailDto): string {
    const banks = new Map((this.catalogs.value()?.banks ?? []).map((b) => [b.id, b.name]));
    return o.paymentBankIds.map((id) => banks.get(id) ?? '').filter(Boolean).join(', ');
  }

  educationOf(o: OpeningDetailDto): string | null {
    return (this.catalogs.value()?.educationLevels ?? []).find((e) => e.id === o.educationLevelId)?.nameEs ?? null;
  }

  icon(e: OpeningEventDto): string {
    const icons: Record<OpeningEventKind, string> = {
      created: 'add_circle',
      edited: 'edit',
      status_changed: 'sync_alt',
      recruiter_assigned: 'person_add',
      recruiter_removed: 'person_remove',
      lead_changed: 'star',
      candidate_hired: 'how_to_reg',
      hire_undone: 'undo',
      start_confirmed: 'badge',
      start_no_show: 'person_off',
    };
    return icons[e.kind];
  }

  describe(e: OpeningEventDto): string {
    switch (e.kind) {
      case 'created':
        return 'Vacante creada';
      case 'edited':
        return 'Datos de la vacante actualizados';
      case 'status_changed':
        return `Estatus: ${e.fromStatus ? OPENING_STATUS[e.fromStatus].label : '—'} → ${e.toStatus ? OPENING_STATUS[e.toStatus].label : '—'}`
          + (e.reason ? ` · ${e.reason}` : '');
      case 'recruiter_assigned':
        return `Asignada a ${e.recruiterName ?? '—'} como apoyo`;
      case 'recruiter_removed':
        return `${e.recruiterName ?? '—'} ya no está asignada`;
      case 'lead_changed':
        return `Asignada a ${e.recruiterName ?? '—'} como líder`;
      case 'candidate_hired':
        return `${e.candidateName ?? 'Candidato'} contratado`;
      case 'hire_undone':
        return `Contratación deshecha: ${e.candidateName ?? 'candidato'}` + (e.reason ? ` · ${e.reason}` : '');
      case 'start_confirmed':
        return `Ingreso confirmado: ${e.candidateName ?? 'candidato'}`;
      case 'start_no_show':
        return `${e.candidateName ?? 'Candidato'} no se presentó a su ingreso; la plaza vuelve a estar en proceso`;
      default:
        return '';
    }
  }

  openCandidate(id: string): void {
    void this.router.navigate([this.candidateBase, id]);
  }

  edit(o: OpeningDetailDto): void {
    openSidePanel<OpeningPanel, OpeningPanelData>(this.dialog, OpeningPanel, { opening: o });
  }

  assign(o: OpeningDetailDto): void {
    openSidePanel<AssignRecruiterPanel, AssignRecruiterData>(this.dialog, AssignRecruiterPanel, { opening: o });
  }

  newCandidate(o: OpeningDetailDto): void {
    openSidePanel<CandidatePanel, CandidatePanelData, CandidateDetailDto>(this.dialog, CandidatePanel, {
      openingId: o.id,
      workspace: this.workspace,
    });
  }

  /** PLAN D133: a prefilled «Nueva vacante», saved only with «Guardar». */
  duplicate(o: OpeningDetailDto): void {
    openSidePanel<OpeningPanel, OpeningPanelData, OpeningDetailDto>(this.dialog, OpeningPanel, { copyOf: o })
      .afterClosed()
      .subscribe((copy) => {
        if (copy) void this.router.navigate([this.base, copy.id]);
      });
  }

  /** Each confirmation says what happens to the candidates and the interviews; reopening asks too (PLAN D118). */
  /** «Cerrar a los demás» (PLAN D150, audit A-12): Descartado «Vacante cubierta», with a closing email each (D151). */
  async closeRemaining(o: OpeningDetailDto): Promise<void> {
    if (!(await confirm(this.dialog, { title: '¿Cerrar a los demás candidatos?', body: closeRemainingBody(this.remaining().length),
      confirm: 'Cerrar a los demás', destructive: true })))
      return;
    try {
      const r = await this.candidatesRepo.closeRemaining(o.id);
      this.snack.open(closeRemainingToast(Number(r.closed), Number(r.emailed)), undefined, { duration: 6000 });
    } catch (e) {
      this.snack.open(apiMessage(e, 'No se pudieron cerrar las postulaciones.'), undefined, { duration: 6000 });
    }
  }

  async setStatus(o: OpeningDetailDto, status: OpeningStatus): Promise<void> {
    let reason: string | null = null;
    if (status === 'paused' || status === 'cancelled') {
      reason = await prompt(this.dialog, {
        title: status === 'paused' ? '¿Pausar la vacante?' : '¿Cancelar la vacante?',
        body: statusChangeBody(o, status),
        label: 'Motivo',
        hint: REASON_HINT,
        confirm: status === 'paused' ? 'Pausar' : 'Cancelar vacante',
        kind: 'text',
        destructive: status === 'cancelled',
      });
      if (reason === null) return;
    } else if (
      !(await confirm(this.dialog, { title: '¿Reabrir la vacante?', body: statusChangeBody(o, 'open'), confirm: 'Reabrir' }))
    ) {
      return;
    }
    try {
      const saved = await this.repo.changeStatus(o.id, status, reason);
      this.snack.open(`Vacante ${OPENING_STATUS[saved.status].label.toLowerCase()}`, undefined, { duration: 4000 });
    } catch (e) {
      this.snack.open(apiMessage(e, 'No se pudo cambiar el estatus.'), undefined, { duration: 6000 });
    }
  }

  async postComment(o: OpeningDetailDto): Promise<void> {
    const text = this.commentText.trim();
    if (!text) return;
    this.posting.set(true);
    try {
      const saved = await this.repo.postComment(o.id, text, this.commentVisible, this.commentAbout);
      this.commentText = '';
      this.snack.open(replyToast(saved), undefined, { duration: 5000 });
      this.commentAbout = null;
    } catch (e) {
      this.snack.open(apiMessage(e, 'No se pudo publicar.'), undefined, { duration: 6000 });
    } finally {
      this.posting.set(false);
    }
  }
}
