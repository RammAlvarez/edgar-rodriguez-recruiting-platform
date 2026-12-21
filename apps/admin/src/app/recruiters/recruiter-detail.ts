import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatSlideToggle, type MatSlideToggleChange } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatSortModule } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { MatTooltip } from '@angular/material/tooltip';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { apiMessage } from '@platform/api-client';
import {
  API_CLIENT,
  confirm,
  DateKeyPipe,
  openSidePanel,
  Pager,
  Session,
  type SortValue,
  UiPager,
  UiPhone,
} from '@platform/ui';
import type { RecruiterAssignmentDto, RecruiterDetailDto } from '../data/api-types';
import { OPENING_STATUS } from '../data/recruiting-labels';
import { OpeningsRepository, RecruitersRepository } from '../data/recruiting-repositories';
import { UsersRepository } from '../data/repositories';
import { CoverMode } from '../shell/cover-mode';
import { AssignOpeningPanel, type AssignOpeningData } from './assign-opening-panel';
import { conversion } from './recruiters-page';
import { NewLeadDialog, type NewLeadData } from './new-lead-dialog';
import { askHandover } from '../users/handover-dialog';
import { DaysPipe } from '../data/days';

/**
 * «Detalle del reclutador» (SPEC §4.4, ARCHITECTURE §9.7 and §9.10): KPIs, Vacantes asignadas with «Hacer líder» / «Quitar»,
 * «Asignar vacante» and «Ver como reclutador» (cover mode: her workspace, every write audited as acting_for).
 */
