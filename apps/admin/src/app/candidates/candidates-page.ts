import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormField, MatLabel, MatPrefix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatSortModule } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { MatTooltip } from '@angular/material/tooltip';
import { ActivatedRoute, Router } from '@angular/router';
import { matchesSearch } from '@platform/shared';
import { MoneyPipe, openSidePanel, type SortValue, TimestampPipe, UiPager, UiPhone, urlPager } from '@platform/ui';
import type { CandidateDetailDto, CandidateListItemDto } from '../data/api-types';
import { SOURCE, STAGE, STAGES, type CandidateStage } from '../data/recruiting-labels';
import { CandidatesRepository, OpeningsRepository } from '../data/recruiting-repositories';
import { CoverMode } from '../shell/cover-mode';
import { candidatesEmpty, newCandidateBlocked } from '../shell/empty-states';
import { CandidatePanel, type CandidatePanelData } from './candidate-panel';
import { DaysPipe } from '../data/days';
import { daysSince, isActiveApplication } from '../data/work-queue';
import { providePlatformSelect } from '@platform/ui/select-config';

/**
 * Reclutamiento → Candidatos (SPEC §4.2, ARCHITECTURE §9 2b) and «Mis candidatos» (route data `workspace`): one row per
 * application, the vacante as "Cliente – Puesto"; the API limits a Reclutador — or cover mode — to her vacantes.
 */
