import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormField, MatLabel, MatPrefix } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatIcon } from '@angular/material/icon';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatSortModule } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { MatTooltip } from '@angular/material/tooltip';
import { ActivatedRoute, Router } from '@angular/router';
import { matchesSearch } from '@platform/shared';
import { openSidePanel, Session, type SortValue, TimestampPipe, UiPager, urlPager } from '@platform/ui';
import type { OpeningDetailDto, OpeningListItemDto } from '../data/api-types';
import { OPENING_STATUS, PRIORITY, type OpeningStatus } from '../data/recruiting-labels';
import { OpeningsRepository } from '../data/recruiting-repositories';
import { CoverMode } from '../shell/cover-mode';
import { openingsEmpty } from '../shell/empty-states';
import { OpeningPanel, type OpeningPanelData } from './opening-panel';
import { DaysPipe } from '../data/days';
import { isActiveOpening } from '../data/work-queue';
import { visibilityChip } from './visibility';
import { providePlatformSelect } from '@platform/ui/select-config';
import { DATE_PICKER, provideDateKeyPicker } from '@platform/ui/date-picker';

/**
 * Reclutamiento → Vacantes (SPEC §4.1, ARCHITECTURE §9 2a) and the recruiter's «Mis vacantes» (route data `workspace`):
 * the same table; the API already limits a Reclutador — or cover mode — to her vacantes.
 */
