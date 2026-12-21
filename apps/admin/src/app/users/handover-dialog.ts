import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  type MatDialog,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatOption, MatSelect } from '@angular/material/select';
import type { UserWorkloadDto } from '../data/api-types';
import type { UsersRepository } from '../data/repositories';

export interface HandoverData {
  readonly name: string;
  readonly workload: UserWorkloadDto;
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

type Workload = Pick<
  UserWorkloadDto,
  'leadOpenings' | 'supportOpenings' | 'openCandidates' | 'pendingInterviews'
>;

/**
 * «Lidera 2 vacantes, apoya 1, tiene 5 candidatos en proceso y 2 entrevistas pendientes.» — only the parts that are not
 * zero.
 */
export function workloadText(w: Workload): string {
  const lead = Number(w.leadOpenings);
  const support = Number(w.supportOpenings);
  const candidates = Number(w.openCandidates);
  const interviews = Number(w.pendingInterviews);
  const parts = [
    lead > 0 ? `lidera ${count(lead, 'vacante', 'vacantes')}` : null,
    // «apoya 1» reads alone after «lidera N vacantes»; otherwise it names what.
    support > 0 ? `apoya ${lead > 0 ? support : count(support, 'vacante', 'vacantes')}` : null,
    candidates > 0 ? `tiene ${count(candidates, 'candidato', 'candidatos')} en proceso` : null,
    // «tiene» is said once: after the candidates the interviews follow without it.
    interviews > 0
      ? `${candidates > 0 ? '' : 'tiene '}${count(interviews, 'entrevista pendiente', 'entrevistas pendientes')}`
      : null,
  ].filter((p): p is string => p !== null);
  if (parts.length === 0) return '';
  const text =
    parts.length === 1
      ? parts[0]!
      : `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}`;
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

export function hasWork(w: Workload): boolean {
  return (
    Number(w.leadOpenings) +
      Number(w.supportOpenings) +
      Number(w.openCandidates) +
      Number(w.pendingInterviews) >
    0
  );
}

/**
 * Deactivating a Reclutador who still carries work (PLAN D122): the dialog says what she has and asks who receives it — an
 * active Reclutador, the only apoyo of her vacantes preselected. Resolves to the chosen user id.
 */
@Component({
  selector: 'app-handover-dialog',
  imports: [
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatFormField,
    MatLabel,
    MatSelect,
    MatOption,
    MatButton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>¿Desactivar a {{ data.name }}?</h2>
    <mat-dialog-content>
      <p>{{ summary }}</p>
      @if (data.workload.replacements.length) {
        <p>
          Elige quién recibe su trabajo: queda como líder de sus vacantes y como reclutador de sus
          candidatos en proceso, y le llega un aviso. Sus lugares de apoyo se quitan. Los candidatos
          cerrados y las vacantes cubiertas o canceladas siguen a su nombre como historial.
        </p>
        <mat-form-field class="full">
          <mat-label>Reclutador que recibe su trabajo</mat-label>
          <mat-select [value]="choice()" (selectionChange)="choice.set($event.value)">
            @for (r of data.workload.replacements; track r.id) {
              <mat-option [value]="r.id">{{ r.displayName }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      } @else {
        <p class="form-alert" role="alert">
          No hay otro reclutador activo que reciba su trabajo. Invita o activa uno antes de
          desactivarlo.
        </p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" (click)="ref.close(null)">Cancelar</button>
      <button
        matButton="filled"
        type="button"
        class="destructive"
        [disabled]="!choice()"
        (click)="ref.close(choice())"
      >
        Desactivar y reasignar
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .full {
      width: 100%;
    }
  `,
})
export class HandoverDialog {
  readonly data = inject<HandoverData>(MAT_DIALOG_DATA);
  readonly ref = inject(MatDialogRef<HandoverDialog, string | null>);
  readonly summary = workloadText(this.data.workload);
  readonly choice = signal<string | null>(
    this.data.workload.replacements.some((r) => r.id === this.data.workload.suggestedReplacementId)
      ? (this.data.workload.suggestedReplacementId ?? null)
      : null,
  );
}

/**
 * Before deactivating a Reclutador: asks the API what she carries; with nothing, goes on (`replacementRecruiterId: null`);
 * otherwise asks for the replacement. `undefined` = the Administrador cancelled.
 */
export async function askHandover(
  dialog: MatDialog,
  users: UsersRepository,
  user: { readonly id: string; readonly displayName: string },
): Promise<{ readonly replacementRecruiterId: string | null } | undefined> {
  const workload = await users.workload(user.id);
  if (!hasWork(workload)) return { replacementRecruiterId: null };
  const chosen = await new Promise<string | null | undefined>((resolve) =>
    dialog
      .open<HandoverDialog, HandoverData, string | null>(HandoverDialog, {
        data: { name: user.displayName, workload },
        width: 'min(480px, 100vw)',
      })
      .afterClosed()
      .subscribe(resolve),
  );
  return chosen ? { replacementRecruiterId: chosen } : undefined;
}