@Component({
  // «Todos» / «Sin …» options with a null value (kept out of the initial bundle, PLAN D62).
  providers: [providePlatformSelect()],
  selector: 'app-candidates-page',
  imports: [DaysPipe, UiPhone, MatSortModule, UiPager, MatTableModule, MatButton, MatIcon, MatProgressBar, MatFormField, MatLabel, MatPrefix, MatInput, MatSelect, MatOption, MoneyPipe, MatTooltip, TimestampPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .suitable {
      color: var(--mat-sys-primary);
      vertical-align: middle;
    }
  `,
  template: `
    <div class="page">
      <header class="page-header">
        <h1>{{ workspace ? 'Mis candidatos' : 'Candidatos' }}</h1>
        <!-- Audit E-13: disabled, with the reason, when there is no vacante to capture for. -->
        <span [matTooltip]="blocked() ?? ''">
          <button matButton="filled" type="button" (click)="create()" [disabled]="!!blocked()">
            <mat-icon fontSet="material-symbols-outlined">person_add</mat-icon>Nuevo candidato
          </button>
        </span>
      </header>
      <div class="filter-bar">
        <mat-form-field subscriptSizing="dynamic" class="search">
          <mat-label>Buscar por nombre, celular o CURP</mat-label>
          <mat-icon matPrefix fontSet="material-symbols-outlined">search</mat-icon>
          <input matInput [value]="search()" (input)="search.set($any($event.target).value)" autocomplete="off" />
        </mat-form-field>
        <mat-form-field subscriptSizing="dynamic">
          <mat-label>Vacante</mat-label>
          <mat-select [value]="opening()" (valueChange)="opening.set($event)">
            <mat-option [value]="null">Todas</mat-option>
            @for (o of openingOptions(); track o) {
              <mat-option [value]="o">{{ o }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        <!-- PLAN D142 (audit R-23): «Mis candidatos» starts on the applications still in process. -->
        <mat-form-field subscriptSizing="dynamic">
          <mat-label>Postulaciones</mat-label>
          <mat-select [value]="scope()" (valueChange)="scope.set($event)">
            <mat-option value="active">Activas</mat-option>
            <mat-option value="all">Todas</mat-option>
          </mat-select>
        </mat-form-field>
        <mat-form-field subscriptSizing="dynamic">
          <mat-label>Etapa</mat-label>
          <mat-select [value]="stage()" (valueChange)="stage.set($event)">
            <mat-option [value]="null">Todas</mat-option>
            @for (s of stages; track s) {
              <mat-option [value]="s">{{ stageOf(s).label }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        @if (hiredMonth()) {
          <button matButton="tonal" type="button" (click)="hiredMonth.set(null)" class="month-filter">
            Ingreso en {{ hiredMonthLabel() }}
            <mat-icon fontSet="material-symbols-outlined">close</mat-icon>
          </button>
        }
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
      </div>
      @if (candidates.loading() && !candidates.value()) {
        <mat-progress-bar mode="indeterminate" />
      }
      @if (candidates.error(); as e) {
        <p class="form-alert" role="alert">{{ e.message }}</p>
      }
      <!-- PLAN D143: the first column stays in view at 1280 px. -->
      <div class="table-card sticky-first">
        <table mat-table matSort [matSortActive]="pager.sort().active" [matSortDirection]="pager.sort().direction" (matSortChange)="pager.sortChange($event)" [dataSource]="paged()">
          <ng-container matColumnDef="name">
            <th mat-header-cell mat-sort-header="name" *matHeaderCellDef>Nombre</th>
            <td mat-cell *matCellDef="let c"><strong>{{ c.fullName }}</strong></td>
          </ng-container>
          <ng-container matColumnDef="phone">
            <th mat-header-cell mat-sort-header="phone" *matHeaderCellDef>Teléfono</th>
            <td mat-cell *matCellDef="let c"><ui-phone [phone]="c.mobilePhone" /></td>
          </ng-container>
          <ng-container matColumnDef="opening">
            <th mat-header-cell mat-sort-header="opening" *matHeaderCellDef>Vacante</th>
            <td mat-cell *matCellDef="let c">{{ c.openingName }}</td>
          </ng-container>
          <ng-container matColumnDef="recruiter">
            <th mat-header-cell mat-sort-header="recruiter" *matHeaderCellDef>Reclutador</th>
            <td mat-cell *matCellDef="let c">{{ c.recruiterName ?? 'Sin reclutador' }}</td>
          </ng-container>
          <ng-container matColumnDef="source">
            <th mat-header-cell mat-sort-header="source" *matHeaderCellDef>Fuente</th>
            <td mat-cell *matCellDef="let c">{{ sourceOf(c) }}</td>
          </ng-container>
          <ng-container matColumnDef="stage">
            <th mat-header-cell mat-sort-header="stage" *matHeaderCellDef>Etapa</th>
            <td mat-cell *matCellDef="let c"><span class="pill" [class]="stageOf(c.stage).tone">{{ stageOf(c.stage).label }}</span></td>
          </ng-container>
          <ng-container matColumnDef="suitable">
            <th mat-header-cell mat-sort-header="suitable" *matHeaderCellDef>Apto</th>
            <!-- Only a check (UX inspection 2026-12-19): «Sí / No / —» read as three states; No apto shows in Etapa. -->
            <td mat-cell *matCellDef="let c">
              @if (c.isSuitable) {
                <mat-icon fontSet="material-symbols-outlined" class="suitable" aria-label="Apto" role="img">check_circle</mat-icon>
              }
            </td>
          </ng-container>
          <ng-container matColumnDef="hired">
            <th mat-header-cell mat-sort-header="hired" *matHeaderCellDef>Contratado</th>
            <td mat-cell *matCellDef="let c">{{ c.isHired ? 'Sí' : 'No' }}</td>
          </ng-container>
          <ng-container matColumnDef="days">
            <th mat-header-cell mat-sort-header="days" *matHeaderCellDef class="num">Días de proceso</th>
            <td mat-cell *matCellDef="let c" class="num">{{ c.daysInProcess | days }}</td>
          </ng-container>
          <ng-container matColumnDef="stageAge">
            <th mat-header-cell mat-sort-header="stageAge" *matHeaderCellDef class="num">En esta etapa</th>
            <td mat-cell *matCellDef="let c" class="num">{{ stageDays(c) | days: 'short' }}</td>
          </ng-container>
          <ng-container matColumnDef="activity">
            <th mat-header-cell mat-sort-header="activity" *matHeaderCellDef>Última actividad</th>
            <td mat-cell *matCellDef="let c">{{ (c.lastActivityAt | timestamp) || '—' }}</td>
          </ng-container>
          <ng-container matColumnDef="salary">
            <th mat-header-cell mat-sort-header="salary" *matHeaderCellDef class="num">Sueldo ofrecido</th>
            <td mat-cell *matCellDef="let c" class="num">{{ (c.offeredSalary | money) || '—' }}</td>
          </ng-container>
          <tr mat-header-row *matHeaderRowDef="columns"></tr>
          <tr mat-row *matRowDef="let c; columns: columns" class="clickable" tabindex="0" (click)="go(c.id)" (keydown.enter)="go(c.id)"></tr>
          <tr class="mat-mdc-row empty-row" *matNoDataRow>
            <td [attr.colspan]="columns.length">{{ emptyText() }}</td>
          </tr>
        </table>
        <ui-pager [pager]="pager" [total]="rows().length" />
      </div>
    </div>
  `,
})
export class CandidatesPage {
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly workspace = this.route.snapshot.data['workspace'] === true;
  readonly candidates = inject(CandidatesRepository).list();
  readonly stages = STAGES;

  readonly search = signal('');
  readonly opening = signal<string | null>(null);
  /** `?etapa=hired` preselects the stage (Inicio's «Contratados del mes» links here). */
  readonly stage = signal<CandidateStage | null>(this.stageParam());
  readonly recruiter = signal<string | null>(null);
  /** `?ingreso=2026-12`: only the hires of that month (Inicio's «Contratados del mes»). */
  readonly hiredMonth = signal<string | null>(
    /^\d{4}-\d{2}$/.test(this.route.snapshot.queryParamMap.get('ingreso') ?? '') ? this.route.snapshot.queryParamMap.get('ingreso') : null,
  );
  readonly hiredMonthLabel = computed(() => {
    const m = this.hiredMonth();
    if (!m) return '';
    const [y, mo] = m.split('-').map(Number);
    return new Date(y, mo - 1, 1).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
  });

  /** PLAN D142: the recruiter's queue — stage, its age and the last activity — before the reference columns. */
  readonly columns = this.workspace
    ? ['name', 'phone', 'opening', 'stage', 'stageAge', 'activity', 'source', 'days', 'salary']
    : ['name', 'phone', 'opening', 'recruiter', 'source', 'stage', 'suitable', 'hired', 'days', 'salary'];
  /** «Activas» by default in «Mis candidatos» (audit R-23); a link with `?etapa=` or `?ingreso=` shows them all. */
  readonly scope = signal<'active' | 'all'>(this.workspace && !this.stageParam() && !this.route.snapshot.queryParamMap.get('ingreso') ? 'active' : 'all');
  readonly openingOptions = computed(() => [...new Set((this.candidates.value() ?? []).map((c) => c.openingName))].sort());
  readonly recruiterOptions = computed(() =>
    [...new Set((this.candidates.value() ?? []).map((c) => c.recruiterName).filter((n): n is string => !!n))].sort(),
  );
  readonly rows = computed(() => {
    const q = this.search();
    return (this.candidates.value() ?? []).filter(
      (c) =>
        matchesSearch(q, { text: [c.fullName], phones: [c.mobilePhone], ids: [c.curp] }) &&
        (!this.opening() || c.openingName === this.opening()) &&
        (!this.stage() || c.stage === this.stage()) &&
        (!this.hiredMonth() || !!c.hiredAt?.startsWith(this.hiredMonth()!)) &&
        (!this.recruiter() || c.recruiterName === this.recruiter()) &&
        (this.scope() === 'all' || isActiveApplication(c)),
    );
  });

  private readonly coverMode = inject(CoverMode);
  private readonly options = inject(OpeningsRepository).options();
  readonly blocked = computed(() => newCandidateBlocked(this.options.value()?.length ?? null));
  readonly emptyText = computed(() =>
    candidatesEmpty(
      this.workspace,
      // With nothing captured at all the next step speaks, whatever the default filter (PLAN D139, D142).
      (this.candidates.value() ?? []).length > 0 &&
        !!(this.search() || this.opening() || this.stage() || this.hiredMonth() || this.recruiter() || this.scope() === 'active'),
      this.coverMode.active()?.name ?? null,
    ),
  );

  readonly sortBy: Record<string, (c: CandidateListItemDto) => SortValue> = {
    name: (c) => c.fullName,
    phone: (c) => c.mobilePhone,
    opening: (c) => c.openingName,
    recruiter: (c) => c.recruiterName,
    source: (c) => this.sourceOf(c),
    stage: (c) => this.stageOf(c.stage).label,
    suitable: (c) => c.isSuitable,
    hired: (c) => c.isHired,
    days: (c) => c.daysInProcess,
    stageAge: (c) => this.stageDays(c),
    activity: (c) => (c.lastActivityAt ? new Date(c.lastActivityAt).getTime() : null),
    salary: (c) => (c.offeredSalary == null ? null : Number(c.offeredSalary)),
  };
  /** Sort and page in the URL: Back from a profile keeps them (audit E-17). */
  readonly pager = urlPager();
  readonly paged = computed(() => this.pager.slice(this.rows(), this.sortBy));

  private stageParam(): CandidateStage | null {
    const etapa = this.route.snapshot.queryParamMap.get('etapa');
    return STAGES.find((s) => s === etapa) ?? null;
  }

  /** Whole days since the last stage change («en esta etapa N d», PLAN D142). */
  stageDays(c: CandidateListItemDto): number | null {
    return daysSince(c.stageSince);
  }

  stageOf(s: CandidateStage) {
    return STAGE[s];
  }

  sourceOf(c: CandidateListItemDto): string {
    return c.source ? SOURCE[c.source] : '—';
  }

  go(id: string): void {
    void this.router.navigate([this.workspace ? '/mis-candidatos' : '/candidatos', id]);
  }

  create(): void {
    openSidePanel<CandidatePanel, CandidatePanelData, CandidateDetailDto>(this.dialog, CandidatePanel, { workspace: this.workspace })
      .afterClosed()
      .subscribe((created) => {
        if (created) this.go(created.id);
      });
  }
}