@Component({
  // «Todos» / «Sin …» options with a null value (kept out of the initial bundle, PLAN D62).
  providers: [...provideDateKeyPicker(), providePlatformSelect()],
  selector: 'app-openings-page',
  imports: [...DATE_PICKER, DaysPipe, MatSortModule, UiPager, MatTableModule, MatButton, MatIcon, MatProgressBar, MatFormField, MatLabel, MatPrefix, MatInput, MatSelect, MatOption, MatTooltip, TimestampPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .pill.small {
      margin-left: 6px;
      font: var(--mat-sys-label-small);
    }
  `,
  template: `
    <div class="page">
      <header class="page-header">
        <h1>{{ workspace ? 'Mis vacantes' : 'Vacantes' }}</h1>
        @if (!workspace) {
          <button matButton="filled" type="button" (click)="create()">
            <mat-icon fontSet="material-symbols-outlined">add</mat-icon>Nueva vacante
          </button>
        }
      </header>
      <div class="filter-bar">
        <mat-form-field subscriptSizing="dynamic" class="search">
          <mat-label>Buscar vacante</mat-label>
          <mat-icon matPrefix fontSet="material-symbols-outlined">search</mat-icon>
          <input matInput [value]="search()" (input)="search.set($any($event.target).value)" autocomplete="off" />
        </mat-form-field>
        <mat-form-field subscriptSizing="dynamic">
          <mat-label>Cliente</mat-label>
          <mat-select [value]="client()" (valueChange)="client.set($event)">
            <mat-option [value]="null">Todos</mat-option>
            @for (c of clientOptions(); track c) {
              <mat-option [value]="c">{{ c }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        <mat-form-field subscriptSizing="dynamic">
          <mat-label>Estatus</mat-label>
          <mat-select [value]="status()" (valueChange)="status.set($event)">
            <mat-option [value]="null">Todos</mat-option>
            <!-- PLAN D142 (audit R-23): «Mis vacantes» starts here. -->
            <mat-option value="active">Activas (abiertas y en proceso)</mat-option>
            @for (s of statuses; track s.value) {
              <mat-option [value]="s.value">{{ s.label }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        @if (!workspace) {
          <mat-form-field subscriptSizing="dynamic">
            <mat-label>Reclutador</mat-label>
            <mat-select [value]="recruiter()" (valueChange)="recruiter.set($event)">
              <mat-option [value]="null">Todos</mat-option>
              @for (r of recruiterOptions(); track r) {
                <mat-option [value]="r">{{ r }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        }
        <mat-form-field subscriptSizing="dynamic" class="date">
          <mat-label>Solicitada desde</mat-label>
          <input matInput [matDatepicker]="fromPicker" placeholder="dd/mm/aaaa" autocomplete="off" [value]="from()"
                 (dateChange)="from.set($event.value ?? '')" />
          <mat-datepicker-toggle matIconSuffix [for]="fromPicker" />
          <mat-datepicker #fromPicker />
        </mat-form-field>
        <mat-form-field subscriptSizing="dynamic" class="date">
          <mat-label>Hasta</mat-label>
          <input matInput [matDatepicker]="toPicker" placeholder="dd/mm/aaaa" autocomplete="off" [value]="to()"
                 (dateChange)="to.set($event.value ?? '')" />
          <mat-datepicker-toggle matIconSuffix [for]="toPicker" />
          <mat-datepicker #toPicker />
        </mat-form-field>
      </div>
      @if (openings.loading() && !openings.value()) {
        <mat-progress-bar mode="indeterminate" />
      }
      @if (openings.error(); as e) {
        <p class="form-alert" role="alert">{{ e.message }}</p>
      }
      <!-- PLAN D143: the first column stays in view at 1280 px. -->
      <div class="table-card sticky-first">
        <table mat-table matSort [matSortActive]="pager.sort().active" [matSortDirection]="pager.sort().direction" (matSortChange)="pager.sortChange($event)" [dataSource]="paged()">
          <ng-container matColumnDef="client">
            <th mat-header-cell mat-sort-header="client" *matHeaderCellDef>Cliente</th>
            <td mat-cell *matCellDef="let o"><strong>{{ o.clientName }}</strong></td>
          </ng-container>
          <ng-container matColumnDef="position">
            <th mat-header-cell mat-sort-header="position" *matHeaderCellDef>Puesto</th>
            <td mat-cell *matCellDef="let o">
              {{ positionOf(o) }}
              <!-- PLAN D144: whether the client sees it in the portal; only «Oculta» is said in the list (UX inspection R12). -->
              @if (o.visibleToClient === false) {
                @let v = visibility(o);
                <span class="pill small" [class]="v.tone" [matTooltip]="v.tooltip">{{ v.label }}</span>
              }
            </td>
          </ng-container>
          <ng-container matColumnDef="zone">
            <th mat-header-cell mat-sort-header="zone" *matHeaderCellDef>Zona</th>
            <td mat-cell *matCellDef="let o">{{ o.zoneName ?? '—' }}</td>
          </ng-container>
          <ng-container matColumnDef="requested">
            <th mat-header-cell mat-sort-header="requested" *matHeaderCellDef class="num">Solicitadas</th>
            <td mat-cell *matCellDef="let o" class="num">{{ o.headcountRequested }}</td>
          </ng-container>
          <ng-container matColumnDef="hired">
            <th mat-header-cell mat-sort-header="hired" *matHeaderCellDef class="num">Contratados</th>
            <td mat-cell *matCellDef="let o" class="num">{{ o.hired }}</td>
          </ng-container>
          <!-- UX inspection R12: «1 de 3» in one column instead of Solicitadas and Contratados. -->
          <ng-container matColumnDef="progress">
            <th mat-header-cell mat-sort-header="progress" *matHeaderCellDef>Contratados</th>
            <td mat-cell *matCellDef="let o" class="nowrap">{{ o.hired }} de {{ o.headcountRequested }}</td>
          </ng-container>
          <ng-container matColumnDef="priority">
            <th mat-header-cell mat-sort-header="priority" *matHeaderCellDef>Prioridad</th>
            <td mat-cell *matCellDef="let o">{{ priorityOf(o) }}</td>
          </ng-container>
          <ng-container matColumnDef="status">
            <th mat-header-cell mat-sort-header="status" *matHeaderCellDef>Estatus</th>
            <td mat-cell *matCellDef="let o">
              <span class="pill" [class]="statusOf(o).tone">{{ statusOf(o).label }}</span>
            </td>
          </ng-container>
          <ng-container matColumnDef="days">
            <th mat-header-cell mat-sort-header="days" *matHeaderCellDef class="num">Días abierta</th>
            <td mat-cell *matCellDef="let o" class="num">{{ o.daysOpen | days }}</td>
          </ng-container>
          <ng-container matColumnDef="role">
            <th mat-header-cell mat-sort-header="role" *matHeaderCellDef>Mi rol</th>
            <td mat-cell *matCellDef="let o"><span class="pill" [class.primary]="roleOf(o) === 'Líder'">{{ roleOf(o) }}</span></td>
          </ng-container>
          <ng-container matColumnDef="activity">
            <th mat-header-cell mat-sort-header="activity" *matHeaderCellDef>Última actividad</th>
            <td mat-cell *matCellDef="let o">{{ (o.lastActivityAt | timestamp) || '—' }}</td>
          </ng-container>
          <ng-container matColumnDef="lead">
            <th mat-header-cell mat-sort-header="lead" *matHeaderCellDef>Reclutador líder</th>
            <td mat-cell *matCellDef="let o">{{ o.leadRecruiterName ?? 'Sin líder' }}</td>
          </ng-container>
          <tr mat-header-row *matHeaderRowDef="columns"></tr>
          <tr mat-row *matRowDef="let o; columns: columns" class="clickable" tabindex="0" (click)="go(o)" (keydown.enter)="go(o)"></tr>
          <tr class="mat-mdc-row empty-row" *matNoDataRow>
            <td [attr.colspan]="columns.length">
              {{ emptyText() }}
            </td>
          </tr>
        </table>
        <ui-pager [pager]="pager" [total]="rows().length" />
      </div>
    </div>
  `,
})
export class OpeningsPage {
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  readonly workspace = inject(ActivatedRoute).snapshot.data['workspace'] === true;
  private readonly session = inject(Session);
  private readonly coverMode = inject(CoverMode);
  readonly openings = inject(OpeningsRepository).list();
  readonly statuses = (Object.keys(OPENING_STATUS) as OpeningStatus[]).map((value) => ({ value, label: OPENING_STATUS[value].label }));

  /** PLAN D131: the same normaliser as the API (accents, any word order). */
  readonly search = signal('');
  /** «Fecha de solicitud» range (UX inspection §2 Vacantes): `yyyy-MM-dd`, empty = open. */
  readonly from = signal('');
  readonly to = signal('');
  readonly client = signal<string | null>(null);
  /** «Activas» by default in «Mis vacantes» (PLAN D142); every status in the Administrador's «Vacantes». */
  readonly status = signal<OpeningStatus | 'active' | null>(this.workspace ? 'active' : null);
  readonly recruiter = signal<string | null>(null);

  /** UX inspection R12 (PLAN D156): what fits at 1366 px; the zona is still searched by the box. */
  readonly columns = this.workspace
    ? ['client', 'position', 'priority', 'status', 'progress', 'days', 'activity', 'role']
    : ['client', 'position', 'priority', 'status', 'progress', 'days', 'lead'];
  readonly clientOptions = computed(() => [...new Set((this.openings.value() ?? []).map((o) => o.clientName))].sort());
  readonly recruiterOptions = computed(() =>
    [...new Set((this.openings.value() ?? []).map((o) => o.leadRecruiterName).filter((n): n is string => !!n))].sort(),
  );
  readonly rows = computed(() =>
    (this.openings.value() ?? []).filter(
      (o) =>
        matchesSearch(this.search(), { text: [o.displayName, o.zoneName, o.leadRecruiterName] }) &&
        (!this.from() || o.requestedAt >= this.from()) &&
        (!this.to() || o.requestedAt <= this.to()) &&
        (!this.client() || o.clientName === this.client()) &&
        (!this.status() || (this.status() === 'active' ? isActiveOpening(o) : o.status === this.status())) &&
        (!this.recruiter() || o.leadRecruiterName === this.recruiter()),
    ),
  );

  readonly emptyText = computed(() =>
    openingsEmpty(
      this.workspace,
      // With no vacante at all the next step speaks, whatever the default filter (PLAN D139, D142).
      (this.openings.value() ?? []).length > 0 &&
        !!(this.search() || this.from() || this.to() || this.client() || this.status() || this.recruiter()),
      this.coverMode.active()?.name ?? null,
    ),
  );

  readonly sortBy: Record<string, (o: OpeningListItemDto) => SortValue> = {
    client: (o) => o.clientName,
    position: (o) => this.positionOf(o),
    zone: (o) => o.zoneName,
    requested: (o) => o.headcountRequested,
    hired: (o) => o.hired,
    progress: (o) => Number(o.headcountRequested) - Number(o.hired),
    priority: (o) => o.priority === 'high' ? 0 : o.priority === 'medium' ? 1 : 2,
    status: (o) => this.statusOf(o).label,
    days: (o) => o.daysOpen,
    lead: (o) => o.leadRecruiterName,
    role: (o) => this.roleOf(o),
    activity: (o) => (o.lastActivityAt ? new Date(o.lastActivityAt).getTime() : null),
  };
  /** Sort and page in the URL: Back from a vacante keeps them (audit E-17). */
  readonly pager = urlPager();
  readonly paged = computed(() => this.pager.slice(this.rows(), this.sortBy));

  visibility(o: OpeningListItemDto) {
    return visibilityChip(o.visibleToClient ?? true, undefined, true);
  }

  /** The puesto as the display name shows it: everything after "Cliente – " (keeps the date suffix of duplicates). */
  positionOf(o: OpeningListItemDto): string {
    return o.displayName.slice(o.clientName.length + 3);
  }

  /**
   * «Mis vacantes» lists only her vacantes (the API limits it), so she is Líder where she is the lead and Apoyo
   * elsewhere; in «Ver como reclutador», the covered recruiter's role.
   */
  roleOf(o: OpeningListItemDto): 'Líder' | 'Apoyo' {
    const me = this.coverMode.recruiterId() ?? this.session.me()?.id;
    return o.leadRecruiterId && o.leadRecruiterId === me ? 'Líder' : 'Apoyo';
  }

  priorityOf(o: OpeningListItemDto): string {
    return PRIORITY[o.priority];
  }

  statusOf(o: OpeningListItemDto) {
    return OPENING_STATUS[o.status];
  }

  go(o: { id: string }): void {
    void this.router.navigate([this.workspace ? '/mis-vacantes' : '/vacantes', o.id]);
  }

  create(): void {
    openSidePanel<OpeningPanel, OpeningPanelData, OpeningDetailDto>(this.dialog, OpeningPanel, {})
      .afterClosed()
      .subscribe((created) => {
        if (created) this.go(created);
      });
  }
}