@Component({
  selector: 'app-recruiter-detail',
  imports: [
    DaysPipe,
    UiPhone,
    MatSortModule,
    UiPager,
    RouterLink,
    MatButton,
    MatIconButton,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    MatIcon,
    MatProgressBar,
    MatSlideToggle,
    MatTableModule,
    DateKeyPipe,
    MatTooltip,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <a matButton routerLink="/reclutadores" class="back"
        ><mat-icon fontSet="material-symbols-outlined">arrow_back</mat-icon>Reclutadores</a
      >
      @if (detail.loading() && !detail.value()) {
        <mat-progress-bar mode="indeterminate" />
      }
      @if (detail.error(); as e) {
        <p class="form-alert" role="alert">{{ e.message }}</p>
      }
      @if (detail.value(); as d) {
        <header class="page-header">
          <h1>
            <!-- Audit E-17: a long name stays on one line (full name in the tooltip) instead of pushing the buttons. -->
            <span class="name" [matTooltip]="d.recruiter.displayName">{{ d.recruiter.displayName }}</span>
            <span class="subtitle"
              >{{ d.recruiter.email }}
              @if (d.recruiter.phone) {
                · <ui-phone [phone]="d.recruiter.phone" />
              }
            </span>
          </h1>
          @if (canManageUsers) {
            <mat-slide-toggle [checked]="d.recruiter.isActive" (change)="setActive(d, $event)"
              >Activo</mat-slide-toggle
            >
          } @else {
            <span class="pill" [class.positive]="d.recruiter.isActive">{{
              d.recruiter.isActive ? 'Activo' : 'Inactivo'
            }}</span>
          }
          <button
            matButton="outlined"
            type="button"
            (click)="assign(d)"
            [disabled]="!d.recruiter.isActive"
          >
            <mat-icon fontSet="material-symbols-outlined">assignment_add</mat-icon>Asignar vacante
          </button>
          <button matButton="filled" type="button" (click)="cover(d)">
            <mat-icon fontSet="material-symbols-outlined">visibility</mat-icon>Ver como reclutador
          </button>
        </header>
        <div class="kpis">
          <div class="kpi">
            <div class="label">Vacantes asignadas</div>
            <div class="value">{{ d.recruiter.openingsAssigned }}</div>
          </div>
          <div class="kpi">
            <div class="label">Capturados</div>
            <div class="value">{{ d.recruiter.candidatesCaptured }}</div>
          </div>
          <div class="kpi">
            <div class="label">Presentados (Apto)</div>
            <div class="value">{{ d.recruiter.candidatesPresented }}</div>
          </div>
          <div class="kpi">
            <div class="label">Contratados</div>
            <div class="value">{{ d.recruiter.candidatesHired }}</div>
          </div>
          <div class="kpi">
            <div class="label">Conversión</div>
            <div class="value">{{ conversion(d.recruiter) }}</div>
          </div>
        </div>
        <h2 class="section">Vacantes asignadas</h2>
        <div class="table-card sticky-first">
          <table
            mat-table
            matSort
            [matSortActive]="pager.sort().active"
            [matSortDirection]="pager.sort().direction"
            (matSortChange)="pager.sortChange($event)"
            [dataSource]="pager.slice(d.assignments, sortBy)"
          >
            <ng-container matColumnDef="opening">
              <th mat-header-cell mat-sort-header="opening" *matHeaderCellDef>Vacante</th>
              <td mat-cell *matCellDef="let a">
                <a [routerLink]="['/vacantes', a.openingId]">{{ a.displayName }}</a>
              </td>
            </ng-container>
            <ng-container matColumnDef="role">
              <th mat-header-cell mat-sort-header="role" *matHeaderCellDef>Rol</th>
              <td mat-cell *matCellDef="let a">
                <span class="pill" [class.positive]="a.isLead">{{
                  a.isLead ? 'Líder' : 'Apoyo'
                }}</span>
              </td>
            </ng-container>
            <ng-container matColumnDef="assigned">
              <th mat-header-cell mat-sort-header="assigned" *matHeaderCellDef>
                Fecha de asignación
              </th>
              <td mat-cell *matCellDef="let a">{{ a.assignedAt | dateKey }}</td>
            </ng-container>
            <ng-container matColumnDef="status">
              <th mat-header-cell mat-sort-header="status" *matHeaderCellDef>Estatus</th>
              <td mat-cell *matCellDef="let a">
                <span class="pill" [class]="statusOf(a).tone">{{ statusOf(a).label }}</span>
              </td>
            </ng-container>
            <ng-container matColumnDef="days">
              <th mat-header-cell mat-sort-header="days" *matHeaderCellDef class="num">
                Días abierta
              </th>
              <td mat-cell *matCellDef="let a" class="num">{{ a.daysOpen | days }}</td>
            </ng-container>
            <ng-container matColumnDef="candidates">
              <th mat-header-cell mat-sort-header="candidates" *matHeaderCellDef class="num">
                Candidatos
              </th>
              <td mat-cell *matCellDef="let a" class="num">{{ a.candidates }}</td>
            </ng-container>
            <ng-container matColumnDef="actions">
              <th mat-header-cell *matHeaderCellDef></th>
              <!-- UX inspection A12 (PLAN D156): one menu instead of two buttons, so the column is never cut at 1366 px. -->
              <td mat-cell *matCellDef="let a" class="actions">
                <button matIconButton type="button" [matMenuTriggerFor]="rowMenu" [attr.aria-label]="'Acciones de ' + a.displayName">
                  <mat-icon fontSet="material-symbols-outlined">more_vert</mat-icon>
                </button>
                <mat-menu #rowMenu="matMenu">
                  @if (!a.isLead) {
                    <button mat-menu-item type="button" (click)="makeLead(d, a)">Hacer líder</button>
                  }
                  <button mat-menu-item type="button" class="destructive" (click)="remove(d, a)">Quitar de la vacante</button>
                </mat-menu>
              </td>
            </ng-container>
            <tr mat-header-row *matHeaderRowDef="columns"></tr>
            <tr mat-row *matRowDef="let a; columns: columns"></tr>
            <tr class="mat-mdc-row empty-row" *matNoDataRow>
              <td [attr.colspan]="columns.length">
                Sin vacantes asignadas. Usa «Asignar vacante».
              </td>
            </tr>
          </table>
          <ui-pager [pager]="pager" [total]="d.assignments.length" />
        </div>
      }
    </div>
  `,
  styles: `
    h1 {
      min-width: 0;
    }
    .name {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .section {
      margin: 8px 0 12px;
      font: var(--mat-sys-title-medium);
    }
    .actions {
      text-align: right;
      white-space: nowrap;
    }
  `,
})
export class RecruiterDetail {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly session = inject(Session);
  private readonly openings = inject(OpeningsRepository);
  private readonly coverMode = inject(CoverMode);
  private readonly api = inject(API_CLIENT);
  /** Route param, read from the snapshot: the live query starts in the field initializer, before inputs are bound. */
  private readonly recruiterId = this.route.snapshot.paramMap.get('id')!;
  readonly detail = inject(RecruitersRepository).detail(() => this.recruiterId);
  readonly conversion = conversion;
  readonly sortBy: Record<string, (a: RecruiterAssignmentDto) => SortValue> = {
    opening: (a) => a.displayName,
    role: (a) => a.isLead,
    assigned: (a) => a.assignedAt,
    status: (a) => this.statusOf(a).label,
    days: (a) => a.daysOpen,
    candidates: (a) => a.candidates,
  };
  readonly pager = new Pager();
  readonly columns = ['opening', 'role', 'assigned', 'status', 'days', 'candidates', 'actions'];

  /** Activo is Usuarios' field: editable here only with that grant. */
  readonly canManageUsers = this.session.hasGrant('users');
  private readonly users = this.canManageUsers ? inject(UsersRepository).list() : null;
  private readonly user = computed(
    () => this.users?.value()?.find((u) => u.id === this.recruiterId) ?? null,
  );
  private readonly usersRepo = inject(UsersRepository);

  statusOf(a: RecruiterAssignmentDto) {
    return OPENING_STATUS[a.status];
  }

  assign(d: RecruiterDetailDto): void {
    openSidePanel<AssignOpeningPanel, AssignOpeningData>(this.dialog, AssignOpeningPanel, {
      recruiter: d,
    });
  }

  /**
   * «Ver como reclutador»: her workspace with every write stamped acting_for (SPEC §4.4, PLAN D61). An inactive recruiter is
   * covered read-only, to look at her history (PLAN D122).
   */
  cover(d: RecruiterDetailDto): void {
    this.coverMode.enter(d.recruiter.id, d.recruiter.displayName, !d.recruiter.isActive);
    this.api.cache.refreshAll();
    // PLAN D142: the covered recruiter's «Mi día» first.
    void this.router.navigateByUrl('/mi-dia');
  }

  async makeLead(d: RecruiterDetailDto, a: RecruiterAssignmentDto): Promise<void> {
    await this.attempt(
      () => this.openings.makeLead(a.openingId, d.recruiter.id),
      `${d.recruiter.displayName} es líder de ${a.displayName}`,
    );
  }

  /** «Quitar»: a líder needs a successor among the other assigned recruiters, or «Sin líder» when none is left (PLAN D71). */
  async remove(d: RecruiterDetailDto, a: RecruiterAssignmentDto): Promise<void> {
    let newLeadId: string | null = null;
    if (a.isLead) {
      const opening = await this.openings.get(a.openingId);
      const others = opening.recruiters.filter((r) => r.userId !== d.recruiter.id);
      if (others.length > 0) {
        newLeadId = await new Promise<string | null>((resolve) =>
          this.dialog
            .open<NewLeadDialog, NewLeadData, string | null>(NewLeadDialog, {
              data: {
                opening: a.displayName,
                leaving: d.recruiter.displayName,
                candidates: others,
              },
              width: 'min(440px, 100vw)',
            })
            .afterClosed()
            .subscribe((r) => resolve(r ?? null)),
        );
        if (!newLeadId) return;
      } else {
        const ok = await confirm(this.dialog, {
          title: '¿Quitar de la vacante?',
          body: `${a.displayName} se quedará sin líder; no hay otros reclutadores asignados.`,
          confirm: 'Quitar',
          destructive: true,
        });
        if (!ok) return;
      }
    } else {
      const ok = await confirm(this.dialog, {
        title: '¿Quitar de la vacante?',
        body: `${d.recruiter.displayName} dejará de ver ${a.displayName} en Mis vacantes.`,
        confirm: 'Quitar',
        destructive: true,
      });
      if (!ok) return;
    }
    await this.attempt(
      () => this.openings.remove(a.openingId, d.recruiter.id, newLeadId),
      'Reclutador quitado de la vacante',
    );
  }

  /** «Activo»: turning it off first hands her open work to another Reclutador when she has any (PLAN D122). */
  async setActive(d: RecruiterDetailDto, change: MatSlideToggleChange): Promise<void> {
    const active = change.checked;
    const u = this.user();
    if (!u) {
      change.source.checked = !active;
      return;
    }
    let replacementRecruiterId: string | null = null;
    if (!active) {
      try {
        const handover = await askHandover(this.dialog, this.usersRepo, u);
        if (!handover) {
          change.source.checked = true;
          return;
        }
        replacementRecruiterId = handover.replacementRecruiterId;
      } catch (e) {
        change.source.checked = true;
        this.snack.open(apiMessage(e, 'Ocurrió un error inesperado.'), undefined, {
          duration: 6000,
        });
        return;
      }
    }
    const ok = await this.attempt(
      () =>
        this.usersRepo.update(u.id, {
          email: u.email,
          displayName: u.displayName,
          role: u.role,
          clientId: u.clientId ?? null,
          isActive: active,
          mfaRequired: u.mfaRequired,
          grants: null,
          replacementRecruiterId,
        }),
      replacementRecruiterId
        ? `${d.recruiter.displayName}: inactivo; su trabajo se reasignó`
        : `${d.recruiter.displayName}: ${active ? 'activo' : 'inactivo'}`,
    );
    if (!ok) change.source.checked = !active;
  }

  private async attempt(work: () => Promise<unknown>, done: string): Promise<boolean> {
    try {
      await work();
      this.snack.open(done, undefined, { duration: 4000 });
      return true;
    } catch (e) {
      this.snack.open(apiMessage(e, 'Ocurrió un error inesperado.'), undefined, { duration: 6000 });
      return false;
    }
  }
}
